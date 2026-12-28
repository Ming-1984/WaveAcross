from datetime import timedelta
from unittest.mock import patch

from odoo import fields
from odoo.exceptions import AccessError, UserError

from .test_verification import TrustedMembers


class TestCalls(TrustedMembers):
    def setUp(self):
        super().setUp()
        self.model = self.env["waveacross.call"].with_user(self.first)
        self.host, self.peer = self.members[self.first.id], self.members[self.second.id]
        self.room = self.model._start_room(self.host, "Review")

    def test_entry_and_termination(self):
        self.assertEqual(self.model._start_room(self.host, "Repeat"), self.room)
        with self.assertRaises(AccessError):
            self.model.with_user(self.owner)._start_room(self.host, "Third party")
        with self.assertRaises(AccessError), self.env.cr.savepoint():
            self.env["discuss.channel.member"].sudo().create(
                {"channel_id": self.room.channel_id.id, "partner_id": self.owner.partner_id.id}
            )
        peer_room = self.room.with_user(self.second).sudo()
        peer_room._admit(self.peer)
        self.assertFalse(peer_room._participants())
        with self.assertRaises(AccessError):
            peer_room._end(self.peer)
        self.room._end(self.host)
        self.assertTrue(self.room.ended_at)
        self.assertFalse(self.room.channel_id.channel_member_ids)
        with self.assertRaises(UserError):
            peer_room._admit(self.peer)

    def test_revocation_and_suspension(self):
        room = self.room.with_user(self.second).sudo()
        room._admit(self.peer)
        peer = room.channel_id.channel_member_ids.filtered(lambda m: m.partner_id == self.second.partner_id)
        peer._rtc_join_call()
        self.assertEqual(room._participants(), self.second.partner_id)
        room._share_area(self.peer, 1934, 1425)
        self.assertEqual(room.areas, [[1934, 1425]])
        self.peer.with_user(self.reviewer)._transition("revoke", reason="test")
        self.assertFalse(room._participants())
        self.assertNotIn(self.second.partner_id, room.channel_id.channel_member_ids.partner_id)
        with self.assertRaises(AccessError):
            room._admit(self.peer)
        self.org.with_user(self.reviewer)._transition("suspend", "QA")
        self.assertTrue(room.ended_at)
        self.assertFalse(room.channel_id.channel_member_ids)

    def test_expire_empty_lobby(self):
        with patch.object(fields.Datetime, "now", return_value=self.room.create_date + timedelta(minutes=11)):
            self.model._expire_empty()
        self.assertTrue(self.room.ended_at)
        self.assertFalse(self.room.channel_id.channel_member_ids)

    def _comment(self, text, **extra):
        return self.env["mail.message"].create(
            {
                "model": "discuss.channel",
                "res_id": self.room.channel_id.id,
                "message_type": "comment",
                "subtype_id": self.env.ref("mail.mt_comment").id,
                "body": text,
                **extra,
            }
        )

    def test_history_is_scoped_paginated_and_plain(self):
        first = self._comment("<p>Older quote</p>")
        for i in range(30):
            self._comment(f"New {i}")
        self._comment("Private", is_internal=True)
        self._comment("Note", subtype_id=self.env.ref("mail.mt_note").id)
        self._comment("System", message_type="notification")
        self.assertEqual(self.room._chat(), ([], None))
        self.room._end(self.host)
        recent, cursor = self.room._chat()
        self.assertEqual([row["text"] for row in recent], [f"New {i}" for i in range(30)])
        older, last = self.room._chat(cursor)
        self.assertEqual(older[0]["id"], first.id)
        self.assertEqual(older[0]["text"], "Older quote")
        self.assertFalse(last)
        self.assertFalse(self.room._card(recent).get("ai"))

    def test_recap_is_opt_in_and_rechecks_sources(self):
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        self.room.recap_allowed = False
        self.room._end(self.host)
        self.assertFalse(self.room.recap_pending)
        self.room = self.model._start_room(self.host, "Opted in")
        first = self._comment("Observed")
        follow = self._comment("Please verify")
        self._comment("Private", is_internal=True)
        self.room._end(self.host)
        self.assertTrue(self.room.recap_pending)
        with patch(
            "answers.structured_local_chat", return_value='{"points":["Observed"],"action":"Please verify"}'
        ) as chat:
            self.model._generate_recaps()
            self.assertNotIn("Private", chat.call_args.args[3])
        refs = self.room.recap_refs
        self.assertNotIn("Observed", str(refs))
        self.assertEqual(refs["points"], [first.id])
        card = self.room._card(self.room._chat()[0])
        self.assertTrue(card["ai"])
        self.assertEqual(card["follow"]["id"], follow.id)
        params.set_bool("waveacross.call_recaps", False)
        self.assertFalse(self.room._card(self.room._chat()[0]).get("ai"))
        params.set_bool("waveacross.call_recaps", True)
        first.write({"body": "Updated"})
        self.assertFalse(self.room._card(self.room._chat()[0]).get("ai"))
        follow.unlink()
        self.assertNotIn("Please verify", str(self.room._card(self.room._chat()[0])))
        for result in ['{"points":["Invented"]}', '{"points":["Updated"],"action":"Invented"}', "no json"]:
            self.room._queue_recap()
            with patch("answers.structured_local_chat", return_value=result):
                self.model._generate_recaps()
            self.assertFalse(self.room.recap_refs)
            self.assertFalse(self.room.recap_pending)
        first.unlink()
        self.assertFalse(self.room._card(self.room._chat()[0]))

    def test_cancelled_or_partial_action_cannot_be_suggested(self):
        from ..recap import select_messages

        for last in ("Cancelled", "Please verify " + "x" * 96 + " cancelled"):
            notes = [{"text": "Please verify", "id": 1}, {"text": last, "id": 2}]
            with patch("answers.structured_local_chat", return_value='{"points":["Please verify"]}') as chat:
                refs = select_messages("test", notes)
                self.assertNotIn("action", chat.call_args.args[4]["properties"])
                self.assertIsNone(refs["follow"])

    def test_call_reminder_is_private_and_revocable(self):
        model = self.env["waveacross.followup"].with_user(self.first)
        with self.assertRaises(UserError):
            model._set(self.host, False, "day", call=self.room)
        self.room._end(self.host)
        model._set(self.host, False, "day", call=self.room)
        model._set(self.host, False, "week", call=self.room)
        self.assertEqual(model._mine(self.host).call_id, self.room)
        self.assertFalse(model._mine(self.host, ["topic"]))
        self.assertFalse(model.with_user(self.second)._mine(self.peer))
        with self.assertRaises(AccessError):
            model._set(self.peer, False, "day", call=self.room)
        model._set(self.host, False, "clear", call=self.room)
        self.assertFalse(model._mine(self.host))
        model._set(self.host, False, "hour", call=self.room)
        self.host.with_user(self.first)._transition("leave")
        with self.assertRaises(AccessError):
            model._mine(self.host)
