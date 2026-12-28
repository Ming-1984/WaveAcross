"""Account-private recording index. Event delivery only wakes the scheduled reader."""

from datetime import UTC, datetime, timedelta

from odoo import api, fields, models
from odoo.exceptions import UserError

from . import tencent

WINDOW = timedelta(days=30)
INTERVAL = timedelta(minutes=10)


def utc(value):
    return value.replace(tzinfo=UTC).isoformat()


def recorded_at(row):
    return datetime.fromisoformat(row["at"]).astimezone(UTC).replace(tzinfo=None)


class RecordingAlert(models.Model):
    _name = "waveacross.recording.alert"
    _description = "私人纪要提醒"
    _order = "recorded_at desc, id desc"
    _log_access = False

    source_id = fields.Many2one("waveacross.source", required=True, index=True, ondelete="cascade")
    external_id = fields.Char(required=True)
    recorded_at = fields.Datetime(required=True)
    title = fields.Char()
    confirmed = fields.Datetime()
    _once = models.Constraint("UNIQUE(source_id, external_id)", "重复的录制提醒。")

    def _record(self):
        self.ensure_one()
        return {"id": self.external_id, "title": self.title, "at": utc(self.recorded_at), "pending": False}

    @api.autovacuum
    def _expire(self):
        self.sudo().search([("recorded_at", "<", fields.Datetime.now() - WINDOW)]).unlink()

    @api.model
    def _mine(self, organizations):
        return [
            ("source_id.membership_id.user_id", "=", self.env.uid),
            ("source_id.membership_id.user_id.active", "=", True),
            ("source_id.membership_id.state", "=", "trusted"),
            ("source_id.membership_id.kind", "=", "internal"),
            ("source_id.organization_id", "in", organizations.ids),
            ("source_id.organization_id.state", "=", "approved"),
            ("source_id.organization_id.owner_id.active", "=", True),
            ("source_id.operator_id", "=", self.env.uid),
            ("source_id.provider", "=", "tencent"),
            ("source_id.state", "=", "active"),
            ("source_id.watch_since", "!=", False),
            ("source_id.problem", "=", False),
            ("recorded_at", ">=", fields.Datetime.now() - WINDOW),
            ("title", "!=", False),
        ]

    @api.model
    def _counts(self, organizations):
        counts = self.sudo()._read_group(self._mine(organizations), ["source_id"], ["__count"])
        return {
            source.organization_id.id: count
            for source, count in counts
            if source.membership_id.organization_id == source.organization_id
        }

    @api.model
    def _unread(self, member):
        self.env["waveacross.verification"]._check_current(member)
        return self.sudo().search(
            self._mine(member.organization_id) + [("source_id.membership_id", "=", member.id)]
        )


class RecordingWatch(models.Model):
    _inherit = "waveacross.source"

    watch_since = fields.Datetime(copy=False)
    watch_due = fields.Datetime(copy=False, index=True)

    def _clear_watch(self):
        if self:
            self.env["waveacross.recording.alert"].sudo().search([("source_id", "in", self.ids)]).unlink()
            self.write(
                {
                    "watch_since": False,
                    "watch_due": False,
                    "sync_cursor": False,
                    "checked_at": False,
                    "problem": False,
                }
            )

    def _stop(self, reason):
        self.filtered("watch_since")._clear_watch()
        super()._stop(reason)

    def _watch(self, member, enabled):
        member.organization_id._lock()
        if self != self._personal_meetings(member) or bool(self.watch_since) == enabled:
            raise UserError("连接已变更，请刷新后重试。")
        if enabled:
            now = fields.Datetime.now()
            self.write({"watch_since": now, "watch_due": now + timedelta(seconds=1)})
        else:
            self._clear_watch()

    def _mark_opened(self, row):
        # Keep an identifier (without title) until it ages out, even when manually
        # previewed before the first poll. A retry must not re-notify the user.
        if not self.watch_since or not row["at"] or recorded_at(row) < self.watch_since:
            return
        alerts = self.env["waveacross.recording.alert"].sudo()
        existing = alerts.search([("source_id", "=", self.id), ("external_id", "=", row["id"])])
        if existing:
            existing.title = False
        else:
            alerts.create({"source_id": self.id, "external_id": row["id"], "recorded_at": recorded_at(row)})

    def _scan_recordings(self, now):
        state = self.sync_cursor or {}
        start = datetime.fromisoformat(state["start"]) if state else max(self.watch_since, now - WINDOW)
        end = datetime.fromisoformat(state["end"]) if state else now
        if start >= end:
            return
        page = tencent.cli.recordings(
            tencent.profile(self.account), state.get("page", ""), window=(utc(start), utc(end))
        )
        alerts = self.env["waveacross.recording.alert"].sudo()
        batch = {
            row["id"]: row
            for row in page["items"]
            if row["at"] and not row["pending"] and start <= recorded_at(row) <= end
        }
        current = alerts.search([("source_id", "=", self.id), ("external_id", "in", list(batch))])
        unread = current.filtered("title")
        unread.write({"confirmed": end})
        for alert in current:
            row = batch.pop(alert.external_id)
            if alert.title and alert.title != row["title"]:
                alert.title = row["title"]
        if batch:
            alerts.create(
                [
                    {
                        "source_id": self.id,
                        "external_id": row["id"],
                        "title": row["title"],
                        "recorded_at": recorded_at(row),
                        "confirmed": end,
                    }
                    for row in batch.values()
                ]
            )
        if page["next"]:
            self.write(
                {
                    "sync_cursor": {"start": start.isoformat(), "end": end.isoformat(), "page": page["next"]},
                    "watch_due": now,
                }
            )
            return
        # Remove stale entries only after the final page. A partial scan never
        # proves that an older file has gone away.
        alerts.search(
            [
                ("source_id", "=", self.id),
                "|",
                ("recorded_at", "<", start),
                "&",
                ("title", "!=", False),
                ("confirmed", "<", end),
            ]
        ).unlink()
        self.write({"checked_at": now, "problem": False, "sync_cursor": False, "watch_due": now + INTERVAL})

    @api.model
    def _listeners(self):
        rows = self.sudo().search(
            [
                ("provider", "=", "tencent"),
                ("state", "=", "active"),
                ("watch_since", "!=", False),
                ("operator_id.active", "=", True),
                ("membership_id.state", "=", "trusted"),
                ("membership_id.kind", "=", "internal"),
                ("organization_id.state", "=", "approved"),
                ("organization_id.owner_id.active", "=", True),
            ]
        )
        return {
            s.id: s.account
            for s in rows
            if s.membership_id.user_id == s.operator_id and s.membership_id.organization_id == s.organization_id
        }

    @api.model
    def _wake_recordings(self, source_id, account):
        source = self.sudo().browse(source_id).exists()
        if (
            not source
            or not source.watch_since
            or source.provider != "tencent"
            or source.account != account
            or source not in source._visible(source.organization_id)
        ):
            return
        now = fields.Datetime.now()
        if source.watch_due > now:
            source.watch_due = now
            self.env.ref("waveacross_workspace.cron_recording_alerts")._trigger()

    @api.model
    def _poll_recordings(self):
        now = fields.Datetime.now()
        due = self.sudo().search(
            [
                ("provider", "=", "tencent"),
                ("state", "=", "active"),
                ("watch_since", "!=", False),
                ("watch_due", "<=", now),
            ],
            order="watch_due,id",
            limit=12,
        )
        for index, source in enumerate(due):
            if source not in source._visible(source.organization_id):
                source._stop("成员授权已失效")
            else:
                try:
                    with self.env.cr.savepoint():
                        source._scan_recordings(now)
                except (ValueError, OSError):
                    source.write(
                        {
                            "problem": "同步暂时中断，将自动重试。",
                            "sync_cursor": False,
                            "watch_due": now + timedelta(minutes=2),
                        }
                    )
            if self.env.context.get("ir_cron_progress_id"):
                if not self.env["ir.cron"]._commit_progress(1, remaining=len(due) - index - 1):
                    break
