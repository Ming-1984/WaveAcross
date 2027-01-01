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
            self.assertEqual(calls.call_args.kwargs["pageToken"], "older")
            self.assertFalse(second["items"][0]["end"])
        member = self.members[self.first.id].sudo()
        model = self.env["waveacross.source"].with_user(self.first)
        with self.assertRaises(UserError):
            model._connect_meet(member, None)
        self.assertFalse(model._personal_meetings(member, "meet"))

    def test_automatic_checks_wait_for_all_segments_without_fetching_speech(self):
        mine = self.members[self.first.id].sudo()
        model = self.env["waveacross.source"].with_user(self.first)
        alerts = self.env["waveacross.recording.alert"].with_user(self.first)
        source = model._connect_meet(mine, "qa-refresh")
        source._watch(mine, True)
        now = fields.Datetime.now()
        source.write({"watch_due": now, "watch_since": now - timedelta(hours=1)})
        record = {"name": CONFERENCE, "startTime": (now - timedelta(minutes=20)).isoformat() + "Z",
                  "endTime": (now - timedelta(minutes=5)).isoformat() + "Z"}
        rows = [record, record, dict(record, name="conferenceRecords/live", endTime=None),
                dict(record, name="conferenceRecords/old", startTime=(now - timedelta(days=2)).isoformat() + "Z")]
        with patch.object(meet.MeetReader, "get", side_effect=[
            {"nextPageToken": "next"}, {"conferenceRecords": rows},
            {"transcripts": [part("a")], "nextPageToken": "last"},
            {"transcripts": [dict(part("b"), state="ENDED")]},
        ]) as read:
            for _ in range(3):
                model._poll_recordings()
            self.assertEqual(read.call_args_list[0].kwargs["filter"], read.call_args_list[1].kwargs["filter"])
            self.assertEqual(read.call_args_list[1].kwargs["pageToken"], "next")
            self.assertEqual([c.args[0] for c in read.call_args_list], ["conferenceRecords"] * 2 + [FOLDER] * 2)
            self.assertNotIn("entries", str(read.call_args_list))
        self.assertFalse(alerts._unread(mine))
        pending = alerts.sudo().search([("source_id", "=", source.id)]).ensure_one()
        self.assertTrue(pending.meet_pending)
        self.assertEqual(source.meet_due, pending.meet_check_at)
        def ready(reader, path, **params):
            if path == "conferenceRecords":
                return {"conferenceRecords": rows}
            return fixture(reader, path, **params)

        with patch.object(fields.Datetime, "now", return_value=source.meet_due), patch.object(meet.MeetReader, "get", ready):
            for _ in range(3):
                model._poll_recordings()
        self.assertEqual(alerts._unread(mine), pending)
        self.assertFalse(alerts.with_user(self.second)._unread(self.members[self.second.id].sudo()))
        self.assertNotIn(source.id, model._listeners())
        source._mark_opened(pending._record())
        self.assertFalse(pending.meet_check_at or alerts._unread(mine))
        source.watch_due = now
        with patch.object(meet.MeetReader, "get", return_value={"conferenceRecords": rows}):
            model._poll_recordings()
        self.assertFalse(alerts._unread(mine))
        source._watch(mine, False)
        self.assertFalse(pending.exists() or source.meet_due or source.sync_cursor)

    def test_per_meeting_denial_does_not_block_other_transcripts(self):
        mine = self.members[self.first.id].sudo()
        model = self.env["waveacross.source"].with_user(self.first)
        source = model._connect_meet(mine, "qa-refresh")
        source._watch(mine, True)
        now = fields.Datetime.now()
        source.write({"watch_due": now, "watch_since": now - timedelta(hours=2)})
        other = "conferenceRecords/private"

        def restricted(reader, path, **params):
            if path == "conferenceRecords":
                return {"conferenceRecords": [{"name": key, "startTime": (now - timedelta(minutes=5)).isoformat() + "Z",
                                                "endTime": now.isoformat() + "Z"} for key in (other, CONFERENCE)]}
            if path == other + "/transcripts":
                raise PermissionError("private")
            return fixture(reader, path, **params)

        with patch.object(meet.MeetReader, "get", restricted):
            model._poll_recordings()
            model._poll_recordings()
        alerts = self.env["waveacross.recording.alert"].with_user(self.first)
        self.assertEqual(alerts._unread(mine).external_id, CONFERENCE)
        self.assertFalse(source.problem)

    def test_recent_discovery_precedes_the_unchecked_history(self):
        mine = self.members[self.first.id].sudo()
        model = self.env["waveacross.source"].with_user(self.first)
        source = model._connect_meet(mine, "qa-refresh")
        source._watch(mine, True)
        now = fields.Datetime.now()
        source.write({"watch_since": now - timedelta(days=20), "watch_due": now})
        alerts = self.env["waveacross.recording.alert"].with_user(self.first)
        scans = []
        probes = []

        def page(reader, path, **params):
            if path != "conferenceRecords":
                probes.append(path)
                return {"transcripts": [{"name": path + "/first", "state": "FILE_GENERATED"}]}
            scans.append(params["filter"])
            cutoff = (now - timedelta(days=20)).isoformat() + "Z"
            if cutoff not in params["filter"]:
                return {"conferenceRecords": [{"name": CONFERENCE, "startTime": (now + timedelta(minutes=3)).isoformat() + "Z",
                                               "endTime": (now + timedelta(minutes=6)).isoformat() + "Z"}]}
            offset = int(params.get("pageToken", "0"))
            self.assertEqual(params["pageSize"], 100)
            rows = [{"name": f"conferenceRecords/archived_{n}",
                     "startTime": (now - timedelta(days=2, minutes=n)).isoformat() + "Z",
                     "endTime": (now - timedelta(days=2, minutes=n-1)).isoformat() + "Z"}
                    for n in range(offset, offset + 100)]
            return {"conferenceRecords": rows, "nextPageToken": str(offset + 100) if offset < 900 else ""}

        with patch.object(meet.MeetReader, "get", page):
            for minute in range(4):
                with patch.object(fields.Datetime, "now", return_value=now + timedelta(minutes=minute)):
                    for _ in range(7):
                        model._poll_recordings()
            self.assertFalse(source.sync_cursor)
            self.assertEqual(len(alerts.sudo().search([("source_id", "=", source.id)])), 1000)
            self.assertLessEqual(len(probes), 20)
            self.assertEqual(scans.count(scans[0]), 10)
            self.assertLess(source.recent_due, source.watch_due)
            recent = source.recent_due
            for minute in (0, 1):
                with patch.object(fields.Datetime, "now", return_value=recent + timedelta(minutes=minute)):
                    for _ in range(3):
                        model._poll_recordings()
        self.assertEqual(scans.count(scans[0]), 10)
        self.assertIn(FOLDER, probes)
        self.assertNotIn("/entries", str(probes))
        self.assertEqual(alerts._unread(mine, limit=1).external_id, CONFERENCE)

    def test_rate_limit_and_independent_metadata_budget(self):
        mine = self.members[self.first.id].sudo()
        model = self.env["waveacross.source"].with_user(self.first)
        alerts = self.env["waveacross.recording.alert"].with_user(self.first)
        source = model._connect_meet(mine, "qa-refresh")
        source._watch(mine, True)
        now = fields.Datetime.now()
        source.write({"watch_due": now, "watch_since": now - timedelta(hours=2)})
        with patch.object(meet.MeetReader, "get", side_effect=OSError("429")) as get:
            model._poll_recordings()
            model._poll_recordings()
            self.assertEqual(get.call_count, 1)
            self.assertTrue(source.problem)
            first = source.watch_due
            self.assertGreaterEqual(first, now + timedelta(minutes=2))
            with patch.object(fields.Datetime, "now", return_value=first):
                model._poll_recordings()
            self.assertGreaterEqual(source.watch_due, first + timedelta(minutes=4))
        rows = [{"name": f"conferenceRecords/r{n}", "startTime": (now - timedelta(minutes=n)).isoformat() + "Z",
                 "endTime": now.isoformat() + "Z"} for n in range(1, 9)]
        with patch.object(fields.Datetime, "now", return_value=source.watch_due), patch.object(
            meet.MeetReader, "get", return_value={"conferenceRecords": rows}
        ), patch.object(meet.MeetReader, "ready", return_value=True) as ready:
            for _ in range(4):
                model._poll_recordings()
            self.assertEqual(ready.call_count, 5)
            self.assertEqual(len(alerts._unread(mine)), 5)
            self.assertFalse(source.problem or source.meet_failures)
        with patch.object(fields.Datetime, "now", return_value=source.meet_due), patch.object(
            meet.MeetReader, "ready", return_value=True
        ):
            model._poll_recordings()
            self.assertEqual(len(alerts._unread(mine)), 8)
        self.assertFalse(self.env["waveacross.source.message"].sudo().search_count([("source_id", "=", source.id)]))
        mine.with_user(self.first)._transition("leave")
        self.assertFalse(alerts.sudo().search([("source_id", "=", source.id)]))
        self.assertFalse(source.watch_since or source.meet_due or source.meet_refresh)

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
    def test_mixed_inbox_paging_stale_form_and_source_routing(self):
        self.first.password = "qa-only"
        self.authenticate(self.first.login, "qa-only")
        mine = self.members[self.first.id].sudo()
        org = self.org.sudo().external_key
        model = self.env["waveacross.source"].with_user(self.first)
        alerts = self.env["waveacross.recording.alert"].with_user(self.first)
        source = model._connect_meet(mine, "qa-refresh")
        source._watch(mine, True)
        # Opening the first alert exercises the inclusive subscription boundary.
        now = source.watch_since
        other = model.sudo().create({
            "organization_id": mine.organization_id.id, "membership_id": mine.id, "operator_id": self.first.id,
            "account": "1" * 48, "provider": "tencent", "name": "腾讯会议", "state": "active", "watch_since": now - timedelta(minutes=7),
        })
        row = alerts.sudo().create({"source_id": source.id, "external_id": CONFERENCE, "recorded_at": now,
                                    "title": "Google Meet · 60 分钟"})
        for i in range(6):
            alerts.sudo().create({"source_id": other.id, "external_id": str(i),
                                  "recorded_at": now - timedelta(minutes=i+1), "title": f"临时纪要 {i}"})
        self.assertEqual(alerts._counts(mine.organization_id)[mine.organization_id.id], 7)
        desk = "/my/waveacross/workspace?org=" + org
        with patch("odoo.addons.waveacross_workspace.portal.cards", return_value={"bound": True, "items": [], "next": None}):
            first = html.fromstring(self.url_open(desk).content)
            scope = '//*[@id="new-recordings"]'
            self.assertEqual(first.xpath(scope + '//form[.//button[@name="choice"]]/@action'),
                             [meet.ROOT] + ["/my/waveacross/sources/tencent"] * 4)
            self.assertNotIn("临时纪要 5", first.text_content())
            self.assertIn("临时纪要 5", self.url_open(desk + "&inbox=2").text)
            token = first.xpath(scope + '//input[@name="csrf_token"]/@value')[0]
            shown = first.xpath(scope + '//input[@name="shown"]/@value')[0]
            post = {"csrf_token": token, "org": org}
            wrong = self.url_open("/my/waveacross/sources/tencent", data=dict(post, action="alert", choice=str(row.id)))
            self.assertNotIn(PRIVATE, wrong.text)
            self.assertEqual(len(alerts._unread(mine)), 7)
            def recent(self, path, **params):
                page = fixture(self, path, **params)
                for entry in page.get("transcriptEntries", []):
                    entry["startTime"] = (now + timedelta(minutes=2)).isoformat() + "Z"
                return page

            with patch.object(meet.MeetReader, "get", recent):
                preview = self.url_open(meet.ROOT, data=dict(post, action="alert", choice=str(row.id)))
            self.assertIn(PRIVATE, preview.text)
            self.assertEqual(len(alerts._unread(mine)), 6)
            late = row.copy({"external_id": "conferenceRecords/later", "title": "稍后到达"})
            self.url_open("/my/waveacross/recordings/read", data=dict(post, shown=shown))
            self.assertEqual(len(alerts._unread(mine)), 3)
            self.assertIn(late, alerts._unread(mine))
            self.url_open(meet.ROOT, data=dict(post, action="unwatch", binding_id=str(source.id)))
            self.assertEqual(len(alerts._unread(mine)), 2)
            self.assertTrue(other.watch_since)
            self.assertFalse(late.exists())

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
        with patch.object(meet.MeetReader, "transcript", return_value=[]):
            empty = post("preview", choice=choice(page))
            self.assertFalse(empty.history)
            self.assertIn("暂无可读取的转写", empty.text)
            self.assertNotIn('value="share"', empty.text)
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
            meet_portal, "select_messages", side_effect=[
                {"points": [], "follow": None}, {"points": [ENTRY], "follow": None},
            ]
        ):
            empty = post("suggest", choice=choice(preview))
            self.assertIn("未找到明确的要点或待办", empty.text)
            self.assertNotIn("已勾选建议", empty.text)
            self.assertFalse(html.fromstring(empty.content).xpath('//input[@name="quote" and @checked]'))
            suggestion = post("suggest", choice=choice(empty))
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
