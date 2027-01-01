"""Google Meet v2. Only confirmed quotes leave the private transcript reader."""

import re
from datetime import UTC, datetime, timedelta
from time import monotonic
from urllib.parse import urlsplit

import requests

from odoo import api, fields, models
from odoo.exceptions import UserError
from .recordings import RateLimited

SERVICE = "waveacross_meet"
SCOPE = "https://www.googleapis.com/auth/meetings.space.readonly"
ROOT = "/my/waveacross/sources/meet"
CALLBACK = ROOT + "/callback"


def instant(value):
    if not isinstance(value, str):
        raise ValueError("Missing Meet timestamp")
    stamp = datetime.fromisoformat(value)
    if stamp.tzinfo is None:
        raise ValueError("Missing timezone")
    return stamp.astimezone(UTC)


def resource(row, parent):
    if not isinstance(row, dict):
        raise ValueError("Invalid Meet record")
    name = row.get("name", "")
    if not isinstance(name, str) or not re.fullmatch(re.escape(parent) + r"/[a-zA-Z0-9_-]+", name):
        raise ValueError("Unexpected Meet resource")
    return name


def conference(item):
    name = resource(item, "conferenceRecords")
    start = instant(item.get("startTime"))
    end = instant(item["endTime"]) if item.get("endTime") else None
    if end and end < start:
        raise ValueError("Invalid Meet interval")
    minutes = max(1, round((end - start).total_seconds() / 60)) if end else 0
    return {
        "id": name, "at": start.isoformat(), "end": end.isoformat() if end else "",
        "minutes": minutes, "title": f"Google Meet · {minutes} 分钟" if end else "Google Meet",
    }


def excerpt(rows):
    return "\n".join(f"{row['offset']}  {row['text']}" if row["offset"] else row["text"] for row in rows)


def note(row, folder, start):
    key = resource(row, folder)
    offset = (instant(row.get("startTime")) - start).total_seconds()
    if offset < 0 or not isinstance(row.get("text"), str):
        raise ValueError("Invalid Meet entry")
    minutes, seconds = divmod(int(offset), 60)
    return {"id": key, "text": row["text"].strip(), "time": offset, "offset": f"{minutes:02d}:{seconds:02d}"}


class MeetReader:
    def __init__(self, access):
        if not access:
            raise ValueError("Missing Meet authorization")
        self.access = access
        self.deadline = monotonic() + 24
        self.remaining = 64

    def get(self, path, **params):
        left = self.deadline - monotonic()
        if left <= 0 or not self.remaining:
            raise ValueError("Incomplete transcript")
        self.remaining -= 1
        result = requests.get(
            "https://meet.googleapis.com/v2/" + path,
            headers={"Authorization": "Bearer " + self.access},
            params=params,
            timeout=min(left, 8),
            allow_redirects=False,
        )
        if result.status_code == 429:
            raise RateLimited.from_response(result)
        if result.status_code == 403:
            raise PermissionError("Meet resource not accessible")
        if result.status_code in (404, 410):
            raise FileNotFoundError("Meet record no longer available")
        if result.status_code != 200:
            raise OSError("Meet read failed")
        data = result.json()
        if not isinstance(data, dict):
            raise ValueError("Invalid Meet response")
        for key in ("conferenceRecords", "transcripts", "transcriptEntries"):
            if not isinstance(data.get(key, []), list):
                raise ValueError("Invalid Meet list")
        if not isinstance(data.get("nextPageToken", ""), str):
            raise ValueError("Invalid Meet page token")
        return data

    def conferences(self, token="", *, window=None, size=15):
        params = {"pageSize": size, "fields": "nextPageToken,conferenceRecords(name,startTime,endTime)"}
        if token:
            params["pageToken"] = token
        if window:
            start, end = (stamp.isoformat() + "Z" for stamp in window)
            params["filter"] = f'start_time>="{start}" AND start_time<="{end}"'
        data = self.get("conferenceRecords", **params)
        if token and token == data.get("nextPageToken"):
            raise ValueError("Repeated meeting page")
        return {"items": [conference(row) for row in data.get("conferenceRecords", [])],
                "next": data.get("nextPageToken", "")}

    def ready(self, key):
        # The background job never requests entries or document destinations.
        folder = key + "/transcripts"
        found = False
        try:
            for part in self.pages(folder, "transcripts", fields="nextPageToken,transcripts(name,state)"):
                resource(part, folder)
                if part.get("state") != "FILE_GENERATED":
                    return False
                found = True
        except (FileNotFoundError, PermissionError):
            # A participant can see a conference without access to its transcript.
            return False
        return found

    def pages(self, path, key, **options):
        seen = set()
        params = {"pageSize": 100, **options}
        while True:
            data = self.get(path, **params)
            yield from data.get(key, [])
            token = data.get("nextPageToken")
            if not token:
                return
            if not isinstance(token, str) or token in seen:
                raise ValueError("Repeated Meet page")
            seen.add(token)
            params["pageToken"] = token

    def transcript(self, record):
        folder = record["id"] + "/transcripts"
        start = instant(record["at"])
        notes = {}
        for part in self.pages(folder, "transcripts"):
            name = resource(part, folder)
            if part.get("state") != "FILE_GENERATED":
                raise UserError("会议转写仍在生成，请稍后再试。")
            for row in self.pages(name + "/entries", "transcriptEntries"):
                entry = note(row, name + "/entries", start)
                if entry["text"]:
                    notes[entry["id"]] = entry
        return sorted(notes.values(), key=lambda row: (row["time"], row["id"]))


class MeetSource(models.Model):
    _inherit = "waveacross.source"

    meet_refresh = fields.Char(groups="base.group_system", copy=False)

    @api.model
    def _meet_redirect(self):
        origin = self.env["ir.config_parameter"].sudo().get_str("web.base.url") or ""
        url = urlsplit(origin)
        if (url.scheme == "https" or (url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1"))) and url.hostname:
            return f"{url.scheme}://{url.netloc}" + CALLBACK
        return ""

    @api.model
    def _meet_enabled(self):
        return bool(
            self.env["google.service"]._get_client_id(SERVICE)
            and self.env["ir.config_parameter"].sudo().get_str("google_waveacross_meet_client_secret")
            and self._meet_redirect()
        )

    @api.model
    def _connect_meet(self, member, refresh):
        org = member.organization_id
        org._lock()
        member.invalidate_recordset()
        if not refresh or not self._meet_enabled() or self._personal_meetings(member, "meet"):
            raise UserError("请重新检查 Google Meet 连接。")
        source = self.sudo().create({
            "provider": "meet", "organization_id": org.id, "membership_id": member.id,
            "operator_id": member.user_id.id, "name": "Google Meet", "state": "active",
            "account": self.env["google.service"]._get_client_id(SERVICE),
            "meet_refresh": refresh, "since": fields.Datetime.now(),
        })
        org._log(member.user_id, "连接个人 Google Meet", member)
        return source

    def _meet_reader(self):
        self.ensure_one()
        service = self.env["google.service"]
        if (self.state != "active" or not self.meet_refresh or not self._meet_enabled()
                or self.account != service._get_client_id(SERVICE)):
            raise ValueError("Meet connection changed")
        self._check_read_after()
        access, _ = service._refresh_google_token(SERVICE, self.meet_refresh)
        return MeetReader(access)

    def _meeting_reader(self):
        self.ensure_one()
        return {"meet": self._meet_reader, "teams": self._teams_reader, "zoom": self._zoom_reader}[self.provider]()

    def _meet_recordings(self, token, start, end, size):
        page = self._meeting_reader().conferences(token, window=(start, end), size=size)
        # A conference in progress can still produce more transcript segments.
        for row in page["items"]:
            row["pending"] = not row["end"]
        return page

    def _check_meet_transcripts(self, now):
        # Refresh one grant per batch. Give recently ended meetings priority
        # over periodic rechecks when a member has a backlog.
        alerts = self.env["waveacross.recording.alert"].sudo()
        domain = [("source_id", "=", self.id), ("title", "!=", False)]
        fresh = domain + [("meet_check_at", "=", False)]
        scheduled = domain + [("meet_check_at", "!=", False)]
        batch = alerts.search(fresh, limit=5)
        if len(batch) < 5:
            batch |= alerts.search(scheduled + [("meet_check_at", "<=", now)],
                                   order="meet_check_at,recorded_at desc,id", limit=5 - len(batch))
        if batch:
            reader = self._meeting_reader()
            for alert in batch:
                ready = reader.ready(alert.external_id)
                age = now - alert.recorded_at
                delay = timedelta(minutes=10 if age < timedelta(hours=6) else 60)
                if not ready and age >= timedelta(days=1):
                    delay = timedelta(days=1)
                alert.write({"meet_pending": not ready, "meet_check_at": now + delay})
        if alerts.search_count(fresh, limit=1):
            self.meet_due = now + timedelta(minutes=1)
        else:
            first = alerts.search(scheduled, order="meet_check_at,id", limit=1)
            self.meet_due = max(now + timedelta(minutes=1), first.meet_check_at) if first else False

    def _stop(self, reason):
        self.filtered(lambda row: row.provider == "meet").write({"meet_refresh": False})
        super()._stop(reason)

    def _read_recording(self, item):
        if self.provider == "meet":
            return self._read_meet_entry(item)
        if self.provider not in ("zoom", "teams"):
            return super()._read_recording(item)
        row = {"id": item.external_id, "at": item.sent_at.isoformat() + "Z", "title": item.recording_title}
        try:
            reader = self._meeting_reader()
            current = reader.transcript(row)
            if self.provider == "teams" and item.recording_cities and item.recording_cities != reader.venues:
                return ""
        except FileNotFoundError:
            return ""
        ids = set(item.meet_entries or [])
        selected = [note for note in current if note["id"] in ids]
        return excerpt(selected) if len(selected) == len(ids) else ""

    def _read_meet_entry(self, item):
        reader = self._meet_reader()
        notes = []
        for key in item.meet_entries or []:
            if not re.fullmatch(re.escape(item.external_id) + r"/transcripts/[a-zA-Z0-9_-]+/entries/[a-zA-Z0-9_-]+", key):
                raise ValueError("Invalid Meet citation")
            try:
                row = reader.get(key)
            except FileNotFoundError:
                return ""
            if row.get("name") != key:
                raise ValueError("Meet citation changed")
            notes.append(note(row, key.rsplit("/", 1)[0], item.sent_at.replace(tzinfo=UTC)))
        return excerpt(notes)


class MeetMessage(models.Model):
    _inherit = "waveacross.source.message"

    meet_entries = fields.Json(copy=False)
