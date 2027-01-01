"""Exercise summary ownership, late delivery, rotating authorization and withdrawal."""

from datetime import timedelta
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlsplit

from lxml import html
from odoo import fields
from odoo.exceptions import AccessError
from odoo.tests import HttpCase, tagged

from .. import portal, zoom
from .test_verification import TrustedMembers

PUBLIC = "柏林复测发现低温启动失败。"
PRIVATE = "仅供个人预览。"
TOPIC = "硬件复测"
SUMMARY = {
    "meeting_uuid": "/ab//Cd==", "meeting_topic": TOPIC, "meeting_start_time": "2026-06-20T08:15:00Z",
    "meeting_end_time": "2026-06-20T09:20:00Z", "summary_created_time": "2026-06-22T17:30:00Z",
    "summary_content": PUBLIC + "\n\n" + PRIVATE,
}
PAGE = {"summaries": [SUMMARY], "next_page_token": ""}


def tokens():
    return dict(access="qa-access", refresh="qa-refresh", expires=fields.Datetime.now() + timedelta(hours=1))


class ZoomSetup(TrustedMembers):
    def setUp(self):
        super().setUp()
        params = self.env["ir.config_parameter"].sudo()
        params.set_str("web.base.url", "http://127.0.0.1:18979")
        params.set_str("waveacross.zoom_public_id", "qa-public")
        self.settings = zoom.config(self.env)
        self.member = self.members[self.first.id].sudo()
        self.sources = self.env["waveacross.source"].with_user(self.first)
        self.alerts = self.env["waveacross.recording.alert"].with_user(self.first)

    def connect(self):
        return self.sources._connect_zoom(self.member, self.settings, tokens())


class TestZoom(ZoomSetup, HttpCase):
    def test_public_and_confidential_clients_do_not_mix(self):
        pending = {"nonce": "test"}
        zoom.authorize(self.settings, pending)
        self.assertIn("verifier", pending)
        reply = Mock(status_code=200)
        payload = dict(access_token="one", refresh_token="two", scope=" ".join(zoom.SCOPES), expires_in=3600)
        reply.json.return_value = payload
        with patch.object(zoom.requests, "post", return_value=reply) as call:
            zoom.exchange(self.settings, grant_type="refresh_token", refresh_token="old")
            self.assertEqual(call.call_args.kwargs["data"]["client_id"], "qa-public")
            self.assertIsNone(call.call_args.kwargs["auth"])
            params = self.env["ir.config_parameter"].sudo()
            params.set_str("web.base.url", "https://example.org")
            self.assertFalse(zoom.config(self.env))
            params.set_str("waveacross.zoom_client_id", "qa-web")
            params.set_str("waveacross.zoom_client_secret", "qa-secret")
            settings = zoom.config(self.env)
            self.assertNotIn("code_challenge", zoom.authorize(settings, {"nonce": "test"}))
            zoom.exchange(settings, grant_type="authorization_code", code="test")
            self.assertEqual(call.call_args.kwargs["auth"], ("qa-web", "qa-secret"))
            payload["scope"] += " meeting:read:summary:admin"
            with self.assertRaises(PermissionError):
                zoom.exchange(settings)

    def test_instance_validation_paging_and_edits(self):
        reader = zoom.ZoomReader("qa")
        with patch.object(reader, "get", return_value=SUMMARY) as get:
            row = zoom.meeting(SUMMARY)
            self.assertEqual([n["text"] for n in reader.transcript(row)], [PUBLIC, PRIVATE])
            get.assert_called_once_with("meetings/%252Fab%252F%252FCd%253D%253D/meeting_summary")
            with self.assertRaises(ValueError):
                reader.transcript(dict(row, id="different"))
        with patch.object(reader, "get", return_value={"next_page_token": "loop", "summaries": []}):
            with self.assertRaises(ValueError):
                reader.conferences("loop")
        with self.assertRaises(ValueError):
            zoom.notes({"summary_overview": "legacy text"})
        changed = zoom.notes(dict(SUMMARY, summary_content="更正\n明天复查", edited_summary={"summary_overview": "旧版"}))
        self.assertEqual([n["text"] for n in changed], ["更正", "明天复查"])

    def test_delayed_summary_and_private_index(self):
        row = self.connect()
        now = fields.Datetime.to_datetime("2026-06-22 17:31:00")
        with patch.object(fields.Datetime, "now", return_value=now), patch.object(
                zoom.ZoomReader, "get", side_effect=[dict(PAGE, next_page_token="page2"), PAGE]) as get:
            row.write({"watch_since": now - timedelta(minutes=5), "watch_due": now})
            for _ in range(2):
                self.sources._poll_recordings()
            self.assertEqual(get.call_args.kwargs["time_filter_field"], "summary_created_time")
            self.assertEqual(get.call_args.kwargs["next_page_token"], "page2")
            self.assertEqual(get.call_args.kwargs["from"], "2026-06-22T17:26:00Z")
            self.assertFalse(row.sync_cursor)
            alert = self.alerts._unread(self.member)
            self.assertEqual(alert.title, TOPIC)
            self.assertEqual(alert._record()["at"], zoom.meeting(SUMMARY)["at"])
            self.assertEqual(alert.recorded_at, now - timedelta(minutes=1))
            self.assertFalse(self.alerts.with_user(self.second)._unread(self.members[self.second.id].sudo()))
            self.assertFalse(row.last_message)
            row._mark_opened(alert._record())
            self.assertFalse(self.alerts._unread(self.member))

    def test_refresh_rotation_and_disconnect(self):
        row = self.connect()
        grant = row.zoom_grant_id
        with self.assertRaises(AccessError):
            grant.with_user(self.first).read(["refresh"])
        grant.expires = fields.Datetime.now() - timedelta(minutes=1)
        self.env.flush_all()
        with patch.object(zoom, "exchange", return_value=dict(tokens(), refresh="rotated", access="next")) as refresh:
            self.assertEqual(row._zoom_reader().access, "next")
            grant.invalidate_recordset()
            self.assertEqual(grant.refresh, "rotated")
            self.assertEqual(row._zoom_reader().access, "next")
            refresh.assert_called_once()
        row._stop("QA")
        self.assertFalse(grant.exists())

    def test_refused_refresh_invalidates_the_inbox_and_quotes(self):
        source = self.connect()
        grant = source.zoom_grant_id
        now = fields.Datetime.now()
        source._watch(self.member, True)
        item = source._share_minutes(self.member, zoom.meeting(SUMMARY), PUBLIC)
        self.alerts.sudo().create({"source_id": source.id, "external_id": "second",
                                    "recorded_at": now, "title": "private"})
        self.assertTrue(self.alerts._unread(self.member))
        grant.expires = now - timedelta(seconds=1)
        self.env.flush_all()
        # Odoo's assertRaises rolls the test cursor back, including the nested grant write.
        with patch.object(zoom, "exchange", side_effect=PermissionError()):
            try:
                source._zoom_reader()
            except PermissionError:
                pass
            else:
                self.fail("Refused renewal still allowed a Zoom request")
        grant.invalidate_recordset()
        self.assertTrue(grant.revoked)
        self.assertFalse(grant.refresh or grant.access)
        self.assertFalse(self.alerts._unread(self.member))
        self.assertFalse(source._citation(item.id))
        source._stop("QA")
        self.assertNotEqual(self.connect().zoom_grant_id.id, grant.id)

    def test_recheck_never_publishes_a_revision_silently(self):
        row = self.connect()
        item = row._share_minutes(self.member, zoom.meeting(SUMMARY), PUBLIC)
        item.meet_entries = [zoom.notes(SUMMARY)[0]["id"]]
        for result, visible in ((PermissionError(), False), (SUMMARY, True),
                                (dict(SUMMARY, summary_content="changed"), False)):
            item.verified_at = fields.Datetime.now() - timedelta(minutes=20)
            with patch.object(zoom.ZoomReader, "get", side_effect=[result]):
                item._check_recordings()
            self.assertEqual(bool(row._citation(item.id)), visible)
        self.assertTrue(item.withdrawn)
        self.assertFalse(item.body)


@tagged("post_install", "-at_install")
class TestZoomPortal(ZoomSetup, HttpCase):
    def test_limit_keeps_the_connection_manageable_without_more_requests(self):
        source = self.connect()
        self.first.password = "qa-only"
        self.authenticate(self.first.login, "qa-only")
        org = self.org.sudo().external_key
        with patch.object(zoom.requests, "get", return_value=Mock(status_code=429, headers={"Retry-After": "90"})) as api:
            for _ in range(2):
                doc = html.fromstring(self.url_open(zoom.ROOT + "?org=" + org).content)
                self.assertIn("下次可尝试读取", doc.text_content())
                self.assertTrue(doc.xpath("//button[@value='disconnect']"))
                self.assertFalse(doc.xpath("//a[.='返回会议列表']"))
            directory = html.fromstring(self.url_open("/my/waveacross/sources?org=" + org).content)
            row, = directory.xpath("//a[div/strong='Zoom']")
            self.assertIn("下次可尝试读取", row.text_content())
            api.assert_called_once()
        self.assertEqual(source.state, "active")

    def test_shared_minutes_paging_excludes_paused_and_withdrawn_rows(self):
        source = self.connect()
        row = zoom.meeting(SUMMARY)
        for n in range(8):
            item = source._share_minutes(self.member, dict(row, id=str(n), title=f"QA-minute-{n}"), PUBLIC)
            if n == 6:
                item.recording_paused = True
            if n == 7:
                item._revise(False, item.revision)
        self.second.password = "qa-only"
        self.authenticate(self.second.login, "qa-only")
        self.patch(portal, "published", lambda *_: {"items": [], "more": False, "bound": False})
        base = "/my/waveacross/meetings"
        page = html.fromstring(self.url_open(base + "?org=" + self.org.sudo().external_key).content)
        section = '//*[@id="shared-minutes"]'
        self.assertEqual(page.xpath(section + '//strong/text()'), [f"QA-minute-{n}" for n in range(5, 0, -1)])
        next_page = page.xpath(section + '//a[contains(@href, "minutes_before=")]/@href')[0]
        older = html.fromstring(self.url_open(base + next_page).content)
        self.assertEqual(older.xpath(section + '//strong/text()'), ["QA-minute-0"])

    def test_private_preview_and_confirmed_share(self):
        self.first.password = "qa-only"
        self.authenticate(self.first.login, "qa-only")
        org = self.org.sudo().external_key
        url = zoom.ROOT + "?org=" + org
        messages = "/my/waveacross/map/" + org + "/messages"
        meetings = "/my/waveacross/meetings?org=" + org
        self.patch(portal, "published",
                   lambda *_: {"items": [], "more": False, "bound": False})
        response = self.url_open(url)
        self.assertIn("连接 Zoom", response.text)
        csrf = html.fromstring(response.content).xpath('//input[@name="csrf_token"]/@value')[0]

        def post(action, **data):
            return self.url_open(zoom.ROOT, data=dict(org=org, csrf_token=csrf, action=action, **data),
                                 allow_redirects=action != "connect")

        def choice(response):
            return html.fromstring(response.content).xpath('//input[@name="choice"]/@value')[0]

        location = urlsplit(post("connect").headers["Location"])
        self.assertEqual(location.hostname, "zoom.us")
        query = parse_qs(location.query)
        self.assertEqual(query["code_challenge_method"], ["S256"])
        self.assertNotIn("code_verifier", query)
        self.assertEqual(self.url_open(zoom.CALLBACK + "?state=wrong").status_code, 400)
        callback = zoom.CALLBACK + "?state=" + query["state"][0] + "&code=qa"
        self.patch(zoom.ZoomReader, "get", lambda _, path, **kw: PAGE if path.startswith("users/") else SUMMARY)
        with patch.object(zoom, "exchange", return_value=tokens()) as exchange:
            page = self.url_open(callback)
            self.assertTrue(exchange.call_args.kwargs["code_verifier"])
        self.assertEqual(self.url_open(callback).status_code, 400)
        self.assertIn(TOPIC, page.text)
        self.assertNotIn(PRIVATE, page.text)
        self.assertNotIn("qa-refresh", page.text)
        with patch.object(zoom.ZoomReader, "transcript", return_value=[]):
            empty = post("preview", choice=choice(page))
            self.assertFalse(empty.history)
            self.assertIn(TOPIC, empty.text)
            self.assertIn("暂无可读取的 AI 摘要", empty.text)
            self.assertNotIn('value="share"', empty.text)
        preview = post("preview", choice=choice(page))
        self.assertIn(PRIVATE, preview.text)
        self.assertNotIn(TOPIC, self.url_open(meetings).text)
        self.assertFalse(self.url_open(messages).json()["items"])
        with patch.object(zoom.ZoomReader, "get", side_effect=[dict(SUMMARY, summary_content="changed"), PAGE]):
            self.assertIn("摘要已变化", post("share", choice=choice(preview), quote="0").text)
        preview = post("preview", choice=choice(self.url_open(url)))
        detail = post("share", choice=choice(preview), quote="0")
        self.assertIn(PUBLIC, detail.text)
        listing = self.url_open(meetings)
        self.assertIn(TOPIC, listing.text)
        self.assertNotIn(PRIVATE, listing.text)
        self.assertNotIn("还没有连接会议资料", listing.text)
        self.assertNotIn(PRIVATE, detail.text)
        record_id = urlsplit(detail.url).path.split("/")[-1]
        self.assertIn(f"org={org}&amp;recording={record_id}", detail.text)
        self.assertEqual(self.url_open(messages).json()["items"][0]["platform"], "Zoom")
        binding = html.fromstring(page.content).xpath('//input[@name="binding_id"]/@value')[0]
        post("disconnect", binding_id=binding)
        self.assertFalse(self.url_open(messages).json()["items"])
        self.assertEqual(self.url_open(detail.url).status_code, 404)
        self.assertNotIn(TOPIC, self.url_open(meetings).text)
