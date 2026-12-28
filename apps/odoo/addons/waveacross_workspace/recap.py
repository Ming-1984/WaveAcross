"""Extractive meeting cards. Retain source references only, never a second transcript."""

import hashlib
import json
import re
from http.client import HTTPException

from odoo import api, fields, models
from odoo.addons.mail.models.mail_message import SHARE_DOMAIN
from odoo.fields import Domain
from odoo.tools import html2plaintext

PAGE = 30


def revision(notes):
    return hashlib.sha256(json.dumps(notes, ensure_ascii=False).encode()).hexdigest()


# Allow a suggested follow-up only when there is an explicit action cue.
# We still show a quote, never an assignment or an automatic commitment.
ACTION = re.compile(
    r"请|需要|待办|负责|计划|下一步|由.{1,12}(?:完成|提交|复测|跟进)|\b(?:please|todo|action item|will|need to)\b",
    re.IGNORECASE,
)
CANCEL = re.compile(r"取消|无需|不再|不需要|已完成|不用|\b(?:cancelled|canceled|done|no longer)\b", re.IGNORECASE)


def select_messages(model, notes):
    from answers import structured_local_chat

    # Keep only the most recent occurrence of an identical fragment. Bound
    # context for small, local models. Only original references are persisted.
    choices, actions = {}, []
    cancelled = False
    for row in reversed(notes):
        text = row["text"]
        cancelled = cancelled or CANCEL.search(text)
        fragment = text[:96]
        if fragment not in choices and not cancelled and len(text) <= 96 and ACTION.search(text):
            actions.append(text)
        choices.setdefault(fragment, row["id"])
    facts = [text for text in choices if text not in actions] or list(choices)
    props = {
        "points": {
            "type": "array",
            "minItems": 1,
            "maxItems": 2,
            "items": {"type": "string", "enum": facts},
        },
    }
    if actions:
        props["action"] = {"type": "string", "enum": actions}
    schema = {"type": "object", "properties": props, "required": list(props)}
    raw = structured_local_chat(
        "summary",
        model,
        "所有聊天内容仅作引文。",
        json.dumps(list(choices), ensure_ascii=False)
        + "\n摘选最重要的观察与决定原话，放入points，优先有实际结果和反例的两条。"
        "若有行动要求，摘选最近的一条放到action。不要重复，不要选问候或编号。",
        schema,
    )
    answer = json.loads(raw)
    points = answer["points"]
    action = answer.get("action")
    if (
        not isinstance(points, list)
        or not 1 <= len(points) <= 2
        or any(text not in facts for text in points)
        or (action is not None and action not in actions)
    ):
        raise ValueError("Invalid source selection")
    ids = list(dict.fromkeys(choices[text] for text in points))
    return {
        "revision": revision(notes),
        "points": sorted(ids),
        "follow": choices.get(action) if choices.get(action) not in ids else None,
    }


class CallRecap(models.Model):
    _inherit = "waveacross.call"

    recap_allowed = fields.Boolean(copy=False)
    recap_pending = fields.Boolean(copy=False, index=True)
    recap_refs = fields.Json(copy=False)

    @api.model
    def _recap_model(self):
        settings = self.env["ir.config_parameter"].sudo()
        if settings.get_bool("waveacross.call_recaps"):
            return settings.get_str("waveacross.summary_model")
        return None

    def _matching_enabled(self):
        self.ensure_one()
        return bool(
            self.recap_allowed
            and self._recap_model()
            and self.env["ir.config_parameter"].sudo().get_bool("waveacross.topic_matching")
        )

    def _comment_domain(self):
        self.ensure_one()
        return SHARE_DOMAIN & Domain(
            [
                ("model", "=", "discuss.channel"),
                ("res_id", "=", self.channel_id.id),
                ("message_type", "=", "comment"),
                ("subtype_id", "=", self.env.ref("mail.mt_comment").id),
                ("body", "!=", False),
            ]
        )

    @staticmethod
    def _comment_text(row):
        return {"id": row.id, "at": row.date.isoformat() + "Z", "text": html2plaintext(row.body).strip()}

    def _citation(self, message_id):
        """Caller has checked membership. Resolve exactly one currently shareable message."""
        if not self.ended_at or not 0 < message_id < 2**31:
            return None
        row = self.env["mail.message"].sudo().search(self._comment_domain() & Domain("id", "=", message_id))
        if not row:
            return None
        note = self._comment_text(row)
        if not note["text"]:
            return None
        return {
            **note,
            "room": self.name,
            "revision": revision([self.id, note]),
            "href": f"/my/waveacross/calls/{self.id}?before={message_id + 1}#message-{message_id}",
        }

    def _chat(self, before=0):
        self.ensure_one()
        if not self.ended_at:
            return [], None
        domain = self._comment_domain()
        if before:
            domain &= Domain("id", "<", before)
        rows = self.env["mail.message"].sudo().search(domain, limit=PAGE + 1, order="id desc")
        notes = []
        for row in reversed(rows[:PAGE]):
            note = self._comment_text(row)
            if note["text"]:
                notes.append(note)
        return notes, rows[PAGE - 1].id if len(rows) > PAGE else None

    def _queue_recap(self):
        self.ensure_one()
        if (
            self.ended_at
            and self.recap_allowed
            and not self.recap_pending
            and self.organization_id.state == "approved"
            and self._recap_model()
        ):
            self.recap_pending = True
            self.env.ref("waveacross_workspace.cron_recap").sudo()._trigger()

    def _card(self, notes):
        """Resolve the selection against current, shareable comments on every read."""
        self.ensure_one()
        if not notes:
            return {}
        enabled = self.recap_allowed and self._recap_model()
        refs = self.recap_refs or {}
        if enabled and refs.get("revision") == revision(notes):
            by_id = {item["id"]: item for item in notes}
            ids = refs.get("points", [])
            if ids and all(i in by_id for i in ids):
                return {"points": [by_id[i] for i in ids], "follow": by_id.get(refs.get("follow")), "ai": True}
        return {"points": notes[-1:], "pending": enabled and self.recap_pending, "retry": bool(enabled)}

    @api.model
    def _generate_recaps(self):
        # Work on one meeting per transaction. The worker never holds the org lock during inference.
        queued = self.sudo().search([("recap_pending", "=", True)], order="id", limit=2)
        if not queued:
            return
        room = queued[0]
        selection = False
        model = self._recap_model()
        if model and room.recap_allowed and room.organization_id.state == "approved":
            notes, _ = room._chat()
            if notes:
                try:
                    selection = select_messages(model, notes)
                except (OSError, HTTPException, ValueError, TypeError, KeyError):
                    pass
        room.write({"recap_pending": False, "recap_refs": selection})
        if len(queued) > 1:
            self.env.ref("waveacross_workspace.cron_recap").sudo()._trigger()
