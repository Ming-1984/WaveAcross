"""Real Odoo memberships and portal. Replace only the external meeting provider."""

from datetime import timedelta
from unittest.mock import MagicMock, Mock, patch

from lxml import html
from odoo import fields
from odoo.exceptions import AccessError, UserError
from odoo.tests import HttpCase, tagged

from .. import tencent
from .test_verification import TrustedMembers

KEY = "1" * 48
ROW = {"id": "file_a", "title": "研究组周会", "at": "2026-06-20T10:00:00+08:00", "pending": False}


class TestRecordings(TrustedMembers):
    def setUp(self):
        super().setUp()
        self.mine = self.members[self.first.id].sudo()
        self.peer = self.members[self.second.id].sudo()
        self.model = self.env["waveacross.source"].with_user(self.first)
        self.patch(tencent, "profile", lambda key: MagicMock())
        self.model._connect_meetings(self.mine, KEY)
        self.source = self.model._personal_meetings(self.mine)
        self.item = self.source._share_minutes(self.mine, ROW, "摘要")
        self.reminders = self.env["waveacross.followup"].with_user(self.second)

    def test_snapshot_scope_reminder_and_revocation(self):
        self.assertEqual(self.item.sent_at.isoformat(), "2026-06-20T02:00:00")
        self.assertEqual(self.source._share_minutes(self.mine, ROW, "摘要"), self.item)
        self.assertFalse(self.model.with_user(self.second)._personal_meetings(self.peer))
        with self.assertRaises(AccessError):
            self.model.with_user(self.second)._personal_meetings(self.mine)
        with self.assertRaises(UserError):
            self.source.with_user(self.second)._share_minutes(self.peer, ROW, "foreign")
        self.reminders._set(self.peer, False, "day", recording=self.item)
        self.assertEqual(self.reminders._mine(self.peer, recordings=True).recording_id, self.item)
        self.assertFalse(self.reminders.with_user(self.first)._mine(self.mine))
        self.reminders._set(self.peer, False, "clear", recording=self.item)
        self.assertFalse(self.reminders._mine(self.peer))
        self.reminders._set(self.peer, False, "hour", recording=self.item)
        self.mine.with_user(self.owner)._transition("revoke", reason="no longer active")
        self.assertEqual(self.source.state, "stopped")
        self.assertFalse(self.source._citation(self.item.id))
        self.assertFalse(self.reminders._mine(self.peer))
        self.assertFalse(self.env["waveacross.followup"].search_count([("recording_id", "=", self.item.id)]))

    def test_recording_watch_is_private_and_idempotent(self):
        alerts = self.env["waveacross.recording.alert"].with_user(self.first)
        now = fields.Datetime.now()
        self.assertNotIn(self.source.id, self.model._listeners())
        self.source._watch(self.mine, True)
        self.assertEqual(self.model._listeners()[self.source.id], KEY)
        self.source.watch_since = now - timedelta(minutes=10)

        def recording(key, age=5, **kw):
            return dict(ROW, id=key, at=(now - timedelta(minutes=age)).isoformat() + "Z", **kw)

        rows = [
            recording("old", 11),
            recording("pending", pending=True),
            recording("recent"),
            recording("recent"),
            recording("future", -1),
        ]
        with patch.object(
            tencent.cli,
            "recordings",
            side_effect=[
                {"items": rows, "next": "second"},
                {"items": [recording("other")], "next": ""},
                OSError(),
                {"items": [recording("recent"), recording("other")], "next": ""},
                {"items": [recording("recent")], "next": ""},
            ],
        ) as calls:
            self.source.watch_due = now
            self.model._poll_recordings()
            self.assertEqual(self.source.sync_cursor["page"], "second")
            self.model._poll_recordings()
            self.assertEqual(calls.call_args_list[0].kwargs, calls.call_args_list[1].kwargs)
            self.assertEqual(calls.call_args.args[1], "second")
            self.assertFalse(self.source.sync_cursor)
            self.assertEqual(len(alerts._unread(self.mine)), 2)
            self.assertFalse(alerts.with_user(self.second)._unread(self.peer))
            with self.assertRaises(AccessError):
                alerts.with_user(self.second)._unread(self.mine)
            self.source._mark_opened(recording("recent"))
            self.assertEqual(alerts._unread(self.mine).external_id, "other")
            self.assertFalse(
                alerts.sudo().search([("source_id", "=", self.source.id), ("external_id", "=", "recent")]).title
            )
            self.model._wake_recordings(self.source.id, "wrong")
            self.assertGreater(self.source.watch_due, now)
            self.model._wake_recordings(self.source.id, KEY)
            self.model._poll_recordings()
            self.assertTrue(self.source.problem)
            self.assertFalse(alerts._unread(self.mine))
            self.source.watch_due = now
            self.model._poll_recordings()
            self.assertFalse(self.source.problem)
            self.assertEqual(alerts._unread(self.mine).external_id, "other")
            self.source._scan_recordings(now + timedelta(seconds=2))
            self.assertFalse(alerts._unread(self.mine))
        self.source._watch(self.mine, False)
        self.assertFalse(alerts.sudo().search_count([("source_id", "=", self.source.id)]))
        self.assertNotIn(self.source.id, self.model._listeners())
        self.assertEqual(self.item.body, "摘要")

    def test_recording_watch_cleared_on_revocation(self):
        self.source._watch(self.mine, True)
        self.source.watch_since = fields.Datetime.now() - timedelta(minutes=10)
        now = fields.Datetime.now()
        row = dict(ROW, id="q1", at=now.isoformat() + "Z")
        with patch.object(tencent.cli, "recordings", return_value={"items": [row], "next": ""}):
            self.source._scan_recordings(now)
        alerts = self.env["waveacross.recording.alert"].sudo()
        self.assertEqual(alerts.search_count([("source_id", "=", self.source.id)]), 1)
        self.mine.with_user(self.owner)._transition("revoke", reason="left")
        self.model._wake_recordings(self.source.id, KEY)
        self.assertFalse(self.source.watch_due or self.source.watch_since)
        self.assertFalse(alerts.search_count([("source_id", "=", self.source.id)]))

    def test_recording_search_limits_automatic_results(self):
        window = ("2026-06-01T00:00:00+00:00", "2026-06-21T00:00:00+00:00")
        record = {"record_start_time": ROW["at"], "record_file_id": "a"}
        with patch.object(
            tencent.cli,
            "run",
            return_value={
                "records": [
                    record,
                    dict(record, record_file_id="b", has_smart_minutes=False),
                    dict(record, record_file_id="c", has_smart_minutes=True),
                ]
            },
        ) as runner:
            result = tencent.cli.recordings(None, "next", window=window)
            self.assertEqual([r["id"] for r in result["items"]], ["c"])
            self.assertEqual(
                runner.call_args.args[2][-6:],
                ["--start", window[0], "--end", window[1], "--page-token", "next"],
            )
            self.assertEqual(len(tencent.cli.recordings(None)["items"]), 3)

    def test_recheck_suspends_and_does_not_publish_new_text(self):
        self.reminders._set(self.peer, False, "week", recording=self.item)
        quote = self.source._citation(self.item.id)
        self.env["waveacross.verification"].with_user(self.first)._decide(
            self.mine,
            "trial",
            2,
            "cite",
            {
                "source": self.source.id,
                "message": self.item.id,
                "revision": quote["revision"],
                "kind": "support",
            },
        )
        report = self.env["waveacross.verification"].search([("source_message_id", "=", self.item.id)])
        self.assertTrue(report._live_quote())

        def check(result):
            self.item.verified_at = fields.Datetime.now() - timedelta(hours=1)
            with patch.object(tencent.cli, "minutes", side_effect=[result]):
                self.item._check_recordings()

        original = self.source._map_revision()
        check(ValueError("not available"))
        self.assertNotEqual(self.source._map_revision(), original)
        self.assertFalse(report._live_quote() or self.reminders._mine(self.peer))
        self.assertEqual(self.item.body, "摘要")
        check({"minute": "摘要"})
        self.assertTrue(report._live_quote() and self.reminders._mine(self.peer))
        check({"minute": "未授权的新版本"})
        self.assertFalse(self.item.body or self.reminders._mine(self.peer))
        self.assertEqual(report.state, "withdrawn")
        self.assertEqual(self.source._share_minutes(self.mine, ROW, "新版本"), self.item)
        self.assertNotEqual(quote["revision"], self.source._citation(self.item.id)["revision"])

    def test_personal_supplements(self):
        task = {"content": "补做低温测试", "executorList": [{"nick": "甲", "openId": "hidden"}]}
        with patch.object(
            tencent.cli,
            "content",
            side_effect=[
                {"meeting_minute": {"minute": "摘要", "todos": [task]}},
                OSError(),
            ],
        ) as calls:
            preview = tencent.cli.preview(None, ROW["id"])
        self.assertEqual([i.args[2] for i in calls.call_args_list], ["minutes", "timeline"])
        self.assertEqual(preview["tasks"], [{"text": task["content"], "names": "甲"}])
        self.assertFalse(preview["chapters"])
        with patch.object(
            tencent.cli,
            "content",
            side_effect=[
                {"meeting_minute": {"minute": "摘要"}},
                {"todos": [task]},
                {"timeline": [{"title": "验证", "start_time": "00:05:00"}]},
            ],
        ):
            preview = tencent.cli.preview(None, ROW["id"])
        self.assertEqual(preview["chapters"][0]["title"], "验证")
        self.assertNotIn("hidden", str(preview))


@tagged("post_install", "-at_install")
class TestRecordingPortal(TrustedMembers, HttpCase):
    def test_preview_confirm_and_disconnect(self):
        self.first.password = "qa-only"
        self.authenticate(self.first.login, "qa-only")
        org = self.org.sudo().external_key
        path = "/my/waveacross/sources/tencent"
        self.patch(tencent, "TOOL", Mock())
        self.patch(tencent, "begin_login", lambda: (KEY, "https://meeting.tencent.com/authorize"))
        self.patch(
            tencent, "profile", lambda key: MagicMock(__truediv__=Mock(return_value=Mock(exists=lambda: False)))
        )
        self.patch(
            tencent.cli,
            "recordings",
            lambda *args: {
                "items": [
                    ROW,
                    dict(ROW, id="file_b", at=""),
                    dict(ROW, id="file_c", pending=True),
                ],
                "next": "",
            },
        )
        self.patch(
            tencent.cli,
            "preview",
            lambda *args: {
                "minute": "公开摘要",
                "tasks": [{"text": "私人待办", "names": "甲"}],
                "chapters": [],
            },
        )
        response = self.url_open(path + "?org=" + org)
        self.assertIn("连接腾讯会议", response.text)
        token = html.fromstring(response.content).xpath('//input[@name="csrf_token"]/@value')[0]

        def post(action, **kw):
            return self.url_open(path, data={"org": org, "csrf_token": token, "action": action, **kw})

        def choice(response):
            return html.fromstring(response.content).xpath('//*[@name="choice"]/@value')[0]

        login = post("connect")
        self.assertIn("打开腾讯会议授权", login.text)
        self.assertNotIn(KEY, login.text)
        profile = Mock()
        profile.__truediv__ = lambda self, name: Mock(exists=lambda: name == "connected", is_file=lambda: True)
        with patch.object(tencent, "profile", return_value=profile):
            page = post("finish")
        self.assertIn(ROW["title"], page.text)
        self.assertNotIn(ROW["id"], page.text)
        self.assertIn("未提供录制时间", page.text)
        self.assertIn("暂无智能纪要", page.text)
        doc = html.fromstring(page.content)
        binding = doc.xpath('//input[@name="binding_id"]/@value')[0]
        no_date = post("preview", choice=doc.xpath('//*[@name="choice"]/@value')[1])
        self.assertIn("仅可预览", no_date.text)
        self.assertNotIn("共享纪要到", no_date.text)
        page = self.url_open(path + "?org=" + org)
        self.assertIn("重新选择", post("preview", choice="foreign").text)
        preview = post("preview", choice=choice(page))
        self.assertIn("私人待办", preview.text)
        with patch.object(tencent.cli, "minutes", return_value={"minute": "新版本"}):
            self.assertIn("有更新", post("share", choice=choice(preview)).text)
        self.assertFalse(self.env["waveacross.source.message"].search([("recording_title", "=", ROW["title"])]))
        preview = post("preview", choice=choice(self.url_open(path + "?org=" + org)))
        with patch.object(tencent.cli, "minutes", return_value={"minute": "公开摘要"}):
            detail = post("share", choice=choice(preview))
        self.assertIn("公开摘要", detail.text)
        self.assertNotIn("私人待办", detail.text)
        self.assertNotIn(KEY, detail.text)
        endpoint = "/my/waveacross/map/" + org + "/messages"
        messages = self.url_open(endpoint).json()["items"]
        self.assertEqual(len(messages), 1)
        self.assertTrue(messages[0]["recording"])
        self.assertNotIn("私人待办", str(messages))
        self.assertIn("开启提醒", post("watch", binding_id="0").text)
        self.assertIn("关闭提醒", post("watch", binding_id=binding).text)
        source = self.env["waveacross.source"].sudo().browse(int(binding))
        alert = (
            self.env["waveacross.recording.alert"]
            .sudo()
            .create(
                {
                    "source_id": source.id,
                    "external_id": "private_01",
                    "title": "新录制标题",
                    "recorded_at": fields.Datetime.now(),
                }
            )
        )

        def findings():
            return self.url_open("/my/waveacross/map/" + org + "/findings")

        with patch(
            "odoo.addons.waveacross_workspace.portal.cards",
            return_value={"bound": True, "items": [], "next": None},
        ):
            result = findings()
            self.assertEqual(result.json()["newRecordings"], 1)
            self.assertNotIn("新录制标题", result.text)
            self.assertNotIn("private_01", result.text)
            desk = self.url_open("/my/waveacross/workspace?org=" + org)
            self.assertIn("新录制标题", desk.text)
            self.assertNotIn("private_01", desk.text)
            self.assertIn("私人待办", post("alert", choice=str(alert.id)).text)
            self.assertEqual(findings().json()["newRecordings"], 0)
            self.assertIn("重新选择", post("alert", choice=str(alert.id)).text)
            late = alert.copy({"external_id": "private_02", "title": "稍后到达"})
            post("read", through=str(alert.id))
            self.assertEqual(findings().json()["newRecordings"], 1)
            post("read", through=str(late.id))
            self.assertEqual(findings().json()["newRecordings"], 0)
        self.assertIn("开启提醒", post("unwatch", binding_id=binding).text)
        self.assertIn("连接已变更", post("disconnect", binding_id="0").text)
        self.assertTrue(self.url_open(endpoint).json()["items"])
        post("disconnect", binding_id=binding)
        self.assertFalse(self.url_open(endpoint).json()["items"])
        self.assertEqual(self.url_open(detail.url).status_code, 404)
