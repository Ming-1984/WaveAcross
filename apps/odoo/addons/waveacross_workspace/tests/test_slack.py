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
