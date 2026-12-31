"""Account-private recording index. Event delivery only wakes the scheduled reader."""

from collections import Counter
from datetime import UTC, datetime, timedelta
from random import uniform

from odoo import api, fields, models
from odoo.exceptions import UserError

from . import tencent
from .recordings import ConsentExpired, RateLimited

WINDOW = timedelta(days=30)
INTERVAL = timedelta(minutes=10)
RECENT = timedelta(hours=6)
REVISIT = timedelta(minutes=2)
PAGES_PER_BURST = 4


def utc(value):
    return value.replace(tzinfo=UTC).isoformat()


def recorded_at(row):
    return datetime.fromisoformat(row.get("created") or row["at"]).astimezone(UTC).replace(tzinfo=None)


class RecordingAlert(models.Model):
    _name = "waveacross.recording.alert"
    _description = "私人纪要提醒"
    _order = "recorded_at desc, id desc"
    _log_access = False

    source_id = fields.Many2one("waveacross.source", required=True, index=True, ondelete="cascade")
    external_id = fields.Char(required=True)
    recorded_at = fields.Datetime(required=True)
    meeting_at = fields.Datetime()
    title = fields.Char()
    changed_minutes = fields.Boolean(copy=False)
    confirmed = fields.Datetime()
    meet_pending = fields.Boolean(copy=False)
    meet_check_at = fields.Datetime(index=True, copy=False)
    _once = models.Constraint("UNIQUE(source_id, external_id)", "重复的录制提醒。")

    def _record(self):
        self.ensure_one()
        row = {"id": self.external_id, "title": self.title, "at": utc(self.meeting_at or self.recorded_at), "pending": False}
        if self.meeting_at:
            row["created"] = utc(self.recorded_at)
        return row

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
            ("source_id.provider", "in", ["tencent", "meet", "zoom", "teams"]),
            "|", ("source_id.provider", "!=", "zoom"), "&", ("source_id.zoom_grant_id", "!=", False),
            ("source_id.zoom_grant_id.revoked", "=", False),
            ("meet_pending", "=", False),
            ("source_id.state", "=", "active"),
            ("source_id.watch_since", "!=", False),
            ("source_id.problem", "=", False),
            ("recorded_at", ">=", fields.Datetime.now() - WINDOW),
            ("title", "!=", False),
        ]

    @api.model
    def _counts(self, organizations):
        counts = self.sudo()._read_group(self._mine(organizations), ["source_id"], ["__count"])
        totals = Counter()
        for source, count in counts:
            if source.membership_id.organization_id == source.organization_id:
                totals[source.organization_id.id] += count
        return totals

    def _mark_read(self):
        self.write({"title": False, "meet_check_at": False, "changed_minutes": False})

    @api.model
    def _changed_recording(self, item, now):
        """Reopen only a recording already tracked by this member's private watch."""
        source = item.source_id
        if not source.watch_since:
            return
        old = self.sudo().search([("source_id", "=", source.id), ("external_id", "=", item.external_id),
                                  ("recorded_at", ">=", max(source.watch_since, now - WINDOW))], limit=1)
        if old:
            # Old tabs acknowledge specific inbox IDs. Give the correction its own ID.
            values = {"source_id": source.id, "external_id": item.external_id, "title": item.recording_title,
                      "recorded_at": old.recorded_at, "meeting_at": item.sent_at if source.provider == "zoom" else False,
                      "confirmed": now,
                      "changed_minutes": True}
            old.unlink()
            self.sudo().create(values)

    @api.model
    def _choice(self, member, source, choice):
        if not choice.isdecimal() or len(choice) > 10 or not 0 < int(choice) < 2**31:
            return self.browse()
        return self._unread(member, [("source_id", "=", source.id), ("id", "=", int(choice))])

    @api.model
    def _member_domain(self, member):
        self.env["waveacross.verification"]._check_current(member)
        return self._mine(member.organization_id) + [("source_id.membership_id", "=", member.id)]

    @api.model
    def _unread_count(self, member):
        return self.sudo().search_count(self._member_domain(member))

    @api.model
    def _unread(self, member, extra=None, *, offset=0, limit=None):
        return self.sudo().search(self._member_domain(member) + (extra or []), offset=offset, limit=limit)


class RecordingWatch(models.Model):
    _inherit = "waveacross.source"

    watch_since = fields.Datetime(copy=False)
    tencent_notes_since = fields.Datetime(copy=False)
    watch_due = fields.Datetime(copy=False, index=True)
    recent_due = fields.Datetime(copy=False, index=True)
    recent_cursor = fields.Json(copy=False)
    meet_due = fields.Datetime(index=True, copy=False)
    meet_failures = fields.Integer(copy=False)

    def _clear_watch(self):
        if self:
            self.env["waveacross.recording.alert"].sudo().search([("source_id", "in", self.ids)]).unlink()
            self.write(
                {
                    "watch_since": False,
                    "tencent_notes_since": False,
                    "meet_due": False,
                    "meet_failures": 0,
                    "watch_due": False,
                    "recent_due": False,
                    "recent_cursor": False,
                    "sync_cursor": False,
                    "checked_at": False,
                    "problem": False,
                }
            )

    def _stop(self, reason):
        self.filtered("watch_since")._clear_watch()
        super()._stop(reason)

    def _watch(self, member, enabled, *, tencent_notes=False):
        member.organization_id._lock()
        if self != self._personal_meetings(member, self.provider) or bool(self.watch_since) == enabled:
            raise UserError("连接已变更，请刷新后重试。")
        if enabled:
            now = fields.Datetime.now()
            self.write({"watch_since": now, "watch_due": now + timedelta(seconds=1),
                        "tencent_notes_since": now if self.provider == "tencent" and tencent_notes else False})
        else:
            self._clear_watch()

    def _watch_notes(self, member, enabled):
        member.organization_id._lock()
        if self != self._personal_meetings(member, "tencent") or not self.watch_since:
            raise UserError("连接已变更，请刷新后重试。")
        if bool(self.tencent_notes_since) == enabled:
            return
        now = fields.Datetime.now()
        if not enabled:
            self.env["waveacross.recording.alert"].sudo().search([
                ("source_id", "=", self.id), ("external_id", "=like", tencent.NOTE_PREFIX + "%"),
            ]).unlink()
        # Start a new full sweep under the new scope. Keep the recording
        # inbox, its read markers, the event cursor and the provider cooldown.
        self.write({"tencent_notes_since": now if enabled else False, "watch_due": now + timedelta(seconds=1),
                    "sync_cursor": False})

    def _mark_opened(self, row):
        # Keep an identifier (without title) until it ages out, even when manually
        # previewed before the first poll. A retry must not re-notify the user.
        is_note = self.provider == "tencent" and row["id"].startswith(tencent.NOTE_PREFIX)
        since = self.tencent_notes_since if is_note else self.watch_since
        if not since or not row["at"] or recorded_at(row) < since:
            return
        alerts = self.env["waveacross.recording.alert"].sudo()
        existing = alerts.search([("source_id", "=", self.id), ("external_id", "=", row["id"])])
        if existing:
            existing._mark_read()
        else:
            alerts.create({"source_id": self.id, "external_id": row["id"], "recorded_at": recorded_at(row)})

    def _scan_recordings(self, now, *, recent=False):
        # A vendor page token belongs to an immutable query. Never move the
        # bounds of an in-flight sweep when a new recording arrives.
        if self.provider == "tencent" and self.read_after and self.read_after > now:
            self["recent_due" if recent else "watch_due"] = self.read_after
            return
        state = (self.recent_cursor if recent else self.sync_cursor) or {}
        window = RECENT if recent else WINDOW
        start = datetime.fromisoformat(state["start"]) if state else max(self.watch_since, now - window)
        end = datetime.fromisoformat(state["end"]) if state else now
        cursor, due = ("recent_cursor", "recent_due") if recent else ("sync_cursor", "watch_due")
        if start >= end:
            self[due] = now + timedelta(seconds=1)
            return
        # Tokens issued before the upgrade used 20 rows. Keep their original
        # page size until that particular sweep finishes.
        index_start = start
        note_page = state.get("stream") == "yuanbao"
        if note_page:
            size = 20
            index_start = max(start, self.tencent_notes_since)
            page = tencent.cli.notes(tencent.profile(self.account), (utc(index_start), utc(end)), state.get("page", ""))
        elif self.provider == "zoom":
            size = state.get("size", 30)
            page = self._zoom_reader().conferences(state.get("page", ""), window=(start, end), size=size)
        elif self.provider in ("meet", "teams"):
            size = state.get("size", 100)
            page = self._meet_recordings(state.get("page", ""), start, end, size)
        else:
            size = state.get("size", 20 if state else 30)
            page = tencent.cli.recordings(
                tencent.profile(self.account), state.get("page", ""), window=(utc(start), utc(end)), page_size=size
            )
        self._index_recordings(page["items"], index_start, end)
        # Event wake-ups cover recordings. A full reconciliation also checks
        # opted-in notes. Only prune after both independent searches finish.
        start_notes = (self.tencent_notes_since and self.tencent_notes_since < end
                       and not recent and not note_page and not page["next"])
        if page["next"] or start_notes:
            count = state.get("pages", 0) + 1
            # Let Odoo commit each page, then yield periodically, even for a
            # broken provider that keeps issuing fresh pagination tokens.
            next_read = now if count % PAGES_PER_BURST else now + timedelta(minutes=1)
            self.write(
                {
                    cursor: {
                        "start": start.isoformat(),
                        "end": end.isoformat(),
                        "page": page["next"],
                        "pages": count,
                        "size": size,
                        "again": state.get("again", False),
                        **({"stream": "yuanbao"} if start_notes or note_page else {}),
                    },
                    due: next_read,
                }
            )
            if not recent and not self.recent_due and not self.problem:
                self.recent_due = now + REVISIT
            return

        if recent:
            # A narrow read cannot establish the absence of older recordings.
            follow = now + REVISIT if self.sync_cursor else False
            if self.provider in ("meet", "zoom", "teams") and not self.sync_cursor and self.watch_due > now + INTERVAL:
                follow = now + INTERVAL
            self.write(
                {
                    "recent_cursor": False,
                    "recent_due": now + timedelta(minutes=1) if state.get("again") else follow,
                }
            )
            return
        self.env["waveacross.recording.alert"].sudo().search(
            [
                ("source_id", "=", self.id),
                "|",
                ("recorded_at", "<", start),
                "&",
                ("title", "!=", False),
                ("confirmed", "<", end),
            ]
        ).unlink()
        # An older fast scan must not recreate a recording just removed by
        # this complete, newer sweep. Keep a coalesced wake-up if one arrived.
        if self.recent_cursor and datetime.fromisoformat(self.recent_cursor["end"]) <= end:
            self.recent_due = now if self.recent_cursor.get("again") else False
            self.recent_cursor = False
        # Poll scheduled sources between full sweeps. Once a connection has more than six hours
        # of history, poll recent conferences between hourly reconciliations.
        interval = INTERVAL
        if self.provider in ("meet", "zoom", "teams") and not self.recent_cursor:
            if self.watch_since < now - RECENT:
                interval = timedelta(hours=1)
            self.recent_due = now + INTERVAL if interval > INTERVAL else False
        self.write({"checked_at": now, "problem": False, "sync_cursor": False, "watch_due": now + interval})

    def _index_recordings(self, items, start, end):
        alerts = self.env["waveacross.recording.alert"].sudo()
        batch = {
            row["id"]: row
            for row in items
            if row["at"] and not row["pending"] and start <= recorded_at(row) <= end
        }
        current = alerts.search([("source_id", "=", self.id), ("external_id", "in", list(batch))])
        # Older pages may overlap a newer preview. Never replace a more
        # recent title or re-notify after a member has opened the recording.
        fresh = current.filtered(lambda alert: alert.title and (not alert.confirmed or alert.confirmed <= end))
        for alert in fresh:
            row = batch[alert.external_id]
            if alert.title != row["title"]:
                alert.title = row["title"]
        fresh.write({"confirmed": end})
        for alert in current:
            del batch[alert.external_id]
        if batch:
            alerts.create(
                [
                    {
                        "source_id": self.id,
                        "external_id": row["id"],
                        "title": row["title"],
                        "recorded_at": recorded_at(row),
                        "meeting_at": recorded_at({"at": row["at"]}) if self.provider == "zoom" else False,
                        "confirmed": end,
                        "meet_pending": self.provider in ("meet", "teams"),
                    }
                    for row in batch.values()
                ]
            )
            if self.provider in ("meet", "teams"):
                # A frozen search can span several cron runs. Its end timestamp
                # must never undo the current batch's one-minute cooldown.
                now = fields.Datetime.now()
                self.meet_due = min(self.meet_due, now + timedelta(minutes=1)) if self.meet_due else now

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
        if source.problem:
            return
        if source.recent_cursor:
            # A later event cannot be part of the frozen interval. Coalesce
            # it into a single follow-up without bypassing the rate limit.
            if not source.recent_cursor.get("again"):
                source.recent_cursor = {**source.recent_cursor, "again": True}
            return
        if source.recent_due and source.recent_due <= now:
            return
        source.recent_due = max(now, source.read_after or now)
        self.env.ref("waveacross_workspace.cron_recording_alerts")._trigger()

    read_after = fields.Datetime(copy=False)

    def _defer_reads(self, delay):
        until = fields.Datetime.now() + delay
        self.read_after = max(self.read_after or until, until)
        for field in ("recent_due", "meet_due", "watch_due"):
            if self[field] and self[field] < until:
                self[field] = until

    def _retry_recordings(self, now, recent, checking=False):
        # A narrow read never clears an access failure. Resume the history
        # sweep after backoff and restart it if a token fails twice.
        state = self.sync_cursor
        if state and not recent and not checking:
            state = {**state, "retry": True} if not state.get("retry") else False
        delay = REVISIT
        if self.provider in ("meet", "zoom", "teams"):
            self.meet_failures = min(6, self.meet_failures + 1)
            delay = timedelta(minutes=2**self.meet_failures, seconds=uniform(0, 30))
            if self.meet_due:
                self.meet_due = now + delay + (timedelta() if checking else timedelta(minutes=1))
        self.write(
            {
                "sync_cursor": state,
                "recent_cursor": False,
                "recent_due": False,
                "problem": "同步暂时中断，将自动重试。",
                "watch_due": now + delay,
            }
        )

    @api.model
    def _poll_recordings(self):
        now = fields.Datetime.now()
        domain = [("provider", "in", ["tencent", "meet", "zoom", "teams"]), ("state", "=", "active"), ("watch_since", "!=", False)]
        sources = self.sudo()
        # Check current membership on each callback. The scheduler starts the
        # next page in a new transaction, including for the same connection.
        for due in ("recent_due", "meet_due", "watch_due"):
            source = sources.search(domain + [(due, "<=", now)], order=f"{due},id", limit=1)
            if source:
                break
        else:
            return
        if source not in source._visible(source.organization_id):
            source._stop("成员授权已失效")
        else:
            try:
                with self.env.cr.savepoint():
                    if due == "meet_due":
                        source._check_meet_transcripts(now)
                    else:
                        source._scan_recordings(now, recent=due == "recent_due")
                    if source.meet_failures and not source.problem:
                        source.meet_failures = 0
            except ConsentExpired:
                source._stop("个人授权已失效")
            except RateLimited as exc:
                if source.provider != "tencent":
                    source._retry_recordings(now, due == "recent_due", due == "meet_due")
                source._defer_reads(exc.delay)
            except (ValueError, OSError):
                source._retry_recordings(now, due == "recent_due", due == "meet_due")
        if self.env.context.get("ir_cron_progress_id"):
            remaining = sources.search_count(
                domain + ["|", "|", ("watch_due", "<=", now), ("recent_due", "<=", now), ("meet_due", "<=", now)]
            )
            self.env["ir.cron"]._commit_progress(1, remaining=remaining)
