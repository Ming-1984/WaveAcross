"""Teams calendar occurrences and delegated Graph transcript access."""

from datetime import UTC, datetime, timedelta
from importlib.util import find_spec
from time import monotonic
from urllib.parse import quote, urlsplit

import requests
from odoo import api, fields, models
from odoo.exceptions import UserError

from .meet import instant
from .recordings import ConsentExpired, RateLimited
from .verification import revision

ROOT = "/my/waveacross/sources/teams"
CALLBACK = ROOT + "/callback"
SCOPES = ["Calendars.ReadBasic", "OnlineMeetings.Read", "OnlineMeetingTranscript.Read.All"]
GRAPH = "https://graph.microsoft.com/v1.0/me/"
EVENT = "id,subject,start,end,isCancelled,isOnlineMeeting,onlineMeetingProvider,sensitivity"


def installed():
    return bool(find_spec("msal") and find_spec("webvtt"))


def config(env):
    params = env["ir.config_parameter"].sudo()
    client = params.get_str("waveacross.teams_client_id")
    secret = params.get_str("waveacross.teams_client_secret")
    url = urlsplit(params.get_str("web.base.url") or "")
    if (client and secret and installed() and url.hostname and not url.username and not url.password
            and (url.scheme == "https" or (url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1")))):
        return client, secret, f"{url.scheme}://{url.netloc}" + CALLBACK


def application(settings, saved=None):
    import msal

    cache = msal.SerializableTokenCache()
    if saved:
        cache.deserialize(saved)
    app = msal.ConfidentialClientApplication(
        settings[0], client_credential=settings[1], authority="https://login.microsoftonline.com/organizations",
        token_cache=cache, instance_discovery=False, timeout=8,
    )
    return app, cache


def authorize(settings, pending):
    app, _ = application(settings)
    flow = app.initiate_auth_code_flow(
        SCOPES, redirect_uri=settings[2], state=pending["nonce"], prompt="select_account",
    )
    pending.update(client=settings[0], uri=settings[2], flow=flow)
    return flow["auth_uri"]


def exchange(settings, flow, state, code):
    app, cache = application(settings)
    result = app.acquire_token_by_auth_code_flow(flow, {"state": state, "code": code})
    granted = {s.rsplit("/", 1)[-1].lower() for s in result.get("scope", "").split()}
    if (not result.get("access_token") or not result.get("refresh_token") or len(app.get_accounts()) != 1
            or not all(s.lower() in granted for s in SCOPES)):
        raise PermissionError("Incomplete Teams consent")
    TeamsReader(result["access_token"]).conferences()
    return cache.serialize()


def identifier(row):
    key = row.get("id") if isinstance(row, dict) else None
    if not isinstance(key, str) or not key.strip() or key in (".", ".."):
        raise ValueError("Missing Graph identifier")
    return key


def utc_time(value):
    if not isinstance(value, dict) or value.get("timeZone") != "UTC":
        raise ValueError("Expected UTC calendar response")
    stamp = datetime.fromisoformat(value.get("dateTime") or "")
    if stamp.tzinfo and stamp.utcoffset():
        raise ValueError("Invalid UTC timestamp")
    return stamp.replace(tzinfo=UTC)


def occurrence(event):
    key = identifier(event)
    if (event.get("isCancelled") is not False or event.get("isOnlineMeeting") is not True
            or event.get("onlineMeetingProvider") != "teamsForBusiness"
            or event.get("sensitivity") != "normal"):
        return
    start, end = utc_time(event.get("start")), utc_time(event.get("end"))
    if end > datetime.now(UTC) or end <= start:
        return
    return {"id": key, "at": start.isoformat(), "end": end.isoformat(),
            "title": (event.get("subject") or "").strip() or "Microsoft Teams",
            "minutes": max(1, round((end - start).total_seconds() / 60))}


def venue_cities(event):
    # Never index a room name, street address, coordinate or participant location.
    locations = event.get("locations") or [event.get("location")]
    cities = set()
    for place in locations:
        if not isinstance(place, dict) or not isinstance(place.get("address"), dict):
            continue
        city = place["address"].get("city")
        if not isinstance(city, str):
            continue
        city = city.strip()
        if 1 <= len(city) <= 64 and all(c.isalpha() or c in " .-'’" for c in city):
            cities.add(city)
    return sorted(cities) if len(cities) <= 12 else []


class TeamsReader:
    def __init__(self, access):
        if not access:
            raise PermissionError("Missing Teams authorization")
        self.venues = []
        self.access = access
        self.deadline = monotonic() + 24
        self.remaining = 64

    def get(self, url, params=None, *, accept="application/json"):
        left = self.deadline - monotonic()
        if left <= 0 or not self.remaining:
            raise OSError("Incomplete Teams response")
        self.remaining -= 1
        response = requests.get(
            url, headers={"Authorization": "Bearer " + self.access, "Accept": accept,
                          "Prefer": 'outlook.timezone="UTC", IdType="ImmutableId"'},
            params=params, timeout=min(8, left), allow_redirects=False,
        )
        if response.status_code in (404, 410):
            raise FileNotFoundError("Teams item no longer available")
        if response.status_code == 403:
            if accept == "text/vtt":
                error = response.json().get("error") or {}
                if (error.get("innerError") or {}).get("code") == "SpeakerAttributionNotAllowed":
                    return self.get(url, accept="application/vnd.microsoft.graph.transcript+text")
            raise PermissionError("Teams item unavailable")
        if response.status_code == 429:
            delay = response.headers.get("Retry-After", "")
            if delay.isdecimal() and len(delay) <= 8:
                raise RateLimited(max(1, int(delay)))
        if response.status_code != 200:
            raise OSError("Graph request failed")
        if accept != "application/json":
            return response.content.decode("utf-8-sig")
        data = response.json()
        if not isinstance(data, dict):
            raise ValueError("Invalid Graph response")
        return data

    def page(self, path, token="", **params):
        url = GRAPH + path

        def check(link):
            if not isinstance(link, str) or (link and (not link.startswith(url + "?") or "#" in link)):
                raise ValueError("Unexpected Graph continuation")

        check(token)
        data = self.get(token or url, None if token else params)
        more = data.get("@odata.nextLink", "")
        check(more)
        if not isinstance(data.get("value"), list) or (more and more == token):
            raise ValueError("Invalid Graph page")
        return data["value"], more

    def pages(self, path, **params):
        token = ""
        seen = set()
        while token not in seen:
            seen.add(token)
            rows, token = self.page(path, token, **params)
            yield from rows
            if not token:
                return
        raise ValueError("Repeated Graph page")

    def conferences(self, token="", *, window=None, size=15):
        now = fields.Datetime.now()
        start, end = window or (now - timedelta(days=30), now)
        events, more = self.page("calendarView", token, startDateTime=start.isoformat() + "Z",
                                 endDateTime=end.isoformat() + "Z", **{
                                     "$select": EVENT, "$orderby": "start/dateTime desc", "$top": size,
                                 })
        return {"items": [row for event in events if (row := occurrence(event))], "next": more}

    def parts(self, key, expected=None):
        fields = EVENT + ",onlineMeeting"
        if expected:
            fields += ",location,locations"
        event = self.get(GRAPH + "events/" + quote(key, safe=""), {"$select": fields})
        row = occurrence(event)
        if not row or row["id"] != key:
            return []
        if expected and (instant(expected["at"]) != instant(row["at"]) or expected["title"] != row["title"]):
            return []
        if expected:
            self.venues = venue_cities(event)
        link = (event.get("onlineMeeting") or {}).get("joinUrl")
        if not isinstance(link, str) or not link.startswith("https://"):
            return []
        # The join URL is only an OData filter. Never open it or persist it.
        query = "JoinWebUrl eq '" + link.replace("'", "''") + "'"
        matches = {identifier(m) for m in self.pages("onlineMeetings", **{"$filter": query})
                   if m.get("joinWebUrl") == link}
        if len(matches) != 1:
            return []
        meeting = matches.pop()
        path = "onlineMeetings/" + quote(meeting, safe="") + "/transcripts"
        # The same online meeting can span an entire recurring calendar series.
        start, end = instant(row["at"]), instant(row["end"])
        parts = set()
        for part in self.pages(path):
            if part.get("meetingId") != meeting:
                raise ValueError("Unrelated transcript")
            created = instant(part.get("createdDateTime"))
            if start <= created < end and part.get("endDateTime") and created <= instant(part["endDateTime"]) <= end:
                parts.add((created, path + "/" + quote(identifier(part), safe="")))
        return sorted(parts)

    def ready(self, key):
        try:
            return bool(self.parts(key))
        except (FileNotFoundError, PermissionError):
            return False

    def transcript(self, record):
        import webvtt

        notes = []
        for created, path in self.parts(record["id"], record):
            body = self.get(GRAPH + path + "/content", accept="text/vtt")
            captions = webvtt.from_string(body, strict=True)
            if not captions:
                raise ValueError("Empty transcript")
            for index, cue in enumerate(captions):
                text = cue.text.strip()
                if text:
                    seconds = int((created - instant(record["at"])).total_seconds()) + cue.start_in_seconds
                    minutes, seconds = divmod(seconds, 60)
                    notes.append({"id": revision([path, index, cue.start, cue.end, text]),
                                  "text": text, "offset": f"{minutes:02d}:{seconds:02d}"})
        return notes


class TeamsSource(models.Model):
    _inherit = "waveacross.source"

    teams_cache = fields.Text(copy=False, prefetch=False, groups="base.group_system")

    @api.model
    def _connect_teams(self, member, settings, cache):
        org = member.organization_id
        org._lock()
        member.invalidate_recordset()
        if (not cache or self._personal_meetings(member, "teams") or member.user_id.id != self.env.uid
                or config(self.env) != settings):
            raise UserError("连接已变化，请重新选择。")
        source = self.sudo().create({
            "provider": "teams", "organization_id": org.id, "membership_id": member.id,
            "operator_id": member.user_id.id, "name": "Microsoft Teams", "state": "active",
            "account": settings[0], "teams_cache": cache, "since": fields.Datetime.now(),
        })
        org._log(member.user_id, "连接个人 Microsoft Teams", member)
        return source

    def _teams_reader(self):
        self.ensure_one()
        settings = config(self.env)
        if (self.provider != "teams" or self.state != "active" or not self.teams_cache
                or not settings or self.account != settings[0] or self.operator_id != self.membership_id.user_id):
            raise PermissionError("Invalid Teams connection")
        now = fields.Datetime.now()
        if self.read_after and self.read_after > now:
            raise RateLimited((self.read_after - now).total_seconds())
        app, cache = application(settings, self.teams_cache)
        accounts = app.get_accounts()
        if len(accounts) != 1:
            raise PermissionError("Teams consent required")
        result = app.acquire_token_silent_with_error(SCOPES, account=accounts[0]) or {}
        if result.get("error") == "invalid_grant":
            raise ConsentExpired()
        if not result.get("access_token"):
            raise PermissionError("Teams consent required")
        if cache.has_state_changed:
            self.teams_cache = cache.serialize()
        return TeamsReader(result["access_token"])

    def _stop(self, reason):
        self.filtered(lambda row: row.provider == "teams").write({"teams_cache": False})
        super()._stop(reason)
