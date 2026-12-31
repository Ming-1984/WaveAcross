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
    # Existing rows follow the entire meeting. Individual requests are bound
    # to a versioned quotation, never its position in a generated summary.
    request_key = fields.Char(required=True, default="all", copy=False)
    _valid_request = models.Constraint(
        "CHECK (request_key = 'all' OR (topic IS NULL AND length(request_key) = 64))", "请选择会议中的请求。"
    )
    _unique_recording = models.Constraint("UNIQUE(membership_id, recording_id, request_key)", "该纪要已有此提醒。")
    _one_target = models.Constraint("CHECK (num_nonnulls(topic, call_id, recording_id) = 1)", "请选择一个跟进对象。")
    _unique_call = models.Constraint("UNIQUE(membership_id, call_id, request_key)", "该会议已有此提醒。")
    # Waiting for the next publication is an alternative to a clock deadline.
    after_edition_id = fields.Many2one("waveacross.publication", index="btree_not_null", ondelete="cascade")
    due = fields.Datetime(index=True)
    _scheduled = models.Constraint(
        "CHECK ((due IS NOT NULL OR after_edition_id IS NOT NULL) AND (after_edition_id IS NULL OR topic IS NOT NULL))",
        "请选择提醒时间或要跟进的议题版本。",
    )
    _unique_topic = models.Constraint("UNIQUE(membership_id, topic)", "同一议题只能设置一个提醒。")

    @api.model
    def _mine(self, member, topics=None, limit=None, *, calls=None, recordings=None, meetings=False, offset=0, request_key="all"):
        self.env["waveacross.verification"]._check_current(member)
        domain = [("membership_id", "=", member.id)]
        if request_key is not None and (calls is not None or recordings is not None):
            domain.append(("request_key", "=", request_key))
        if meetings:
            domain.append(("topic", "=", False))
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
    def _review(self, member, rows, **scope):
        """Add only this reader's deadlines to the authorized quotations."""
        if not rows:
            return []
        mine = {r.request_key: r._display() for r in self._mine(member, request_key=None, **scope)}
        for entry in rows:
            entry["due"] = mine.get(entry["key"])
        # A second request can disappear on edit. Keep the surviving control.
        return rows if self._reviewable(rows, rows[0]["due"]) else []

    @staticmethod
    def _reviewable(rows, existing):
        return bool(rows and (len(rows) > 1 or rows[0]["answers"] or existing))

    @api.model
    def _set(self, member, topic, action, *, call=None, recording=None, version=None, request_key="all"):
        hours = {"hour": 1, "day": 24, "week": 168}
        if action not in hours and action not in ("clear", "revision"):
            raise UserError("请选择提醒时间。")
        self.env["waveacross.verification"]._check_current(member)
        member.organization_id._lock()
        member.invalidate_recordset()
        if recording:
            if (topic or call or not recording.recording_title or recording.source_id.organization_id != member.organization_id
                    or not recording.source_id._citation(recording.id)):
                raise UserError("纪要已不可用。")
            row = self._mine(member, recordings=recording.ids, request_key=request_key)
        elif call:
            if topic or call.organization_id != member.organization_id or not call.ended_at:
                raise UserError("仅可跟进本组织已结束的会议。")
            row = self._mine(member, calls=call.ids, request_key=request_key)
        else:
            if request_key != "all":
                raise UserError("请选择会议中的请求。")
            row = self._mine(member, [topic])
        if request_key != "all":
            rows = (call or recording)._request_rows()
            if not self._reviewable(rows, row) or not any(r["key"] == request_key for r in rows):
                raise UserError("请求已更新，请重新查看。")
        if action == "clear":
            row.unlink()
            return
        if action == "revision":
            if call or recording or not topic or not version:
                raise UserError("只能跟进已发布的议题。")
            edition = self.env["waveacross.publication"].sudo().search([
                ("organization_id", "=", member.organization_id.id), ("topic", "=", topic),
                ("version", "=", version), ("current", "=", True), ("withdrawn", "=", False),
            ]).try_lock_for_update()
            if not edition:
                raise UserError("请打开当前已发布的版本。")
            if row:
                if row.after_edition_id == edition and not row.due:
                    return
                raise UserError("已有提醒，请先取消。")
            self.sudo().create({"membership_id": member.id, "topic": topic, "after_edition_id": edition.id})
            return
        due = fields.Datetime.now() + timedelta(hours=hours[action])
        if row:
            row.write({"due": due, "after_edition_id": False})
        else:
            self.sudo().create(
                {"membership_id": member.id, "topic": topic, "call_id": call.id if call else False,
                 "due": due, "recording_id": recording.id if recording else False, "request_key": request_key}
            )

    @api.model
    def _release_revisions(self, previous=None):
        """Fire once, in the publication transaction. The scheduled pass catches concurrent signups."""
        domain = [("due", "=", False), ("after_edition_id", "!=", False)]
        if previous:
            domain.append(("after_edition_id", "=", previous.id))
        else:
            domain.append(("after_edition_id.current", "=", False))
        waiting = self.sudo().search(domain)
        if not waiting:
            return
        if not previous:
            # A withdrawal also ends an edition but must never send an alert.
            heads = self.env["waveacross.publication"].sudo().search([
                ("organization_id", "in", waiting.membership_id.organization_id.ids),
                ("topic", "in", waiting.mapped("topic")), ("current", "=", True), ("withdrawn", "=", False),
            ])
            versions = {(r.organization_id.id, r.topic): r.version for r in heads}
            waiting = waiting.filtered(lambda r: versions.get((r.membership_id.organization_id.id, r.topic), 0)
                                       > r.after_edition_id.version)
        waiting.write({"due": fields.Datetime.now()})

    def _display(self):
        self.ensure_one()
        trigger = {"after_version": self.after_edition_id.version} if self.after_edition_id else {}
        if not self.due:
            return {**trigger, "ready": False, "at": None, "when": None}
        # Use the account zone on every surface, even if the browser is travelling.
        zone = self.membership_id.user_id.tz or "UTC"
        local = fields.Datetime.context_timestamp(self.with_context(tz=zone), self.due)
        return {**trigger, "at": self.due.isoformat() + "Z", "ready": self.due <= fields.Datetime.now(),
                "when": local.isoformat(sep=" ", timespec="minutes")}
