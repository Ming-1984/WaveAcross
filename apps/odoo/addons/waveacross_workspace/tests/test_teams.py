"""Delegated Teams read path with isolated Microsoft responses."""

import base64
import json
from datetime import timedelta
from unittest import skipUnless
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlsplit

import requests
from lxml import html
from odoo import fields
from odoo.exceptions import AccessError
from odoo.tests import HttpCase, tagged

from .. import portal, teams
from ..meet import excerpt
from .test_verification import TrustedMembers

JOIN = "https://teams.microsoft.com/l/meetup-join/qa%40thread?context=qa"
MEETING = {"id": "qa-meeting", "joinWebUrl": JOIN}
NOW = fields.Datetime.now()
START = NOW - timedelta(hours=1)
STOP = START + timedelta(minutes=45)
EVENT = dict(id="qa-event=", subject="复测", isOnlineMeeting=True, isCancelled=False,
             locations=[{"address": {"city": "深圳市", "street": "private street"}},
                        {"address": {"city": "Berlin"}}, {"displayName": "Paris office"}],
             sensitivity="normal", onlineMeetingProvider="teamsForBusiness", onlineMeeting={"joinUrl": JOIN},
             start=dict(dateTime=START.isoformat(), timeZone="UTC"), end=dict(dateTime=STOP.isoformat(), timeZone="UTC"))
PART = dict(id="qa-part", meetingId="qa-meeting", createdDateTime=START.isoformat() + "Z",
            endDateTime=STOP.isoformat() + "Z")
VTT = """WEBVTT

00:00:01.700 --> 00:00:03.600
<v Speaker>低温复测</v>

00:00:30.000 --> 00:00:32.000
<v Speaker>个人说明</v>
"""


def graph(url, params=None, **options):
    if url.endswith("/calendarView"):
        return {"value": [EVENT, dict(EVENT, sensitivity="private"), dict(EVENT, isCancelled=True)]}
    if url.endswith("/events/qa-event%3D"):
        return EVENT
    if url.endswith("/onlineMeetings"):
        assert params == {"$filter": "JoinWebUrl eq '" + JOIN + "'"}
        return {"value": [MEETING]}
    if url.endswith("/qa-meeting/transcripts"):
        return {"value": [
            dict(PART, id="other", createdDateTime=(START - timedelta(days=7)).isoformat() + "Z"),
            dict(PART, id="boundary", endDateTime=(STOP + timedelta(seconds=1)).isoformat() + "Z"), PART,
        ]}
    if url.endswith("/qa-part/content"):
        return VTT
    raise AssertionError(url)


@skipUnless(teams.installed(), "Run launch.py --teams to enable MSAL and WebVTT")
class TestTeams(TrustedMembers, HttpCase):
    def setUp(self):
        super().setUp()
        params = self.env["ir.config_parameter"].sudo()
        params.set_str("web.base.url", "http://127.0.0.1:18979")
        params.set_str("waveacross.teams_client_id", "test-client")
        params.set_str("waveacross.teams_client_secret", "test-secret")
        self.settings = teams.config(self.env)
        self.member = self.members[self.first.id].sudo()
        self.sources = self.env["waveacross.source"].with_user(self.first)
        self.alerts = self.env["waveacross.recording.alert"].with_user(self.first)

    def test_official_client_and_refresh_cache(self):
        host = "https://login.microsoftonline.com/organizations/"
        calls = []

        def respond(session, method, url, **kw):
            calls.append(url)
            if url == host + "v2.0/.well-known/openid-configuration":
                data = dict(authorization_endpoint=host + "oauth2/v2.0/authorize",
                            token_endpoint=host + "oauth2/v2.0/token",
                            issuer="https://login.microsoftonline.com/{tenantid}/v2.0")
            elif url == host + "oauth2/v2.0/token":
                self.assertGreaterEqual(len(kw["data"]["code_verifier"]), 43)
                data = dict(access_token="test", refresh_token="test-refresh", token_type="Bearer",
                            scope=" ".join(teams.SCOPES), expires_in=3600,
                            client_info=base64.urlsafe_b64encode(b'{"uid":"qa-id","utid":"qa-tenant"}').decode())
            else:
                self.assertTrue(url.startswith(teams.GRAPH))
                self.assertFalse(kw["allow_redirects"])
                data = graph(url, kw["params"])
            response = requests.Response()
            response.status_code = 200
            response.headers["Content-Type"] = "application/json"
            response._content = json.dumps(data).encode()
            return response

        with patch.object(requests.sessions.Session, "request", respond):
            pending = {"nonce": "test"}
            url = urlsplit(teams.authorize(self.settings, pending))
            query = parse_qs(url.query)
            self.assertEqual(url.hostname, "login.microsoftonline.com")
            self.assertEqual(query["code_challenge_method"], ["S256"])
            self.assertNotIn("Write", query["scope"][0])
            self.assertNotIn("test-secret", url.query)
            flow = json.loads(json.dumps(pending["flow"]))
            with self.assertRaises(ValueError):
                teams.exchange(self.settings, flow, "not-test", "qa")
            cache = teams.exchange(self.settings, flow, "test", "qa")
            source = self.sources._connect_teams(self.member, self.settings, cache)
            self.assertEqual(source._teams_reader().access, "test")
            self.assertEqual(calls.count(host + "oauth2/v2.0/token"), 1)
        with self.assertRaises(AccessError):
            source.with_user(self.first).read(["teams_cache"])
        source._stop("test")
        self.assertFalse(source.teams_cache)

    def test_continuations_and_attribution_policy(self):
        reader = teams.TeamsReader("test")
        with patch.object(teams.requests, "get") as get:
            with self.assertRaises(ValueError):
                reader.conferences("https://example.org/calendarView?next")
            get.assert_not_called()
            token = teams.GRAPH + "calendarView?next"
            get.return_value = Mock(status_code=200)
            get.return_value.json.return_value = {"value": [], "@odata.nextLink": token}
            with self.assertRaises(ValueError):
                reader.conferences(token)
            self.assertIsNone(get.call_args.kwargs["params"])
            forbidden = Mock(status_code=403)
            forbidden.json.return_value = {"error": {"innerError": {"code": "SpeakerAttributionNotAllowed"}}}
            get.side_effect = [forbidden, Mock(status_code=200, content=b"WEBVTT"), Mock(status_code=403, json=lambda: {})]
            self.assertEqual(reader.get(teams.GRAPH + "qa/content", accept="text/vtt"), "WEBVTT")
            self.assertEqual(get.call_args.kwargs["headers"]["Accept"], "application/vnd.microsoft.graph.transcript+text")
            with self.assertRaises(PermissionError):
                reader.get(teams.GRAPH + "qa/content", accept="text/vtt")

    def test_reminders_are_private_until_selection_and_edits_withdraw(self):
        source = self.sources._connect_teams(self.member, self.settings, "test-cache")
        reader = teams.TeamsReader("test")
        with patch.object(type(source), "_teams_reader", return_value=reader), patch.object(
                reader, "get", side_effect=graph) as get:
            source.write({"watch_since": START - timedelta(seconds=1), "watch_due": NOW})
            source._scan_recordings(NOW)
            self.assertFalse(self.alerts._unread(self.member))
            source._check_meet_transcripts(NOW)
            self.assertFalse(any(c.args[0].endswith("/content") for c in get.call_args_list))
            self.assertFalse(self.alerts.with_user(self.second)._unread(self.members[self.second.id].sudo()))
            alert = self.alerts._unread(self.member)
            self.assertEqual(alert.title, "复测")
            self.assertFalse(source.last_message)
            row = alert._record()
            self.assertFalse(reader.transcript(dict(row, title="changed")))
            notes = reader.transcript(row)
            self.assertEqual([n["text"] for n in notes], ["低温复测", "个人说明"])
            item = source._share_minutes(self.member, row, excerpt(notes[:1]))
            item.meet_entries = [notes[0]["id"]]
            self.assertEqual(source._read_recording(item), "00:01  低温复测")
            self.assertNotIn("个人说明", item.body)
            item.verified_at = START
            get.side_effect = PermissionError()
            item._check_recordings()
            self.assertTrue(item.recording_paused)
            item.verified_at = START
            get.side_effect = lambda *a, **k: VTT.replace("低温", "高温") if a[0].endswith("/content") else graph(*a, **k)
            item._check_recordings()
            self.assertTrue(item.withdrawn)

    def test_throttling_defers_all_reads(self):
        source = self.sources._connect_teams(self.member, self.settings, "test-cache")
        source.write({"watch_since": START, "watch_due": NOW})
        with patch.object(type(source), "_teams_reader", return_value=teams.TeamsReader("test")), patch.object(
                teams.requests, "get", return_value=Mock(status_code=429, headers={"Retry-After": "900"})):
            self.sources._poll_recordings()
        self.assertGreaterEqual(source.watch_due, NOW + timedelta(minutes=15))
        with self.assertRaises(teams.RateLimited):
            source._teams_reader()

    def test_invalid_grant_retires_source_on_poll(self):
        source = self.sources._connect_teams(self.member, self.settings, "test-cache")
        source.write({"watch_since": START, "watch_due": NOW})
        app = Mock()
        app.get_accounts.return_value = [{}]
        app.acquire_token_silent_with_error.return_value = {"error": "invalid_grant"}
        with patch.object(teams, "application", return_value=(app, None)):
            self.sources._poll_recordings()
        self.assertEqual(source.state, "stopped")
        self.assertFalse(source.teams_cache)


@tagged("post_install", "-at_install")
@skipUnless(teams.installed(), "Run launch.py --teams to enable MSAL and WebVTT")
class TestTeamsPortal(TrustedMembers, HttpCase):
    def test_consent_preview_and_organization_share(self):
        self.first.password = "qa-only"
        self.authenticate(self.first.login, "qa-only")
        org = self.org.sudo().external_key
        settings = ("test-client", "test-secret", self.base_url() + teams.CALLBACK)
        self.patch(teams, "config", lambda _: settings)
        self.patch(portal, "published", lambda *_: {"items": [], "more": False, "bound": False})
        self.patch(teams.TeamsReader, "get", staticmethod(graph))
        reader = teams.TeamsReader("test")
        self.patch(type(self.env["waveacross.source"]), "_teams_reader", lambda _: reader)
        app = Mock()
        app.initiate_auth_code_flow.side_effect = lambda *a, **kw: {
            "auth_uri": "https://login.microsoftonline.com/organizations?state=" + kw["state"], "state": kw["state"],
        }
        self.patch(teams, "application", lambda _: (app, None))
        page = self.url_open(teams.ROOT + "?org=" + org)
        self.assertIn("连接 Microsoft Teams", page.text)
        csrf = html.fromstring(page.content).xpath('//input[@name="csrf_token"]/@value')[0]

        def post(action, **kwargs):
            return self.url_open(teams.ROOT, data=dict(org=org, csrf_token=csrf, action=action, **kwargs),
                                 allow_redirects=action != "connect")

        def choice(response):
            return html.fromstring(response.content).xpath('//input[@name="choice"]/@value')[0]

        location = urlsplit(post("connect").headers["Location"])
        callback = teams.CALLBACK + "?state=" + parse_qs(location.query)["state"][0] + "&code=qa"
        self.assertEqual(self.url_open(teams.CALLBACK + "?state=wrong").status_code, 400)
        with patch.object(teams, "exchange", return_value="test-cache"):
            listing = self.url_open(callback)
        self.assertEqual(self.url_open(callback).status_code, 400)
        self.assertNotIn(JOIN, listing.text)
        with patch.object(teams.TeamsReader, "transcript", return_value=[]):
            empty = post("preview", choice=choice(listing))
            self.assertFalse(empty.history)
            self.assertIn("请向组织者确认", empty.text)
            self.assertNotIn('value="share"', empty.text)
        preview = post("preview", choice=choice(listing))
        self.assertIn("个人说明", preview.text)
        self.assertIn("Berlin、深圳市", preview.text)
        self.assertNotIn("private street", preview.text)
        messages = "/my/waveacross/map/" + org + "/messages"
        self.assertFalse(self.url_open(messages).json()["items"])
        detail = post("share", choice=choice(preview), quote="0")
        self.assertIn("低温复测", detail.text)
        self.assertNotIn("个人说明", detail.text)
        self.assertEqual(self.url_open(messages).json()["items"][0]["platform"], "Microsoft Teams")
        self.assertNotIn("venues", self.url_open(messages).json()["items"][0])
        preview = post("preview", choice=choice(self.url_open(teams.ROOT + "?org=" + org)))
        post("share", choice=choice(preview), quote="0", with_venues="yes")
        self.assertEqual(self.url_open(messages).json()["items"][0]["venues"], ["Berlin", "深圳市"])
        binding = html.fromstring(listing.content).xpath('//input[@name="binding_id"]/@value')[0]
        post("disconnect", binding_id=binding)
        self.assertFalse(self.url_open(messages).json()["items"])
        self.assertEqual(self.url_open(detail.url).status_code, 404)
