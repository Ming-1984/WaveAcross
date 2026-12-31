"""Exercise Odoo signing and encryption. Never send to a real browser service."""
import json
from datetime import timedelta
from unittest.mock import MagicMock, Mock, patch

import requests
from werkzeug.exceptions import BadRequest, ServiceUnavailable

from lxml import html
from odoo import fields
from odoo.tests import HttpCase, tagged
from odoo.addons.mail.tools.jwt import generate_vapid_keys
from odoo.exceptions import AccessError

from .. import portal, push, tencent
from .test_verification import TrustedMembers


class TestReminders(TrustedMembers):
    def setUp(self):
        super().setUp()
        self.devices = self.env["waveacross.push.device"].with_user(self.first)
        self.member = self.members[self.first.id].sudo()
        self.reminders = self.env["waveacross.followup"].with_user(self.first)
        self.now = fields.Datetime.now()
        self.patch(fields.Datetime, "now", lambda: self.now)
        self.store = Mock()
        self.store.get_missing_session_identifiers.return_value = set()
        self.patch(push, "session_store", lambda: self.store)
        self.post = Mock(return_value=Mock(status_code=201))
        self.patch(requests.Session, "post", self.post)
        self.payload = Mock(wraps=push.push_to_end_point)
        self.patch(push, "push_to_end_point", self.payload)
        self.cards = Mock(return_value={"items": [{"topic": "draft", "version": 2}]})
        self.patch(push, "published", self.cards)
        self.patch(portal, "published", self.cards)
        self.sub = {"endpoint": "https://fcm.googleapis.com/fcm/send/example",
                    "keys": {"p256dh": generate_vapid_keys()[1], "auth": "A" * 22}}
        self.devices._enable("one", json.dumps(self.sub))
        self.device = self.devices._current("one")

    def tick(self, minutes):
        self.now += timedelta(minutes=minutes)
        self.devices.sudo()._notify_due()

    def test_due_once_reschedule_and_cancel(self):
        self.reminders._set(self.member, "draft", "hour")
        self.tick(59)
        self.post.assert_not_called()
        self.tick(1)
        self.post.assert_called_once()
        self.assertEqual(self.payload.call_args.kwargs["payload"], "followup")
        sent = self.post.call_args.kwargs
        self.assertFalse(sent["allow_redirects"])
        self.assertEqual(sent["headers"]["Content-Encoding"], "aes128gcm")
        self.assertNotIn(b"followup", sent["data"])
        self.assertTrue(self.device._open_target().endswith("/draft?version=2#followup"))
        self.tick(10)
        self.post.assert_called_once()
        self.reminders._set(self.member, "draft", "hour")
        self.assertFalse(self.device._open_target())
        self.tick(60)
        self.assertEqual(self.post.call_count, 2)
        self.reminders._set(self.member, "draft", "clear")
        self.device.invalidate_recordset()
        self.assertFalse(self.device._open_target())

    def test_newest_canceled_after_delivery_and_later_silent_poll(self):
        calls = self.env["waveacross.call"].with_user(self.first)
        earlier = calls._start_room(self.member, "First")
        earlier._end(self.member)
        self.reminders._set(self.member, False, "hour", call=earlier)
        self.tick(1)
        latest = calls._start_room(self.member, "Latest")
        latest._end(self.member)
        self.reminders._set(self.member, False, "hour", call=latest)
        self.tick(60)
        self.post.assert_called_once()
        self.assertTrue(self.device._open_target().endswith("&due=1#my-reminders"))
        sent = self.device.notified_at
        self.reminders._set(self.member, False, "clear", call=latest)
        direct = f"/my/waveacross/calls/{earlier.id}#followup"
        self.assertEqual(self.device._open_target(), direct)
        self.reminders._set(self.member, "unavailable", "hour")
        self.cards.return_value = {"items": []}
        self.tick(60)
        self.assertGreater(self.device.through, sent)
        self.assertEqual(self.device.notified_at, sent)
        self.assertEqual(self.device._open_target(), direct)
        self.post.assert_called_once()
        self.reminders._set(self.member, False, "week", call=earlier)
        self.assertFalse(self.device._open_target())

    def test_previous_device_record_and_rejected_retry(self):
        self.reminders._set(self.member, "draft", "hour")
        self.post.return_value.status_code = 429
        self.tick(60)
        self.assertFalse(self.device._open_target())
        row = self.reminders._mine(self.member).ensure_one()
        self.device.write({"last_id": row.id, "through": self.now, "enabled_at": False})
        self.assertTrue(self.device._open_target().endswith("/draft?version=2#followup"))
        self.reminders._set(self.member, "draft", "clear")
        self.device.invalidate_recordset()
        self.assertFalse(self.device._open_target())

    def test_two_devices_burst_and_retry_after_publication_recovers(self):
        other = dict(self.sub, endpoint=self.sub["endpoint"] + "2")
        self.devices._enable("two", json.dumps(other))
        self.reminders._set(self.member, "draft", "hour")
        self.reminders._set(self.member, "other", "hour")
        self.cards.side_effect = ServiceUnavailable()
        self.tick(60)
        self.post.assert_not_called()
        self.cards.side_effect = None
        self.tick(5)
        self.assertEqual(self.post.call_count, 2)
        self.assertEqual({req.args[0] for req in self.post.call_args_list},
                         {self.sub["endpoint"], other["endpoint"]})
        self.tick(5)
        self.assertEqual(self.post.call_count, 2)

    def test_no_publication_or_revoked_member(self):
        self.reminders._set(self.member, "draft", "hour")
        self.cards.side_effect = ServiceUnavailable()
        self.tick(60)
        self.cards.side_effect = None
        self.cards.return_value = {"items": []}
        self.tick(5)
        self.reminders._set(self.member, "draft", "hour")
        self.member.with_user(self.first)._transition("leave")
        self.tick(60)
        self.post.assert_not_called()

    def test_only_bound_device_and_user(self):
        with self.assertRaises(AccessError):
            self.devices.search_read([], ["endpoint"])
        self.assertFalse(self.devices.with_user(self.second)._current("one"))
        self.reminders._set(self.member, "draft", "hour")
        self.devices.with_user(self.second)._enable("two", json.dumps(self.sub))
        self.assertFalse(self.devices._current("one"))
        self.tick(60)
        self.post.assert_not_called()
        self.devices._enable("three", json.dumps(self.sub))
        self.reminders._set(self.member, "draft", "hour")
        self.store.get_missing_session_identifiers.return_value = {"three"}
        self.tick(60)
        self.assertFalse(self.devices._current("three"))
        self.post.assert_not_called()

    def test_allowlisted_services_and_browser_keys(self):
        for endpoint in ("https://example.org/send", "https://fcm.googleapis.com.invalid/send",
                         "http://fcm.googleapis.com/send", "https://fcm.googleapis.com:9000/send"):
            with self.assertRaises(BadRequest):
                self.devices._enable("two", json.dumps(dict(self.sub, endpoint=endpoint)))
        with self.assertRaises(BadRequest):
            self.devices._enable("one", json.dumps(dict(self.sub, keys={"p256dh": "x", "auth": "y"})))
        self.assertEqual(self.device, self.devices._current("one"))

    def test_batch_retry_and_retire(self):
        call = self.env["waveacross.call"].with_user(self.first)._start_room(self.member, "Test")
        call._end(self.member)
        self.reminders._set(self.member, False, "hour", call=call)
        self.reminders._set(self.member, "draft", "hour")
        self.post.return_value.status_code = 429
        self.tick(60)
        self.tick(4)
        self.post.assert_called_once()
        self.reminders._set(self.member, "draft", "clear")
        self.post.return_value.status_code = 201
        self.tick(1)
        self.assertEqual(self.device._open_target(), f"/my/waveacross/calls/{call.id}#followup")
        self.reminders._set(self.member, "draft", "hour")
        self.post.return_value.status_code = 410
        self.tick(60)
        self.assertFalse(self.device.exists())
        self.assertEqual(self.post.call_count, 3)

    def test_two_requests_share_one_alert_and_recheck_the_original(self):
        source = self.env["waveacross.source"].with_user(self.first)
        with patch.object(tencent, "profile", return_value=MagicMock()):
            source._connect_meetings(self.member, "1" * 48)
        self.env["ir.config_parameter"].set_str("waveacross.summary_model", "test")
        self.env["ir.config_parameter"].set_bool("waveacross.call_recaps", True)
        item = source._personal_meetings(self.member)._share_minutes(
            self.member, {"id": "file_a", "title": "周会", "at": "2026-06-20T10:00:00+08:00", "pending": False},
            "请分享原图。\n请确认拍摄时间。", recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"action":"2"}'):
            item._generate_recording_cards()
        first, second = item._request_rows()
        for entry in (first, second):
            self.reminders._set(self.member, False, "hour", recording=item, request_key=entry["key"])
        self.tick(60)
        self.post.assert_called_once()
        self.assertEqual(self.payload.call_args.kwargs["payload"], "followup")
        self.assertTrue(self.device._open_target().endswith("&due=1#my-reminders"))
        self.reminders._set(self.member, False, "day", recording=item, request_key=first["key"])
        self.assertTrue(self.device._open_target().endswith("?review=1#request-" + second["key"]))
        item._revise("Updated", self.now)
        self.assertFalse(self.device._open_target())
        self.tick(24 * 60)
        self.post.assert_called_once()

    def test_shared_recording_paused_before_delivery(self):
        source = self.env["waveacross.source"].with_user(self.first)
        with patch.object(tencent, "profile", return_value=MagicMock()):
            source._connect_meetings(self.member, "1" * 48)
        item = source._personal_meetings(self.member)._share_minutes(
            self.member, {"id": "file_a", "title": "周会", "at": "2026-06-20T10:00:00+08:00", "pending": False}, "摘要")
        self.reminders._set(self.member, False, "hour", recording=item)
        item.recording_paused = True
        self.tick(60)
        self.post.assert_not_called()
        item.recording_paused = False
        self.reminders._set(self.member, False, "hour", recording=item)
        self.tick(60)
        self.post.assert_called_once()
        self.assertTrue(self.device._open_target().endswith(f"/recordings/{item.id}#followup"))
        item.recording_paused = True
        self.assertFalse(self.device._open_target())


@tagged("post_install", "-at_install")
class TestReminderPortal(TrustedMembers, HttpCase):
    def test_open_only_current_session_and_current_reminder(self):
        self.first.password = "qa-only"
        self.authenticate(self.first.login, "qa-only")
        member = self.members[self.first.id]
        call = self.env["waveacross.call"].with_user(self.first)._start_room(member, "Review")
        call._end(member)
        reminders = self.env["waveacross.followup"].with_user(self.first)
        reminders._set(member, False, "hour", call=call)
        device_model = self.env["waveacross.push.device"].sudo()
        token = html.fromstring(self.url_open("/my/waveacross/workspace").content).xpath(
            '//input[@name="csrf_token"]/@value')[0]
        values = dict(action="on", csrf_token=token, public_key=device_model._public_key(),
                      subscription=json.dumps({"endpoint": "https://fcm.googleapis.com/fcm/send/portal",
                                               "keys": {"p256dh": generate_vapid_keys()[1], "auth": "A" * 22}}))
        path = "/my/waveacross/push"
        self.assertEqual(self.url_open(path, data=dict(values, public_key="old")).status_code, 400)
        self.assertTrue(self.url_open(path, data=values).json()["enabled"])
        device = device_model.search([("user_id", "=", self.first.id)]).ensure_one()
        row = reminders._mine(member).ensure_one()
        row.due = fields.Datetime.now() - timedelta(seconds=1)
        device.enabled_at = device.through = row.due - timedelta(seconds=1)
        with patch.object(push, "session_store") as store, patch.object(push, "push_to_end_point") as send:
            store.return_value.get_missing_session_identifiers.return_value = set()
            device._deliver(fields.Datetime.now())
            send.assert_called_once()

        def target():
            return self.url_open("/my/waveacross/reminder", allow_redirects=False).headers["Location"]

        single = f"/my/waveacross/calls/{call.id}#followup"
        self.assertTrue(target().endswith(single))
        other = self.env["waveacross.call"].with_user(self.first)._start_room(member, "Other meeting")
        other._end(member)
        reminders._set(member, False, "hour", call=other)
        second = reminders._mine(member, calls=other.ids)
        self.assertTrue(target().endswith(single))  # not due yet
        second.due = row.due - timedelta(days=2)
        self.assertTrue(target().endswith(single))  # outside the push window
        second.due = device.enabled_at
        self.assertTrue(target().endswith(single))  # before subscription
        second.due = row.due
        grouped = f"/my/waveacross/workspace?org={member.organization_id.external_key}&due=1#my-reminders"
        self.assertTrue(target().endswith(grouped))
        page = html.fromstring(self.url_open(grouped).content)
        links = page.xpath('//*[@id="my-reminders"]//a/@href')
        self.assertIn(single, links)
        self.assertIn(f"/my/waveacross/calls/{other.id}#followup", links)
        extra = []
        for i in range(5):
            meeting = self.env["waveacross.call"].with_user(self.first)._start_room(member, f"Follow-up {i}")
            meeting._end(member)
            reminders._set(member, False, "hour", call=meeting)
            extra.append(meeting.id)
        extra_rows = reminders._mine(member, calls=extra)
        extra_rows.write({"due": row.due})
        first_page = html.fromstring(self.url_open(grouped).content).get_element_by_id("my-reminders")
        self.assertEqual(len(first_page.xpath('.//a[@class="wa-desk-row"]')), 6)
        next_link = first_page.xpath('.//nav[@aria-label="我的提醒翻页"]//a/@href')[0]
        self.assertIn("&due=1&reminders_page=2", next_link)
        last_page = html.fromstring(self.url_open("/my/waveacross/workspace" + next_link).content)
        self.assertEqual(last_page.get_element_by_id("my-reminders").xpath('.//a[@class="wa-desk-row"]/@href'), [single])
        extra_rows.unlink()
        reminders._set(member, False, "day", call=other)
        self.assertTrue(target().endswith(single))
        partner = self.env["waveacross.organization"].with_user(self.owner).create({"name": "Sky", "proof": "QA"})
        partner.with_user(self.reviewer)._transition("approve", "QA review")
        peer = self.trust(self.first, partner)
        joint = self.env["waveacross.call"].with_user(self.first)._start_room(peer, "Other telescope")
        joint._end(peer)
        reminders._set(peer, False, "hour", call=joint)
        third = reminders._mine(peer, calls=joint.ids)
        third.due = row.due
        across = f"/my/waveacross/workspace?org={partner.sudo().external_key}&due=1#my-reminders"
        self.assertTrue(target().endswith(across))
        for address, visible, hidden in [(across, joint, call), (grouped, call, joint)]:
            page = html.fromstring(self.url_open(address).content)
            section = page.get_element_by_id("my-reminders")
            self.assertEqual(len(section.xpath('.//nav//a[@aria-current="true"]')), 1)
            self.assertEqual(len(section.xpath('.//nav//a')), 2)
            self.assertIn(f"/my/waveacross/calls/{visible.id}#followup", section.xpath(".//a/@href"))
            self.assertNotIn(f"/my/waveacross/calls/{hidden.id}#followup", section.xpath(".//a/@href"))
            self.assertNotIn(hidden.name, section.text_content())
            self.assertNotIn(other.name, section.text_content())
        peer.with_user(self.first)._transition("leave")
        self.assertTrue(target().endswith(single))
        self.assertEqual(self.url_open(across).status_code, 404)
        second.due = row.due
        reminders._set(member, False, "clear", call=call)
        self.assertTrue(target().endswith(f"/my/waveacross/calls/{other.id}#followup"))
        reminders._set(member, False, "clear", call=other)
        self.assertTrue(target().endswith("/my/waveacross/workspace"))
        self.url_open("/web/session/logout", data={"csrf_token": token}, allow_redirects=False)
        self.assertFalse(device.exists())
