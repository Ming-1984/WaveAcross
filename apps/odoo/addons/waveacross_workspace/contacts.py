"""Topic-specific availability and private invitations between current members."""
import re

from odoo import api, fields, models
from odoo.exceptions import UserError
from odoo.fields import Domain


def member_name(member):
    name = " ".join((member.user_id.name or "").split())
    if not name or "@" in name or re.search(r"\d[\d ()+-]{6,}\d", name):
        return "研究成员"
    return name[:60]


class Contact(models.Model):
    _name = "waveacross.contact"
    _description = "议题交流"
    _order = "id desc"

    member_id = fields.Many2one("waveacross.membership", required=True, index=True, ondelete="cascade")
    organization_id = fields.Many2one(related="member_id.organization_id", store=True, index=True)
    topic = fields.Char(required=True, index=True)
    version = fields.Integer(required=True)
    # An invitation references the exact offer the sender saw. Withdrawing
    # that offer also removes the invitations tied to it.
    offer_id = fields.Many2one("waveacross.contact", ondelete="cascade", index=True)
    recipient_id = fields.Many2one("waveacross.membership", ondelete="cascade", index=True)
    state = fields.Selection([("open", "可交流"), ("pending", "待回应"),
                              ("accepted", "已接受"), ("closed", "已结束")], required=True)
    call_id = fields.Many2one("waveacross.call", ondelete="set null")
    _kind = models.Constraint(
        "CHECK ((state = 'open' AND offer_id IS NULL AND recipient_id IS NULL) OR "
        "(state != 'open' AND offer_id IS NOT NULL AND recipient_id IS NOT NULL AND member_id != recipient_id))",
        "请选择另一位愿意交流的成员。")
    _offer = models.UniqueIndex("(member_id, topic, version) WHERE state = 'open'", "你已开放交流。")
    _pair = models.UniqueIndex(
        "(topic, version, LEAST(member_id, recipient_id), GREATEST(member_id, recipient_id)) "
        "WHERE recipient_id IS NOT NULL", "本版议题已有交流记录。")

    @api.model
    def _visible(self, member, topics=None, *, version=None, inbox=False, incoming_only=False, offset=0, limit=None, call=None):
        self.env["waveacross.verification"]._check_current(member)
        org = member.organization_id.id
        def eligible(key):
            return Domain([(key + ".state", "=", "trusted"), (key + ".kind", "=", "internal"),
                           (key + ".user_id.active", "=", True), (key + ".organization_id", "=", org)])
        parties = Domain("member_id", "=", member.id) | Domain("recipient_id", "=", member.id)
        requests = parties & eligible("recipient_id")
        if incoming_only:
            domain = requests & Domain("recipient_id", "=", member.id) & Domain("state", "=", "pending")
        elif inbox:
            domain = requests & Domain("state", "in", ["pending", "accepted"])
        else:
            domain = requests | Domain("state", "=", "open")
        domain &= Domain("organization_id", "=", org) & eligible("member_id")
        if version is not None:
            domain &= Domain("version", "=", version)
        if call:
            domain &= Domain("call_id", "=", call.id) & Domain("state", "=", "accepted")
        if topics is not None:
            domain &= Domain("topic", "in", list(topics))
        return self.sudo().search(domain, offset=offset, limit=limit, order="state desc, id desc" if inbox or incoming_only else None)

    def _other(self, member):
        return self.recipient_id if self.member_id == member else self.member_id

    def _available(self, member):
        """Apply the same opt-in and pair exclusions to lists, counts and suggestions."""
        known = {(r.topic, r.version, r._other(member).id) for r in self if r.recipient_id}
        return self.filtered(lambda r: r.state == "open" and r.member_id != member
                             and (r.topic, r.version, r.member_id.id) not in known)

    @api.model
    def _participants(self, member, citations, *, offers=None, adopted=False):
        """Prefer the submitter, then the independent reviewer of this exact live reference."""
        if not citations:
            return {}
        if offers is None:
            offers = self._visible(member, {r.topic for r in citations})._available(member)
        by_member = {(o.topic, o.version, o.member_id.id): o for o in offers}
        by_user = {(o.topic, o.version, o.member_id.user_id.id): o for o in offers}
        matches = {}
        for ref in citations:
            if ref.organization_id != member.organization_id:
                continue
            # A revision adopts evidence from the previous edition. Consent
            # always belongs to the edition the reader is looking at.
            version = ref.version + 1 if adopted else ref.version
            if offer := by_member.get((ref.topic, version, ref.membership_id.id)):
                matches[ref.id] = (offer, "contributor")
            elif offer := by_user.get((ref.topic, version, ref.reviewer_id.id)):
                matches[ref.id] = (offer, "reviewer")
        return matches

    @api.model
    def _edition_partner(self, member, topic, version, offers):
        """One willing participant in the specific evidence adopted by this edition."""
        if version <= 1 or not offers:
            return None
        edition = self.env["waveacross.publication"].sudo().search([
            ("organization_id", "=", member.organization_id.id), ("topic", "=", topic),
            ("current", "=", True), ("version", "=", version), ("withdrawn", "=", False),
        ], limit=1)
        if not edition or not edition._valid_link():
            return None
        report = edition.citation_id
        match = self._participants(member, report, offers=offers, adopted=True).get(report.id)
        if match and (quote := report._live_quote()):
            return (*match, quote["href"])
        return None

    @api.model
    def _for_topic(self, member, topic, version):
        rows = self._visible(member, [topic], version=version)
        mine = rows.filtered(lambda r: r.state == "open" and r.member_id == member)
        pairs = rows.filtered("recipient_id")
        offers = rows._available(member)
        pairs = pairs.filtered(lambda r: r.state != "closed").sorted("write_date", reverse=True)
        return mine, pairs, offers

    @api.model
    def _summaries(self, member, items, *, include_calls=False, personal=False):
        # Room links are restricted to the two participants on their own maps.
        topics = {item["topic"]: item for item in items}
        if not topics:
            return
        rows = self._visible(member, topics).filtered(lambda r: topics[r.topic]["version"] == r.version)
        offers = rows._available(member)
        available = set(offers.ids)
        for row in rows:
            if row.id in available:
                key = "available"
            elif row.state == "pending" and row.recipient_id == member:
                key = "incoming"
            elif personal and row.state == "pending":
                key = "outgoing"
            elif personal and row.state == "open" and row.member_id == member:
                key = "mine"
            elif row.state == "accepted":
                key = "accepted"
                if include_calls and row.call_id and row.call_id.organization_id == member.organization_id:
                    topics[row.topic].setdefault("origins", []).append({"call": row.call_id.id})
            else:
                continue
            summary = topics[row.topic].setdefault("contact", {})
            summary[key] = summary.get(key, 0) + 1
        return offers

    @api.model
    def _respond(self, member, data, action, target=0, *, challenge=None, basis=""):
        org = member.organization_id
        org._lock()
        member.invalidate_recordset()
        topic, version = data["topic"], data["version"]
        if version != data["current_version"]:
            raise UserError("议题已有新版本，请重新确认交流意愿。")
        rows = self._visible(member, [topic], version=version)
        model = self.sudo()
        values = dict(member_id=member.id, topic=topic, version=version)
        row = rows.filtered(lambda r: r.id == target)
        if action == "open":
            if rows.filtered(lambda r: r.state == "open" and r.member_id == member):
                return
            row = model.create(dict(values, state="open"))
        elif action == "withdraw" and row.state == "open" and row.member_id == member:
            row.unlink()
        elif action == "invite" and row and row in rows._available(member):
            if basis:
                partner = self._edition_partner(member, topic, version, rows._available(member))
                if not partner or partner[:2] != (row, basis):
                    raise UserError("本版依据或交流意愿已变化，请重新确认。")
            if challenge is not None:
                notice = self.env["waveacross.challenge"]._pending(member, topic, version, challenge)
                matches = self._participants(member, notice.citation_id, offers=rows._available(member))
                if matches.get(notice.citation_id.id) != (row, challenge.get("role", "contributor")):
                    raise UserError("交流对象已变化，请重新核对证据。")
            row = model.create(dict(values, state="pending", offer_id=row.id, recipient_id=row.member_id.id))
            if challenge is not None:
                notice.unlink()
        elif action in ("accept", "decline") and row.state == "pending" and row.recipient_id == member:
            row.state = "accepted" if action == "accept" else "closed"
        elif action == "cancel" and row.state == "pending" and row.member_id == member:
            row.state = "closed"
        elif action == "close" and row.state == "accepted":
            row.state = "closed"
        elif action == "start" and row.state == "accepted":
            if not row.call_id:
                calls = self.env["waveacross.call"]
                if calls.sudo().search_count([("host_id", "=", member.id), ("ended_at", "=", False)], limit=1):
                    raise UserError("你还有一场正在主持的会议，请先结束它。")
                row.call_id = calls._start_room(member, data["title"][:100])
            return row.call_id
        else:
            raise UserError("这项交流已变化，请查看最新状态。")
        if action in ("open", "withdraw"):
            org._refresh_maps()
        else:
            # Only the two parties see the invitation and its response.
            (row.member_id | row.recipient_id).user_id._bus_send("waveacross/map_changed", {})
        org._log(self.env.user, "议题交流", member, f"#{row.id} · {action}")


class Membership(models.Model):
    _inherit = "waveacross.membership"

    def _transition(self, operation, **kwargs):
        result = super()._transition(operation, **kwargs)
        if operation in ("leave", "revoke"):
            self.env["waveacross.contact"].sudo().search([
                "|", ("member_id", "=", self.id), ("recipient_id", "=", self.id)]).unlink()
        return result
