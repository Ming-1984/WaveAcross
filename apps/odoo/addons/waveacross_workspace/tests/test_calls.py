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
