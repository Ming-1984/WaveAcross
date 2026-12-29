"""Turn an approved recap into a reviewable edition without copying its lines."""
from odoo import api, fields, models
from odoo.exceptions import UserError

from .revision_draft import reviewed_changes
from .verification import revision


class MeetingProposal(models.Model):
    _inherit = "waveacross.publication"

    # The first edition owns the receipt. Revisions reference that same row.
    seed_call_id = fields.Many2one("waveacross.call", ondelete="restrict", copy=False)
    seed_recording_id = fields.Many2one("waveacross.source.message", ondelete="restrict", copy=False)
    seed_revision = fields.Char(copy=False)
    seed_id = fields.Many2one("waveacross.publication", ondelete="restrict", copy=False)
    _one_call = models.Constraint("UNIQUE(seed_call_id)", "会议已有议题。")
    _one_recording = models.Constraint("UNIQUE(seed_recording_id)", "纪要已有议题。")

    @api.model
    def _selection(self, org, room, item, reviewer=None):
        """Re-read the selected comments or lines. Only the reviewer sees an editable proposal."""
        if not self.env["waveacross.call"]._recap_model():
            return None
        if room:
            if room.organization_id != org or room.agenda_id or not room.ended_at:
                return None
            card = room._card(room._chat()[0])
            if not card.get("ai") or not card["points"]:
                return None
            points, follow = card["points"], card.get("follow")
            if reviewer:
                ids = [p["id"] for p in points] + ([follow["id"]] if follow else [])
                if room.host_id == reviewer or reviewer.user_id.partner_id in self.env["mail.message"].sudo().browse(ids).author_id:
                    return None
            quote = room._citation(points[0]["id"])
            if not quote:
                return None
            title, text = room.name, points[0]["text"]
            action = follow["text"] if follow else ""
            target = {"call": room.id}
            refs = room.recap_refs
        else:
            if not item or not item.recording_title or item.source_id.organization_id != org:
                return None
            if reviewer and item.source_id.operator_id == reviewer.user_id:
                return None
            card = item._shared_card()
            quote = item.source_id._citation(item.id) if card else None
            if not quote or not card["points"]:
                return None
            lines = item.body.split("\n")
            title, text = item.recording_title, lines[card["points"][0]].strip()
            action = lines[card["follow"]].strip() if card["follow"] is not None else ""
            target = {"source": item.id, "edit": item.edit_number}
            refs = item.card_refs
            quote["href"] = f"/my/waveacross/recordings/{item.id}"
        # A truncated line can reverse the meaning of a finding. Require manual
        # drafting if a selected sentence exceeds the editor's capacity.
        if not text or len(text) > 1500 or len(action) > 300 or len(title) > 120:
            return None
        defaults = dict(title=title.strip(), finding=text, conditions="仅限本次会议记录，适用范围待验证。",
                        next=action or "核对原始记录，确认适用范围。")
        evidence = dict(excerpt=text[:240], href=quote["href"], name=quote["room"],
                        locator=quote["at"], source_status="observed")
        # JSONB may reorder keys between inference and the next request.
        fingerprint = [refs["revision"], refs["points"], refs.get("follow"), quote["revision"]]
        return dict(defaults=defaults, evidence=evidence, target=target,
                    stamp=revision([org.id, target, title, fingerprint]))

    @api.model
    def _proposal(self, member, *, room=None, item=None):
        org = member.organization_id
        if not org.native_editions or not self._can_manage(member):
            return None
        field, origin = ("seed_call_id", room) if room else ("seed_recording_id", item)
        if not origin or self.sudo().search_count([(field, "=", origin.id)], limit=1):
            return None
        selected = self._selection(org, room, item, member)
        if not selected:
            return None
        return dict(self._new_form(), **selected, kind="call" if room else "recording", origin=origin.id)

    @api.model
    def _bind_proposal(self, member, values, payload):
        kind, ref = values.get("kind"), int(values.get("origin", 0))
        if kind not in ("call", "recording") or not 0 < ref < 2**31:
            raise UserError("请重新打开会议。")
        call = kind == "call"
        source = self.env["waveacross.call" if call else "waveacross.source.message"].sudo().browse(ref).exists()
        proposal = self._proposal(member, **({"room": source} if call else {"item": source}))
        if not proposal or proposal["stamp"] != values.get("stamp"):
            raise UserError("会后要点已变化或已有议题，请重新核对。")
        # Empty slots are live references. The reviewer may publish their own
        # wording separately but verbatim defaults never become a second copy.
        for key, text in proposal["defaults"].items():
            if payload[key] == text:
                payload[key] = ""
        return {"seed_call_id" if call else "seed_recording_id": ref, "seed_revision": proposal["stamp"]}

    def _seed(self):
        self.ensure_one()
        root = self.seed_id or self
        if not root.seed_revision or root.organization_id != self.organization_id or root.topic != self.topic:
            return None
        selected = self._selection(self.organization_id, root.seed_call_id, root.seed_recording_id)
        return selected if selected and root.seed_revision == selected["stamp"] else None

    @api.model
    def _meeting_sources(self, org, versions):
        heads = self.search([("organization_id", "=", org.id), ("topic", "in", list(versions)),
                             ("current", "=", True), ("withdrawn", "=", False),
                             "|", ("seed_id", "!=", False), ("seed_revision", "!=", False)])
        for row in heads:
            if row.version == versions[row.topic] and (selection := row._seed()):
                yield row.topic, selection

    def _content(self):
        """Project editorial fields and resolve any live slots in one pass."""
        self.ensure_one()
        source = self._seed()
        defaults = source["defaults"] if source else {}
        content = {}
        for key in ("title", "finding", "next", "conditions"):
            value = self.payload.get(key)
            # Only empty strings inherit the first meeting. An expired
            # correction (null) must never revert to the original finding.
            if value == "":
                value = defaults.get(key)
            content[key] = value or "来源已变化，待重新核对"
        content["change"] = self.payload.get("change") or ""
        content.update(self._reviewed_fields())
        return content, source

    def _reviewed_fields(self):
        keys = [key for key in ("finding", "change") if self.payload.get(key, "") is None]
        if not keys or not self._valid_link() or not self.citation_id._live_quote():
            return {}
        changes = reviewed_changes(self.citation_id.note)
        return {key: changes[key] for key in keys}
