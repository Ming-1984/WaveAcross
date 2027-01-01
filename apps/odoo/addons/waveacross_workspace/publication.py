"""Organization-owned editions. Import into an empty ledger only, with no public ORM access."""
from datetime import UTC, datetime

from waveacross_runtime import source_readers as readers
from odoo import Command, api, fields, models
from odoo.exceptions import AccessError, ValidationError

from .verification import CITATION_LABELS


class Publication(models.Model):
    _name = "waveacross.publication"
    _description = "组织议题版本"
    _order = "topic, version desc"

    organization_id = fields.Many2one("waveacross.organization", required=True, ondelete="restrict")
    topic = fields.Char(required=True)
    version = fields.Integer(required=True)
    current = fields.Boolean(required=True)
    withdrawn = fields.Boolean(required=True)
    # The exact ISO timestamp, including microseconds and offset, is a revision precondition.
    published_at = fields.Char(required=True)
    payload = fields.Json()
    legacy_audit = fields.Json()
    citation_id = fields.Many2one("waveacross.verification", ondelete="restrict")
    citation_revision = fields.Char()
    # One edition adopts at most one submission. Do not copy the quote, title
    # or recipient into a second inbox or backfill pre-existing editions.
    contribution_unread = fields.Boolean(copy=False)
    # A scope addendum points straight to the edition that established the
    # finding. Never copy its text or walk an unbounded chain of addenda.
    scope_base_id = fields.Many2one("waveacross.publication", ondelete="restrict", copy=False)
    _identity = models.Constraint("UNIQUE(organization_id,topic,version)", "议题版本重复。")
    _head = models.UniqueIndex("(organization_id,topic) WHERE current IS TRUE", "当前版本重复。")
    _valid = models.Constraint(
        "CHECK (version > 0 AND ((withdrawn AND current AND payload IS NULL AND legacy_audit IS NULL) "
        "OR (NOT withdrawn AND payload IS NOT NULL)))", "撤回的议题只能保留版本标记。",
    )

    @api.model
    def _same_group(self, org, source, ref):
        if source.provider != "feishu" or source.organization_id != org:
            return False
        app_id = source._feishu_app(org).get("id")
        return bool(app_id and source.channel and
                    readers.scope_key(org.external_key, "feishu", (app_id, source.channel)) == ref["scope"])

    @api.model
    def _bind_receipt(self, org, item):
        """Only an active connection may replace a legacy receipt. Never copy message text."""
        ref = item["receipt"]
        if ref["org"] != org.external_key or set(ref) != {
            "org", "provider", "scope", "external_id", "version", "created", "sequence", "state"
        }:
            raise ValidationError("收件记录与目标组织不一致。")
        pending = {"receipt": ref}
        # Tencent's old Open ID cannot be inferred from a personal CLI profile.
        if ref["provider"] != "feishu" or ref["state"] != "observed" or not item.get("excerpt"):
            return pending
        sources = self.env["waveacross.source"]
        eligible = sources._visible(org).filtered(lambda s: self._same_group(org, s, ref))
        if len(eligible) != 1:
            return pending
        msg = self.env["waveacross.source.message"].search([
            ("source_id", "=", eligible.id), ("external_id", "=", ref["external_id"])], limit=1)
        quote = msg and eligible._citation(msg.id)
        if not quote or not msg.feishu_updated:
            return pending
        stamp = datetime.fromisoformat(ref["created"])
        if not stamp.tzinfo or stamp.astimezone(UTC).replace(tzinfo=None, microsecond=0) != msg.sent_at:
            return pending
        created = round(stamp.timestamp() * 1000)
        digest = readers.feishu_receipt(msg.external_id, created, quote["text"])["version"]
        if ref["version"] != msg.feishu_updated + ":" + digest:
            # Older receipts omit the edit time. They can match only an unedited original.
            if ref["version"] != digest or msg.feishu_updated != str(created) or msg.edit_number:
                return pending
        start = quote["text"].find(item["excerpt"])
        if start < 0:
            return pending
        return dict(receipt=ref, message=msg.id, revision=quote["revision"], updated=msg.feishu_updated,
                    start=start, size=len(item["excerpt"]), name=item["name"], locator=item["locator"])

    @api.model
    def _excerpt(self, org, item):
        if "receipt" not in item:
            return {k: item[k] for k in ("name", "locator", "excerpt", "share_status") if k in item}
        ref = item["receipt"]
        hidden = dict(name="", locator="", excerpt="", source_status="unknown")
        if not item.get("message") or ref["org"] != org.external_key:
            return hidden
        msg = self.env["waveacross.source.message"].browse(item["message"]).exists()
        if (not msg or not self._same_group(org, msg.source_id, ref) or msg.external_id != ref["external_id"]
                or msg.feishu_updated != item["updated"]):
            return hidden
        quote = msg.source_id._citation(msg.id)
        if not quote or quote["revision"] != item["revision"]:
            return hidden
        start = item["start"]
        return dict(name=item["name"], locator=item["locator"], source_status="observed",
                    excerpt=quote["text"][start:start + item["size"]])

    @api.model
    def _load_editions(self, org, rows):
        """Private migration primitive. Never merge snapshots or resurrect a withdrawn edition."""
        if not self.env.is_superuser():
            raise AccessError("仅允许在迁移期间导入。")
        org.ensure_one()
        org._lock()
        if self.search_count([("organization_id", "=", org.id)], limit=1):
            raise ValidationError("目标组织已有版本。")
        heads, latest, withdrawn = {}, {}, set()
        for row in rows:
            topic, version = row["topic"], row["version"]
            if row["org"] != org.external_key:
                raise ValidationError("来源组织与目标组织不一致。")
            if row["current"]:
                if topic in heads:
                    raise ValidationError("议题有多个当前版本。")
                heads[topic] = version
            if row["withdrawn"]:
                if topic in latest or row["payload"] or row["legacy_audit"]:
                    raise ValidationError("撤回记录含有历史内容。")
                withdrawn.add(topic)
            elif topic in withdrawn:
                raise ValidationError("不能恢复已撤回议题的旧版本。")
            else:
                for item in row["payload"].get("evidence", []):
                    if "journal_seq" in item or (item.get("share_status") == "withheld" and
                                                 (item.get("excerpt") or item.get("locator"))):
                        raise ValidationError("需要先核对来源状态。")
            latest[topic] = max(latest.get(topic, 0), version)
        if heads != latest:
            raise ValidationError("议题缺少当前版本或存在更新的记录。")
        values = []
        for row in rows:
            data = {k: v for k, v in row.items() if k != "org"}
            if row["payload"] and "evidence" in row["payload"]:
                data["payload"] = dict(row["payload"], evidence=[
                    self._bind_receipt(org, item) if "receipt" in item else item
                    for item in row["payload"]["evidence"]
                ])
            values.append(dict(data, organization_id=org.id))
        return self.create(values)

    def _evidence(self, seed):
        self.ensure_one()
        items = [self._excerpt(self.organization_id, item) for item in self.payload.get("evidence", [])]
        if self.seed_revision:
            for index, visible in enumerate(self.payload.get("seed_slots", [True])):
                if not visible:
                    items.append(dict(name="", locator="", excerpt="", share_status="withheld"))
                else:
                    items.append(seed["evidence"][index] if seed else
                                 dict(name="", locator="", excerpt="", source_status="unknown"))
        report = self.citation_id
        if report:
            quote = report._live_quote() if self._valid_link() else None
            items.append(dict(name=quote["room"], locator=quote["at"], href=quote["href"], excerpt=quote["text"][:240],
                              source_status="observed") if quote else
                         dict(name="", locator="", excerpt="", source_status="unknown"))
        return items

    def _valid_link(self):
        self.ensure_one()
        ref = self.citation_id
        return (ref and ref.state == "accepted" and ref.organization_id == self.organization_id
                and ref.topic == self.topic and ref.version == self.version - 1
                and ref.source_revision == self.citation_revision)

    @api.model
    def _linked(self, org, versions):
        heads = self.search([("organization_id", "=", org.id), ("topic", "in", list(versions)),
                             ("current", "=", True), ("withdrawn", "=", False)])
        visible = heads.filtered(lambda r: versions[r.topic] == r.version)
        rows = self.search([("organization_id", "=", org.id), ("topic", "in", visible.mapped("topic")),
                            ("citation_id", "!=", False), ("withdrawn", "=", False)], order="version desc")
        return rows.filtered(lambda r: r.version <= versions[r.topic] and r._valid_link()).citation_id

    @api.model
    def _contributions(self, member, *, topic=None, origins=None):
        """Only the submitter of the current live citation can see the receipt."""
        self.env["waveacross.verification"]._check_current(member)
        org = member.organization_id
        domain = [("organization_id", "=", org.id), ("current", "=", True), ("withdrawn", "=", False),
                  ("contribution_unread", "=", True), ("citation_id.membership_id", "=", member.id)]
        if topic:
            domain.append(("topic", "=", topic))
        if origins is not None:
            # The map has already resolved these revisions against their live sources.
            ids = [ref.id for ref, _, _ in origins if ref.membership_id == member]
            if not ids:
                return self.sudo().browse()
            domain.append(("citation_id", "in", ids))
        rows = self.sudo().search(domain, order="id desc").filtered(lambda row: row._valid_link())
        if origins is not None:
            return rows
        live = {ref.id for ref, _, _ in rows.citation_id._current_origins(org)}
        return rows.filtered(lambda row: row.citation_id.id in live)

    @api.model
    def _read_contribution(self, member, topic, version):
        member.organization_id._lock()
        member.invalidate_recordset()
        row = self._contributions(member, topic=topic)
        if row and row.version == version:
            row.write({"contribution_unread": False})
            member.user_id._bus_send("waveacross/map_changed", {})

    @api.model
    def _advance(self, member, data, citation, edits):
        org = member.organization_id
        previous = self.search([("organization_id", "=", org.id), ("topic", "=", data["topic"]),
                                ("version", "=", data["version"]), ("withdrawn", "=", False),
                                ("current", "=", True)])
        if not previous or previous.version >= 2**31 - 1:
            raise ValidationError("当前版本不可修订，请重新打开议题。")
        scope = citation.report == CITATION_LABELS["conditions"]
        if "plan_closed" in edits and (
            edits["plan_closed"] is not True or "next" in edits or citation.report != CITATION_LABELS["context"]
        ):
            raise ValidationError("验证完成需要复核通过的补充材料，且不能同时设置新计划。")
        if scope and set(edits) != {"next", "change"}:
            raise ValidationError("补充条件时保留原判断和适用条件。")
        payload = dict(edits, title=previous.payload["title"])
        # A single boundary avoids scanning all prior citations on every claim.
        completed = previous.version + 1 if payload.get("plan_closed") else previous.payload.get("last_completed")
        if completed:
            payload["last_completed"] = completed
        previous.write({"current": False, "contribution_unread": False, "watch_member_ids": [Command.clear()]})
        previous.flush_recordset(["current"])
        row = self.create({
            "organization_id": org.id, "topic": previous.topic, "version": previous.version + 1,
            "current": True, "withdrawn": False, "published_at": datetime.now(UTC).isoformat(),
            "payload": payload,
            "scope_base_id": (previous.scope_base_id or previous).id if scope else False,
            "seed_id": previous.seed_id.id or (previous.id if previous.seed_call_id or previous.seed_recording_id else False),
            "citation_id": citation.id, "citation_revision": citation.source_revision,
            "contribution_unread": (citation.membership_id != member and citation.membership_id.state == "trusted"
                                    and citation.membership_id.user_id.active),
        })
        self.env["waveacross.followup"]._release_revisions(previous)
        org._refresh_maps()
        org._log(member.user_id, "发布议题修订", member, f"{row.topic} v{row.version} · #{citation.id}")
        return row.version

    def _snapshot(self):
        """Private round-trip check. Includes legacy task metadata, never a member response."""
        if not self.env.is_superuser():
            raise AccessError("仅允许在迁移期间核对。")
        return [dict(org=r.organization_id.external_key, topic=r.topic, version=r.version, current=r.current,
                     withdrawn=r.withdrawn, published_at=r.published_at, payload=r.payload or False,
                     legacy_audit=r.legacy_audit or False) for r in self]

    @api.model
    def _edition(self, org, topic, version=0, before=0):
        """Project the approved fields only. Consumers must verify membership before use."""
        scope = [("organization_id", "=", org.id), ("topic", "=", topic), ("withdrawn", "=", False)]
        head = self.search(scope + [("current", "=", True)], limit=1)
        if not head:
            return None
        row = self.search(scope + [("version", "=", version)], limit=1) if version else head
        if not row:
            return None
        recent = self.search(scope + ([("version", "<", before)] if before else []), order="version desc", limit=31)
        content, seed = row._content()
        evidence = row._evidence(seed)
        # Older live citations stay attached to their original edition. Never
        # duplicate their text or change the index used to withhold an excerpt.
        if row.version > 1:
            prior = self.search(scope + [("version", "<", row.version), "|",
                                         ("citation_id", "!=", False), ("seed_revision", "!=", False)],
                                order="version desc")
            for earlier in prior:
                for slot, item in enumerate(earlier._evidence(seed), start=1):
                    if item.get("href"):
                        evidence.append(dict(item, from_version=earlier.version, from_slot=slot))
        return {
            "topic": topic, "version": row.version, "current_version": head.version, "at": row.published_at,
            **content, "evidence": evidence,
            **({"prior_plan_ended": True} if row.version < head.payload.get("last_completed", 0) else {}),
            "versions": [{"version": r.version, "at": r.published_at, "change": r.payload.get("change") or r._reviewed_fields().get("change", "")}
                         for r in recent[:30]],
            "next_before": recent[29].version if len(recent) > 30 else None,
        }
