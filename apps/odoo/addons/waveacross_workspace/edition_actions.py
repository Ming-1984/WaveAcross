"""Reviewer controls for the Odoo edition ledger. No generic member CRUD."""
from datetime import UTC, datetime
import re
from uuid import uuid4

from odoo import Command, api, models
from odoo.exceptions import AccessError, UserError
from psycopg2.errors import UniqueViolation

from .revision_draft import SECTIONS
from .verification import revision


FIRST_FIELDS = (("title", "议题名称", 120), ("finding", "当前判断", 1500), *SECTIONS[1:3])


class EditionActions(models.Model):
    _inherit = "waveacross.publication"

    @api.model
    def _can_manage(self, member, first=False, directory=None):
        checks = self.env["waveacross.verification"]
        checks._check_current(member)
        if not checks._may_review(member):
            return False
        if self.sudo()._owns(member.organization_id):
            return True
        if first:
            # A legacy organization may have connected its catalog but never published.
            if directory is None:  # POST rechecks under the organization lock.
                from .portal import published
                directory = published(member.organization_id, "findings")
            return bool(directory.get("empty_library"))
        return False

    @api.model
    def _authorized(self, member, first=False):
        org = member.organization_id
        org._lock()
        member.invalidate_recordset()
        if not self._can_manage(member, first):
            raise AccessError("仅本组织获授权的复核人可管理已发布议题。")
        return org

    @api.model
    def _new_form(self):
        return {"topic": uuid4().hex, "fields": FIRST_FIELDS}

    @api.model
    def _first(self, member, values):
        org = self._authorized(member, first=True)
        topic = values.get("topic", "")
        if not re.fullmatch(r"[a-f0-9]{32}", topic) or values.get("confirm_publish") != "yes":
            raise UserError("请核对要向组织共享的内容。")
        if self.sudo().search_count([("organization_id", "=", org.id), ("topic", "=", topic)], limit=1):
            raise UserError("这个议题已提交，请在组织研究中查看。")
        proposal, values = self._review_proposal(member, values)
        payload = {}
        for key, label, size in FIRST_FIELDS:
            text = values.get(key, "").replace("\r\n", "\n").strip()
            if not 0 < len(text) <= size:
                raise UserError(f"请填写{label}，最多 {size} 字。")
            payload[key] = text
        receipt = self._bind_proposal(proposal, payload) if proposal else {}
        try:
            with self.env.cr.savepoint():
                self.sudo().create({
                    **receipt, "organization_id": org.id, "topic": topic, "version": 1, "current": True,
                    "withdrawn": False, "published_at": datetime.now(UTC).isoformat(), "payload": payload,
                })
        except UniqueViolation as exc:
            raise UserError("这个议题已提交，请在组织研究中查看。") from exc
        org._refresh_maps()
        org._log(member.user_id, "发布首版议题", member, f"{topic} v1")
        return topic

    @api.model
    def _stamp(self, data):
        return revision([data["topic"], data["version"], data["current_version"], data["at"], data["evidence"]])

    @api.model
    def _remove_shared(self, member, topic, version, action, values):
        org = self._authorized(member)
        ledger = self.sudo()
        data = ledger._edition(org, topic, version) if 0 < version < 2**31 else None
        if not data or self._stamp(data) != values.get("expected") or values.get("confirm") != "yes":
            raise UserError("版本或出处已变化，请重新核对。")
        row = ledger.search([("organization_id", "=", org.id), ("topic", "=", topic), ("version", "=", version)])
        if action == "withdraw_topic":
            if not row.current or version >= 2**31 - 1:
                raise UserError("请在当前版本撤回议题。")
            # Keep the last published record private. A tombstone prevents a
            # stale URL or a new import from reopening an older version.
            row.write({"current": False, "contribution_unread": False, "watch_member_ids": [Command.clear()]})
            row.flush_recordset(["current"])
            ledger.create({"organization_id": org.id, "topic": topic, "version": version + 1,
                           "current": True, "withdrawn": True, "published_at": datetime.now(UTC).isoformat()})
            self.env["waveacross.followup"].sudo().search([
                ("membership_id.organization_id", "=", org.id), ("topic", "=", topic),
                ("after_edition_id", "!=", False),
            ]).unlink()
            org._refresh_maps()
            org._log(member.user_id, "撤回议题", member, f"{topic} v{version}")
            return
        index = int(values.get("slot", "-1"))
        if (action != "withhold" or not 0 <= index < len(data["evidence"])
                or data["evidence"][index].get("share_status") == "withheld"):
            raise UserError("这段摘录已不可用。")
        if data["evidence"][index].get("from_version"):
            raise UserError("请在原版本撤下这段摘录。")
        evidence = list(row.payload.get("evidence", []))
        marker = dict(name="本版已撤下这段共享摘录", locator="", excerpt="", share_status="withheld")
        changes = {}
        payload = dict(row.payload, evidence=evidence)
        slots = list(payload.get("seed_slots", [True]))
        if row.seed_revision and len(evidence) <= index < len(evidence) + len(slots):
            slots[index - len(evidence)] = False
            payload["seed_slots"] = slots
            if not any(slots):
                changes["seed_revision"] = False
                evidence.extend([marker] * len(slots))
        elif index == len(evidence) and row.citation_id:
            if row._valid_link():
                row.citation_id.write({"state": "withdrawn"})
            changes.update(citation_id=False, citation_revision=False, contribution_unread=False)
            evidence.append(marker)
        else:
            evidence[index] = marker
        row.write(dict(changes, payload=payload))
        org._refresh_maps()
        org._log(member.user_id, "撤下议题摘录", member, f"{topic} v{version} · #{index + 1}")
