from datetime import timedelta
from unittest.mock import patch

from lxml import html
from odoo import fields
from odoo.exceptions import AccessError, UserError
from odoo.tests import HttpCase, tagged
from odoo.tests.common import new_test_user

from .. import slack
from .test_verification import TrustedMembers


class DirectoryFixture:
    def setUp(self):
        super().setUp()
        self.org = self.org.sudo()
        self.bindings = {self.org.external_key: "qa-binding"}
        self.patch(slack, "binding", lambda org: self.bindings.get(org.external_key))
        self.sources = self.env["waveacross.source"]
        self.directory = self.env["waveacross.slack.directory"]
        self.refresh({"C123": "research"})
        self.choice = self.directory._current(self.org)._groups()[0]["key"]

    def refresh(self, channels):
        self.directory._refresh(self.org, "qa-binding", "T1", "Lab", channels)


class TestSlack(DirectoryFixture, TrustedMembers):
    def connect(self):
        with patch.object(slack, "time_ns", return_value=1700000000100000000):
            self.source = self.sources.with_user(self.owner)._connect_slack(self.org, self.choice)

    def push(self, **event):
        self.sources._push_slack(self.org, "qa-binding", "T1", dict(type="message", channel="C123", **event))

    def enable(self, lower="1700000000.200000"):
        self.connect()
        with patch.object(slack, "stamp", return_value=lower):
            self.source._set_slack_recovery(True)

    def job(self):
        return self.sources._slack_job(self.org, "qa-binding", "T1")

    @staticmethod
    def message(number, **data):
        return {"ts": f"17000000{number:02d}.000001", "type": "message", "user": "U1",
                "text": "sample " + str(number), **data}

    def records(self):
        model = self.env["waveacross.source.message"]
        return model.search(model._shared_domain(self.sources._visible(self.org)))

    def test_owner_scope_and_stale_history_response(self):
        self.connect()
        self.assertFalse(self.job())
        with self.assertRaises(AccessError):
            self.source.with_user(self.first)._set_slack_recovery(True)
        with patch.object(slack, "stamp", return_value="1700000001.000001"):
            self.source._set_slack_recovery(True)
        job = self.job()
        self.assertEqual(job["params"]["oldest"], "1700000001.000001")
        self.assertFalse(self.job())
        self.source._set_slack_recovery(False)
        self.source.sudo()._slack_apply(job, {"messages": [self.message(3)]})
        self.assertFalse(self.records())
        self.assertFalse(self.job())
        self.push(ts=self.message(4)["ts"], user="U1", text="live")
        self.assertEqual(self.records().body, "live")

    def test_history_and_reply_pages_resume_without_preconsent_rows(self):
        self.enable()
        job = self.job()
        parent = self.message(3, reply_count=2)
        self.source._slack_apply(job, {"messages": [
            self.message(0), self.message(2, bot_id="B1"), self.message(5, team="T2"), parent,
        ], "response_metadata": {"next_cursor": "older"}})
        self.assertEqual(self.records().body, "sample 3")
        reply = self.job()
        self.assertEqual(reply["params"]["ts"], parent["ts"])
        self.source._slack_apply(reply, {"messages": [
            parent, self.message(4, thread_ts=parent["ts"]), self.message(6, thread_ts="another")
        ], "has_more": True})
        reply = self.job()
        self.assertEqual(reply["params"]["oldest"], self.message(4)["ts"])
        self.source._slack_apply(reply, {"messages": [self.message(5, thread_ts=parent["ts"])]})
        next_page = self.job()
        self.assertEqual(next_page["params"]["cursor"], "older")
        self.assertEqual(next_page["params"]["latest"], job["params"]["latest"])
        self.source._slack_apply(next_page, {"messages": [self.message(1)]})
        self.assertEqual(set(self.records().mapped("body")), {"sample 1", "sample 3", "sample 4", "sample 5"})
        self.assertTrue(self.source.checked_at)
        self.assertFalse(self.job())

    def test_new_socket_hides_missing_until_confirmed_without_guessing_deletion(self):
        self.enable()
        for number in (1, 2, 3):
            self.sources._push_slack(self.org, "qa-binding", "T1", dict(self.message(number), channel="C123"))
        missing = self.records().filtered(lambda m: m.body == "sample 1")
        generation = self.source._map_revision()
        stale = self.job()
        self.directory._refresh(self.org, "qa-binding", "T1", "Lab", {"C123": "research"}, reconnect=True)
        self.assertNotEqual(generation, self.source._map_revision())
        self.source._slack_apply(stale, {"messages": [self.message(1)]})
        self.assertFalse(self.records())
        self.assertFalse(self.source._citation(missing.id))
        self.source._slack_apply(self.job(), {"messages": [
            self.message(2, text="corrected", edited={"ts": self.message(6)["ts"]}), self.message(3)
        ], "is_limited": True})
        self.assertIn("隐藏", self.source.problem)
        self.assertEqual(set(self.records().mapped("body")), {"corrected", "sample 3"})
        self.assertTrue(missing.slack_unverified)
        self.assertFalse(missing.withdrawn)
        self.assertEqual(missing.body, "sample 1")
        self.source._slack_gap()
        self.source._slack_apply(self.job(), {"messages": [self.message(1)]})
        self.assertEqual(self.source._citation(missing.id)["text"], "sample 1")

    def test_empty_edit_and_live_deletion_clear_unverified_text(self):
        self.enable()
        for number in (1, 2):
            self.sources._push_slack(self.org, "qa-binding", "T1", dict(self.message(number), channel="C123"))
        messages = self.records()
        self.source._slack_gap()
        self.push(subtype="message_deleted", deleted_ts=self.message(1)["ts"], event_ts=self.message(4)["ts"])
        self.source._slack_apply(self.job(), {"messages": [
            self.message(2, text="", edited={"ts": self.message(3)["ts"]})
        ]})
        self.assertEqual(len(messages), 2)
        for item in messages:
            self.assertTrue(item.withdrawn)
            self.assertFalse(item.slack_unverified)
            self.assertFalse(item.body)

    def test_socket_edit_and_deletion_win_over_older_pages(self):
        self.enable()
        job = self.job()
        self.push(subtype="message_changed", message=self.message(1, text="new",
                  edited={"ts": self.message(3)["ts"]}))
        self.push(subtype="message_deleted", deleted_ts=self.message(2)["ts"], event_ts=self.message(4)["ts"])
        self.source._slack_apply(job, {"messages": [self.message(1), self.message(2)]})
        self.assertEqual(self.records().body, "new")

    def test_empty_partial_page_does_not_advance_or_report_success(self):
        self.enable()
        job = self.job()
        self.source._slack_apply(job, {"messages": [], "has_more": True})
        self.assertFalse(self.source.checked_at)
        self.assertFalse(self.job())
        with patch.object(fields.Datetime, "now", return_value=self.source.slack_due):
            retry = self.job()
            self.assertEqual(retry["params"], job["params"])
            self.source._slack_apply(retry, {"messages": [self.message(1)]})
            self.assertEqual(self.records().body, "sample 1")
            self.assertTrue(self.source.checked_at)

    def test_rate_limit_and_expired_cursor_preserve_progress(self):
        self.enable()
        job = self.job()
        self.source._slack_apply(job, {"messages": [self.message(4)], "has_more": True})
        job = self.job()
        self.assertEqual(job["params"]["latest"], self.message(4)["ts"])
        self.source._slack_apply(job, {"messages": [], "response_metadata": {"next_cursor": "exp"}})
        job = self.job()
        now = fields.Datetime.now()
        with patch.object(fields.Datetime, "now", return_value=now):
            self.source._slack_apply(job, error="ratelimited", delay=35)
        self.assertEqual(self.source.slack_due, now + timedelta(seconds=35))
        self.assertFalse(self.job())
        self.assertIn("限流", self.source.problem)
        with patch.object(fields.Datetime, "now", return_value=self.source.slack_due):
            retry = self.job()
            self.assertEqual(retry["params"], job["params"])
            self.source._slack_apply(retry, error="invalid_cursor", delay=0)
            reset = self.job()
            self.assertNotIn("cursor", reset["params"])
            self.assertEqual(reset["params"]["latest"], self.message(4)["ts"])
            self.source._stop("QA")
            self.source._slack_apply(reset, {"messages": [self.message(2)]})
            self.assertFalse(self.records())

    def test_owner_and_live_directory_required(self):
        with self.assertRaises(AccessError):
            self.sources.with_user(self.first)._connect_slack(self.org, self.choice)
        with self.assertRaises(AccessError):
            self.directory.with_user(self.first).search_read([], ["channels"])
        self.refresh({"C123": "renamed"})
        with self.assertRaises(UserError):
            self.connect()
        self.refresh({"C123": "research"})
        self.connect()
        with self.assertRaises(UserError):
            self.connect()
        self.assertEqual(self.sources._visible(self.org), self.source)
        with patch.object(fields.Datetime, "now", return_value=fields.Datetime.now() + timedelta(seconds=121)):
            self.assertFalse(self.sources._visible(self.org))
        self.refresh({})
        self.assertEqual(self.source.state, "stopped")
        self.refresh({"C123": "research"})
        self.assertFalse(self.sources._visible(self.org))

    def test_consent_boundary_wrong_team_and_bot(self):
        self.connect()
        self.push(ts="1700000000.100000", user="U1", text="earlier")
        self.push(ts="1700000000.200000", user="U1", team="T2", text="external")
        self.push(ts="1700000000.300000", user="U1", bot_id="B1", text="robot")
        self.push(ts="1700000000.400000", user="U1", text="private", channel_type="im")
        self.sources._push_slack(self.org, "qa-binding", "T2", dict(type="message", channel="C123",
                                ts="1700000000.500000", user="U1", text="another team"))
        self.bindings.clear()
        self.push(ts="1700000000.600000", user="U1", text="unbound")
        self.assertFalse(self.sources._visible(self.org))
        self.assertFalse(self.source.last_message)

        self.directory._prune()
        self.assertEqual(self.source.state, "stopped")
        self.assertFalse(self.directory.search_count([("organization_id", "=", self.org.id)]))

    def test_deletion_during_temporary_permission_check_outage(self):
        self.connect()
        stamp = "1700000001.000001"
        self.push(ts=stamp, user="U1", text="initial")
        self.refresh(None)
        self.assertFalse(self.sources._visible(self.org))
        self.push(subtype="message_deleted", deleted_ts=stamp, event_ts="1700000002.000001")
        self.refresh({"C123": "research"})
        self.assertFalse(self.source._citation(self.source.last_message))

    def test_edit_order_revision_rollback_and_deletion(self):
        self.connect()
        original = dict(ts="1700000001.000001", user="U1", text="original")
        self.push(**original)
        self.push(**original)
        message = self.env["waveacross.source.message"].search([("source_id", "=", self.source.id)])
        self.assertEqual(message.body, "original")
        before = self.source._citation(message.id)
        generation = self.source._map_revision()
        for stamp in ("000003", "000002", "000003"):
            self.push(subtype="message_changed", message={**original, "text": stamp,
                      "edited": {"ts": "1700000001." + stamp}})
        self.assertEqual((message.body, message.edit_number), ("000003", 1))
        self.assertNotEqual(before["revision"], self.source._citation(message.id)["revision"])
        self.assertNotEqual(generation, self.source._map_revision())
        self.push(subtype="message_deleted", deleted_ts=original["ts"], event_ts="1700000002.000001")
        self.push(**original)
        self.assertFalse(self.source._citation(message.id))
        self.assertFalse(message.body)
        self.assertTrue(message.withdrawn)

    def test_delete_before_delivery_local_removal_and_disconnect(self):
        self.connect()
        stamp = "1700000001.000001"
        self.push(subtype="message_deleted", deleted_ts=stamp, event_ts="1700000001.000002")
        self.push(ts=stamp, user="U1", text="late")
        item = self.env["waveacross.source.message"].browse(self.source.last_message)
        self.assertTrue(item.withdrawn)
        self.push(ts="1700000002.000001", user="U1", text="second")
        item = self.env["waveacross.source.message"].browse(self.source.last_message)
        item._revise(False, item.revision)
        self.push(subtype="message_changed", message=dict(user="U1", text="edited", ts=item.external_id,
                                                          edited={"ts": "1700000003.000001"}))
        self.assertFalse(item.body)
        self.source._stop("QA")
        self.push(ts="1700000004.000001", user="U1", text="after disconnect")
        self.assertEqual(item.id, self.source.last_message)


@tagged("post_install", "-at_install")
class TestSlackPage(DirectoryFixture, HttpCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.owner = new_test_user(cls.env, login="qa-slack", password="qa-local-only", groups="base.group_portal")
        reviewer = new_test_user(cls.env, login="qa-slack-review", groups="waveacross_governance.group_platform_reviewer")
        cls.org = cls.env["waveacross.organization"].with_user(cls.owner).create({"name": "QA", "proof": "test"})
        cls.org.with_user(reviewer)._transition("approve", "test")

    def test_channel_picker_does_not_expose_bindings(self):
        self.authenticate(self.owner.login, "qa-local-only")
        path = "/my/waveacross/sources"
        page = self.url_open(path + "?org=" + self.org.external_key)
        self.assertIn("#research", page.text)
        for value in ("qa-binding", "C123"):
            self.assertNotIn(value, page.text)
        form = html.fromstring(page.content)
        data = dict(org=self.org.external_key, action="connect_slack",
                    csrf_token=form.xpath('//input[@name="csrf_token"]/@value')[0],
                    choice=form.xpath('//select[@id="slack-channel"]/option[@value!=""]/@value')[0])
        response = self.url_open(path + "/change", data=data)
        self.assertIn("已连接的群", response.text)
        self.assertEqual(self.sources._current(self.org).channel, "C123")
        self.assertNotIn("共享消息", response.text)
