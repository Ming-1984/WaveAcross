"""A private reminder points to a topic. Publication text stays at the source."""
from datetime import timedelta

from odoo import api, fields, models
from odoo.exceptions import UserError


class Followup(models.Model):
    _name = "waveacross.followup"
    _description = "个人议题提醒"
    _order = "due, id"

    membership_id = fields.Many2one("waveacross.membership", required=True, index=True, ondelete="cascade")
    topic = fields.Char(required=True)
    due = fields.Datetime(required=True, index=True)
    _unique_topic = models.Constraint("UNIQUE(membership_id, topic)", "同一议题只能设置一个提醒。")

    @api.model
    def _mine(self, member, topics=None, limit=None):
        self.env["waveacross.verification"]._check_current(member)
        domain = [("membership_id", "=", member.id)]
        if topics is not None:
            domain.append(("topic", "in", list(topics)))
        return self.sudo().search(domain, limit=limit)

    @api.model
    def _set(self, member, topic, action):
        hours = {"hour": 1, "day": 24, "week": 168}
        if action not in hours and action != "clear":
            raise UserError("请选择提醒时间。")
        self.env["waveacross.verification"]._check_current(member)
        member.organization_id._lock()
        member.invalidate_recordset()
        row = self._mine(member, [topic])
        if action == "clear":
            row.unlink()
            return
        due = fields.Datetime.now() + timedelta(hours=hours[action])
        if row:
            row.write({"due": due})
        else:
            self.sudo().create({"membership_id": member.id, "topic": topic, "due": due})

    def _display(self):
        self.ensure_one()
        return {"at": self.due.isoformat() + "Z", "ready": self.due <= fields.Datetime.now()}
