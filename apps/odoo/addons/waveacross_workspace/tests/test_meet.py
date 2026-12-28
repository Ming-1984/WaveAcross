"""Meet fixtures exercise the same Odoo identity, share and withdrawal paths as Tencent."""

from datetime import timedelta
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlsplit

from lxml import html
from odoo import fields
from odoo.exceptions import AccessError, UserError
from odoo.tests import HttpCase, tagged

from .. import meet, meet_portal
from .test_verification import TrustedMembers


CONFERENCE = "conferenceRecords/room_1"
FOLDER = CONFERENCE + "/transcripts"
START = "2026-06-30T10:00:00Z"
ENTRY = FOLDER + "/a/entries/first"
ROW = {"id": CONFERENCE, "title": "Google Meet", "at": START}
PRIVATE = "只在私人预览中出现"
PUBLIC = "柏林讨论了低温条件。"


def part(key):
    return {"name": FOLDER + "/" + key, "state": "FILE_GENERATED"}


def entry(key, text, minute):
    return {"name": key, "text": text, "startTime": f"2026-06-30T10:{minute:02d}:00Z"}


def fixture(self, path, **params):
    if path == "conferenceRecords":
        return {"conferenceRecords": [{"name": CONFERENCE, "startTime": START, "endTime": "2026-06-30T11:00:00Z"}]}
    if path == ENTRY:
        return entry(ENTRY, PUBLIC, 2)
    if path == FOLDER:
        if "pageToken" in params:
            return {"transcripts": [part("a")]}
        return {"transcripts": [part("b")], "nextPageToken": "more"}
    if path == FOLDER + "/b/entries":
        return {"transcriptEntries": [entry(FOLDER + "/b/entries/end", PRIVATE, 10)]}
    if path == FOLDER + "/a/entries":
        if "pageToken" not in params:
            return {"nextPageToken": "empty-first"}
        return {"transcriptEntries": [entry(ENTRY, PUBLIC, 2)]}
    raise AssertionError(path)


class MeetSetup(TrustedMembers):
    def setUp(self):
        super().setUp()
        settings = self.env["ir.config_parameter"].sudo()
        settings.set_str("google_waveacross_meet_client_id", "qa-client")
        settings.set_str("google_waveacross_meet_client_secret", "qa-secret")
        self.patch(type(self.env["google.service"]), "_refresh_google_token", lambda *a: ("qa-access", 3600))
        self.patch(meet.MeetReader, "get", fixture)


class TestMeet(MeetSetup):
    def test_pages_and_parent_validation(self):
        reader = meet.MeetReader("qa-access")
        rows = reader.transcript(ROW)
        self.assertEqual([n["offset"] for n in rows], ["02:00", "10:00"])
        self.assertEqual(meet.excerpt(rows[:1]), "02:00  " + PUBLIC)
        with patch.object(reader, "get", return_value={"nextPageToken": "loop"}):
            with self.assertRaises(ValueError):
                reader.transcript(ROW)
        with patch.object(reader, "get", return_value={"transcripts": [part("../other")]}):
            with self.assertRaises(ValueError):
                reader.transcript(ROW)
        with patch.object(reader, "get", return_value={"transcripts": [dict(part("b"), state="ENDED")]}):
            with self.assertRaises(UserError):
                reader.transcript(ROW)
        with patch.object(reader, "get", return_value={}):
            self.assertEqual(reader.transcript(ROW), [])

    def test_conference_pagination_and_consent_refusal(self):
        reader = meet.MeetReader("qa-access")
        with patch.object(reader, "get", side_effect=[
            {"nextPageToken": "older"},
            {"conferenceRecords": [{"name": CONFERENCE, "startTime": START}]},
        ]) as calls:
            first = reader.conferences()
            self.assertFalse(first["items"])
            second = reader.conferences(first["next"])
            calls.assert_called_with("conferenceRecords", pageSize=15, pageToken="older")
            self.assertFalse(second["items"][0]["end"])
        member = self.members[self.first.id].sudo()
        model = self.env["waveacross.source"].with_user(self.first)
        with self.assertRaises(UserError):
            model._connect_meet(member, None)
        self.assertFalse(model._personal_meetings(member, "meet"))

    def test_connection_scope_recheck_and_revocation(self):
        mine = self.members[self.first.id].sudo()
        peer = self.members[self.second.id].sudo()
        model = self.env["waveacross.source"].with_user(self.first)
        with self.assertRaises(AccessError), self.env.cr.savepoint():
            model._connect_meet(peer, "qa-refresh")
        source = model._connect_meet(mine, "qa-refresh")
        self.assertFalse(model._personal_meetings(mine))
        self.assertFalse(model.with_user(self.second)._personal_meetings(peer, "meet"))
        item = source._share_minutes(mine, ROW, "02:00  " + PUBLIC)
        item.meet_entries = [ENTRY]
        reminders = self.env["waveacross.followup"].with_user(self.second)
        reminders._set(peer, False, "hour", recording=item)

        def recheck():
            item.verified_at = fields.Datetime.now() - timedelta(hours=1)
            item._check_recordings()

        with patch.object(meet.MeetReader, "get", side_effect=OSError()):
            recheck()
        self.assertFalse(source._citation(item.id) or reminders._mine(peer))
        recheck()
        self.assertTrue(source._citation(item.id) and reminders._mine(peer))
        with patch.object(meet.MeetReader, "get", side_effect=FileNotFoundError()) as calls:
            recheck()
            calls.assert_called_once_with(ENTRY)
        self.assertTrue(item.withdrawn)
        self.assertFalse(item.body or reminders._mine(peer))
        mine.with_user(self.first)._transition("leave")
        self.assertFalse(source.meet_refresh)
        self.assertEqual(source.state, "stopped")


@tagged("post_install", "-at_install")
class TestMeetPortal(MeetSetup, HttpCase):
    def test_login_list_preview_and_share(self):
        self.first.password = "qa-only"
        self.authenticate(self.first.login, "qa-only")
        org = self.org.sudo().external_key
        url = meet.ROOT + "?org=" + org
        response = self.url_open(url)
        self.assertIn("连接 Google Meet", response.text)
        token = html.fromstring(response.content).xpath('//input[@name="csrf_token"]/@value')[0]

        def post(action, **kw):
            return self.url_open(meet.ROOT, data={"org": org, "csrf_token": token, "action": action, **kw},
                                 allow_redirects=action != "connect")

        def choice(page):
            return html.fromstring(page.content).xpath('//input[@name="choice"]/@value')[0]

        denied = parse_qs(urlsplit(post("connect").headers["Location"]).query)["state"][0]
        cancelled = self.url_open(meet.CALLBACK + "?error=access_denied&state=" + denied)
        self.assertIn("未授权 Google Meet", cancelled.text)
        self.assertIn("连接 Google Meet", cancelled.text)
        location = urlsplit(post("connect").headers["Location"])
        self.assertEqual(location.hostname, "accounts.google.com")
        params = parse_qs(location.query)
        self.assertEqual(params["scope"], [meet.SCOPE])
        self.assertEqual(params["access_type"], ["offline"])
        self.assertTrue(params["redirect_uri"][0].endswith(meet.CALLBACK))
        self.assertEqual(self.url_open(meet.CALLBACK + "?state=wrong").status_code, 400)
        callback = meet.CALLBACK + "?state=" + params["state"][0] + "&code=qa-code"
        exchange = Mock(return_value=("qa-access", "qa-refresh", 3600))
        self.patch(type(self.env["google.service"]), "_get_google_tokens", exchange)
        page = self.url_open(callback)
        self.assertEqual(self.url_open(callback).status_code, 400)
        exchange.assert_called_once()
        self.assertIn("查看转写", page.text)
        preview = post("preview", choice=choice(page))
        self.assertIn(PRIVATE, preview.text)
        self.assertNotIn("qa-refresh", preview.text)
        self.assertNotIn(CONFERENCE, preview.text)
        self.assertIn("请选择 1 至 3 段", post("share", choice=choice(preview), quote="999").text)
        messages = "/my/waveacross/map/" + org + "/messages"
        self.assertFalse(self.url_open(messages).json()["items"])
        with patch.object(meet.MeetReader, "transcript", return_value=[{"id": ENTRY, "text": "changed"}]):
            self.assertIn("转写已变化", post("share", choice=choice(preview), quote="0").text)
        preview = post("preview", choice=choice(self.url_open(url)))
        with patch.object(type(self.env["waveacross.call"]), "_recap_model", return_value="local"), patch.object(
            meet_portal, "select_messages", return_value={"points": [ENTRY], "follow": None}
        ):
            suggestion = post("suggest", choice=choice(preview))
            self.assertIn("已勾选建议", suggestion.text)
            tags = html.fromstring(suggestion.content).xpath('//input[@name="quote"]')
            self.assertEqual([t.get("value") for t in tags if "checked" in t.attrib], ["0"], [dict(t.attrib) for t in tags])
        detail = post("share", choice=choice(suggestion), quote="0")
        self.assertIn("02:00  " + PUBLIC, detail.text)
        self.assertNotIn(PRIVATE, detail.text)
        data = self.url_open(messages).json()["items"]
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]["platform"], "Google Meet")
        self.assertNotIn(PRIVATE, str(data))
        binding = html.fromstring(page.content).xpath('//input[@name="binding_id"]/@value')[0]
        post("disconnect", binding_id=binding)
        self.assertFalse(self.url_open(messages).json()["items"])
        self.assertEqual(self.url_open(detail.url).status_code, 404)
