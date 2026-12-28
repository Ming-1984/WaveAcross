"""A private reminder references one topic or closed call. Source text stays at the source."""

from datetime import timedelta

from odoo import api, fields, models
from odoo.exceptions import UserError


class Followup(models.Model):
    _name = "waveacross.followup"
    _description = "个人跟进提醒"
    _order = "due, id"

    membership_id = fields.Many2one("waveacross.membership", required=True, index=True, ondelete="cascade")
    topic = fields.Char()
    call_id = fields.Many2one("waveacross.call", ondelete="cascade", index=True)
    _one_target = models.Constraint("CHECK ((topic IS NULL) <> (call_id IS NULL))", "请选择一个跟进对象。")
    _unique_call = models.Constraint("UNIQUE(membership_id, call_id)", "同一会议只能设置一个提醒。")
    due = fields.Datetime(required=True, index=True)
    _unique_topic = models.Constraint("UNIQUE(membership_id, topic)", "同一议题只能设置一个提醒。")

    @api.model
    def _mine(self, member, topics=None, limit=None, *, calls=None):
        self.env["waveacross.verification"]._check_current(member)
        domain = [("membership_id", "=", member.id)]
        if topics is not None:
            domain.append(("topic", "in", list(topics)))
        if calls is True:
            domain.append(("call_id", "!=", False))
        elif calls is not None:
            domain.append(("call_id", "in", calls))
        return self.sudo().search(domain, limit=limit)

    @api.model
    def _set(self, member, topic, action, *, call=None):
        hours = {"hour": 1, "day": 24, "week": 168}
        if action not in hours and action != "clear":
            raise UserError("请选择提醒时间。")
        self.env["waveacross.verification"]._check_current(member)
        member.organization_id._lock()
        member.invalidate_recordset()
        if call:
            if topic or call.organization_id != member.organization_id or not call.ended_at:
                raise UserError("仅可跟进本组织已结束的会议。")
            row = self._mine(member, calls=call.ids)
        else:
            row = self._mine(member, [topic])
        if action == "clear":
            row.unlink()
            return
        due = fields.Datetime.now() + timedelta(hours=hours[action])
        if row:
            row.write({"due": due})
        else:
            self.sudo().create(
                {"membership_id": member.id, "topic": topic, "call_id": call.id if call else False, "due": due}
            )

    def _display(self):
        self.ensure_one()
        return {"at": self.due.isoformat() + "Z", "ready": self.due <= fields.Datetime.now()}
