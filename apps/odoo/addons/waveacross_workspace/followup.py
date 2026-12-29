"""A private reminder references one topic, closed call or shared recording. Source text stays at the source."""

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
    recording_id = fields.Many2one("waveacross.source.message", ondelete="cascade", index=True)
    _unique_recording = models.Constraint("UNIQUE(membership_id, recording_id)", "同一纪要只能设置一个提醒。")
    _one_target = models.Constraint("CHECK (num_nonnulls(topic, call_id, recording_id) = 1)", "请选择一个跟进对象。")
    _unique_call = models.Constraint("UNIQUE(membership_id, call_id)", "同一会议只能设置一个提醒。")
    due = fields.Datetime(required=True, index=True)
    _unique_topic = models.Constraint("UNIQUE(membership_id, topic)", "同一议题只能设置一个提醒。")

    @api.model
    def _mine(self, member, topics=None, limit=None, *, calls=None, recordings=None, offset=0):
        self.env["waveacross.verification"]._check_current(member)
        domain = [("membership_id", "=", member.id)]
        if topics is not None:
            domain.append(("topic", "in", list(topics)))
        if recordings is not None or (calls is None and topics is None):
            active = self.env["waveacross.source"]._visible(member.organization_id)
            domain += ["|", ("recording_id", "=", False), "&", "&", ("recording_id.source_id", "in", active.ids),
                       ("recording_id.withdrawn", "=", False), ("recording_id.recording_paused", "=", False)]
        if recordings is True:
            domain.append(("recording_id", "!=", False))
        elif recordings is not None:
            domain.append(("recording_id", "in", recordings))
        if calls is True:
            domain.append(("call_id", "!=", False))
        elif calls is not None:
            domain.append(("call_id", "in", calls))
        return self.sudo().search(domain, limit=limit, offset=offset)

    @api.model
    def _set(self, member, topic, action, *, call=None, recording=None):
        hours = {"hour": 1, "day": 24, "week": 168}
        if action not in hours and action != "clear":
            raise UserError("请选择提醒时间。")
        self.env["waveacross.verification"]._check_current(member)
        member.organization_id._lock()
        member.invalidate_recordset()
        if recording:
            if (topic or call or not recording.recording_title or recording.source_id.organization_id != member.organization_id
                    or not recording.source_id._citation(recording.id)):
                raise UserError("纪要已不可用。")
            row = self._mine(member, recordings=recording.ids)
        elif call:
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
            row.write({"due": due, "recording_id": recording.id if recording else False})
        else:
            self.sudo().create(
                {"membership_id": member.id, "topic": topic, "call_id": call.id if call else False, "due": due, "recording_id": recording.id if recording else False}
            )

    def _display(self):
        self.ensure_one()
        # Use the account zone on every surface, even if the browser is travelling.
        zone = self.membership_id.user_id.tz or "UTC"
        local = fields.Datetime.context_timestamp(self.with_context(tz=zone), self.due)
        return {"at": self.due.isoformat() + "Z", "ready": self.due <= fields.Datetime.now(),
                "when": local.isoformat(sep=" ", timespec="minutes")}
