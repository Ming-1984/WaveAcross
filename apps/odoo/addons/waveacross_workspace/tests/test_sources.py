"""Run the real ORM, access rules and poller with local Bot API responses."""
from datetime import timedelta, timezone
from unittest.mock import patch

from lxml import html

from odoo import fields
from odoo.exceptions import AccessError, UserError
from odoo.tests import HttpCase, TransactionCase, tagged
from odoo.tests.common import new_test_user

from odoo.addons.waveacross_governance.models.governance import POLICY_VERSION

from .. import source_portal, sources, telegram


class TelegramFixture:
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.owner = new_test_user(cls.env, login="wa-channel", password="qa-source-only", groups="base.group_portal")
        cls.reviewer = new_test_user(cls.env, login="wa-channel-review",
                                     groups="waveacross_governance.group_platform_reviewer")
        cls.org = cls.env["waveacross.organization"].with_user(cls.owner).create({"name": "Lab", "proof": "QA"})
        cls.org.with_user(cls.reviewer)._transition("approve", "QA")
        cls.org = cls.org.sudo()
        cls.model = cls.env["waveacross.source"].with_user(cls.owner)
        cls.messages = cls.env["waveacross.source.message"]

    def setUp(self):
        super().setUp()
        for module in (source_portal, sources, telegram):
            self.patch(module, "configured_token", lambda: "81001:" + "x" * 28)
        self.patch(telegram.Telegram, "call", lambda client, method, **kw: self.api(method, **kw))
        self.admin = 7
        self.updates = []
        self.webhook = ""
        self.failure = {}
        self.sent = int(fields.Datetime.now().replace(tzinfo=timezone.utc).timestamp()) + 5

    def api(self, method, **kw):
        if method == "getMe":
            return {"id": 81001, "username": "qa_bot", "is_bot": True, "can_join_groups": True}
        if method == "getWebhookInfo":
            return {"url": self.webhook}
        if method == "getChatAdministrators":
            if kw["chat_id"] in self.failure:
                raise self.failure[kw["chat_id"]]
            return [{"status": "administrator", "user": {"id": self.admin}}]
        if method == "getChatMember":
            return {"status": "member"}
        if method == "getUpdates":
            return [event for event in self.updates if event["update_id"] >= kw["offset"]][:kw["limit"]]
        self.fail(method)

    def push(self, text, group=-2, edited=False, **fields):
        message = {"text": text, "date": self.sent, "message_id": len(self.updates) + 1,
                   "chat": {"id": group, "type": "supergroup", "title": "Lab"}, "from": {"id": 7}, **fields}
        self.updates.append({"update_id": len(self.updates) + 1, "edited_message" if edited else "message": message})
        return message["message_id"]

    def pair(self, group=-2):
        self.model._begin(self.org)
        row = self.model._current(self.org)[0]
        self.push("/start@qa_bot " + row.nonce, group)
        self.model._poll_telegram()
        self.assertEqual(row.state, "ready")
        self.assertTrue(row.partial)
        self.assertFalse(row.nonce)
        return row



class TestTelegram(TelegramFixture, TransactionCase):
    def test_batch_cursor(self):
        row = self.pair()
        row._approve()
        for i in range(51):
            self.push(str(i))
        self.model._poll_telegram()
        self.assertEqual(self.messages.search_count([]), 50)
        revision = row._map_revision()
        self.model._poll_telegram()
        self.assertEqual(self.messages.search_count([]), 51)
        self.assertEqual(revision.split(":")[0], row._map_revision().split(":")[0])
        self.assertNotEqual(revision, row._map_revision())

    def test_consent_edits_and_withdrawal(self):
        row = self.pair()
        self.push("before consent")
        self.model._poll_telegram()
        self.assertFalse(self.messages.search([]))
        self.admin = 42
        with self.assertRaises(UserError):
            row._approve()
        self.admin = 7
        row._approve()
        self.assertEqual(self.model._visible(self.org), row)
        self.push("old", date=self.sent - 30)
        self.push("/command")
        self.push("other group", -4)
        self.push("private", chat={"type": "private", "id": 7})
        self.push("bot", **{"from": {"is_bot": True}})
        self.push("protected", has_protected_content=True)
        mid = self.push("one")
        self.push("duplicate", message_id=mid)
        self.push("edit", edited=True, message_id=mid, edit_date=self.sent + 5)
        self.push("older", edited=True, message_id=mid, edit_date=self.sent + 4)
        self.model._poll_telegram()
        item = self.messages.search([]).ensure_one()
        self.assertEqual(item.body, "edit")
        revision = row._map_revision()
        self.push("protected", edited=True, message_id=mid, has_protected_content=True, edit_date=self.sent + 6)
        self.push("later", edited=True, message_id=mid, edit_date=self.sent + 7)
        self.model._poll_telegram()
        self.assertTrue(item.withdrawn)
        self.assertFalse(item.body)
        self.assertNotEqual(revision, row._map_revision())
        self.assertFalse(self.api("getUpdates", offset=self.env["ir.config_parameter"].get_int(
            "waveacross.telegram.offset.81001"), limit=50))

    def test_ownership_and_webhook(self):
        with self.assertRaises(AccessError):
            self.model.with_user(self.reviewer)._begin(self.org)
        self.webhook = "https://example.invalid"
        with self.assertRaises(telegram.Unavailable):
            self.model._begin(self.org)
        self.webhook = ""
        row = self.pair()
        with self.assertRaises(AccessError):
            row.with_user(self.reviewer).sudo()._approve()
        row._approve()
        self.org.with_user(self.reviewer)._transition("suspend", "hold")
        self.org.with_user(self.reviewer)._transition("resume", "resume")
        self.assertEqual(row.state, "stopped")
        self.assertFalse(self.model._visible(self.org))
        with self.assertRaises(AccessError):
            self.messages.with_user(self.owner).search([])

    def test_retry_and_independent_channels(self):
        a = self.pair()
        a._approve()
        b = self.pair(-3)
        b._approve()
        self.failure["-2"] = telegram.Unavailable("busy")
        self.push("second", -3)
        self.push("first")
        self.model._poll_telegram()
        self.assertFalse(self.messages.search([]))
        self.failure["-2"] = telegram.ChannelLost("lost")
        self.model._poll_telegram()
        self.assertEqual(a.state, "stopped")
        self.assertEqual(self.messages.search([]).ensure_one().body, "second")
        self.assertEqual(self.model._visible(self.org), b)
        self.updates.append({"update_id": 5, "my_chat_member": {
            "chat": {"id": -3, "type": "group"}, "new_chat_member": {"status": "left"}}})
        self.model._poll_telegram()
        self.assertFalse(self.model._visible(self.org))


@tagged("post_install", "-at_install")
class TestChannelConsent(TelegramFixture, HttpCase):
    def test_share_and_withdraw(self):
        peer = new_test_user(self.env, login="wa-channel-peer", groups="base.group_portal")
        self.org.with_user(self.reviewer)._transition("delegate", "review", peer.login)
        member = self.env["waveacross.membership"].with_user(peer)._nominate(
            self.org.id, self.owner.login, "internal")
        member.with_user(self.owner)._transition("claim")
        member.with_user(peer)._transition("business")
        member.with_user(self.reviewer)._transition("security")
        member.with_user(self.owner)._transition("accept", policy=POLICY_VERSION)
        with patch.object(fields.Datetime, "now", return_value=member.sudo().review_after + timedelta(seconds=1)):
            member.with_user(self.reviewer)._transition("promote", reason="QA")
        row = self.pair()
        row._approve()
        mid = self.push("First group text")
        self.model._poll_telegram()
        self.authenticate(self.owner.login, "qa-source-only")
        path = "/my/waveacross/sources"
        org = self.org.external_key
        url = f"/my/waveacross/map/{org}/messages"
        response = self.url_open(url).json()
        item, = response["items"]
        self.assertEqual(item["body"], "First group text")
        self.assertEqual(self.url_open(url + "?until=0").json()["items"], [])
        self.assertEqual(self.url_open(url + "?after=" + str(item["id"])).json()["items"], [])
        page = self.url_open(path + "?org=" + org)
        token = html.fromstring(page.content).xpath('//input[@name="csrf_token"]/@value')[0]
        self.assertIn(item["body"], page.text)
        page = self.url_open(path + "/change", data={"csrf_token": token, "org": org, "action": "withdraw",
                                                   "source": row.id, "message": item["id"]})
        self.assertEqual(page.status_code, 200)
        self.assertNotIn(item["body"], page.text)
        self.push("Updated", edited=True, message_id=mid, edit_date=self.sent + 4)
        self.model._poll_telegram()
        updated = self.url_open(url).json()
        self.assertNotEqual(response["revision"], updated["revision"])
        self.assertFalse(updated["items"])
        self.assertFalse(self.messages.browse(item["id"]).body)

    def test_approval_in_portal(self):
        self.authenticate(self.owner.login, "qa-source-only")
        path = "/my/waveacross/sources"
        org = self.org.external_key
        page = self.url_open(path + "?org=" + org)
        token = html.fromstring(page.content).xpath('//input[@name="csrf_token"]/@value')[0]

        def change(action, source=""):
            page = self.url_open(path + "/change", data={"csrf_token": token, "org": org,
                                                        "action": action, "source": str(source)})
            self.assertEqual(page.status_code, 200)
            self.assertNotIn(telegram.configured_token(), page.text)
            return page

        waiting = change("begin")
        url = html.fromstring(waiting.content).xpath('//*[@id="wa-choose-group"]/@href')[0]
        self.assertTrue(url.startswith("https://t.me/qa_bot?startgroup="))
        row = self.model._current(self.org)
        status = f"{path}/status?org={org}&source={row.id}"
        self.assertTrue(self.url_open(status).json()["waiting"])
        self.push("/start@qa_bot " + url.split("=")[1])
        self.model._poll_telegram()
        self.assertFalse(self.url_open(status).json()["waiting"])
        self.assertIn("隐私模式", self.url_open(path + "?org=" + org).text)
        self.assertIn("确认断开", change("approve", row.id).text)
        self.assertNotIn("确认断开", change("disconnect", row.id).text)
        self.assertFalse(self.model._current(self.org))
