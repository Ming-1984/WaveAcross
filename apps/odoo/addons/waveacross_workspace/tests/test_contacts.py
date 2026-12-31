from odoo.addons.bus.tests.common import BusCase, BusResult
from odoo.exceptions import AccessError, UserError
from odoo.tests.common import new_test_user

from ..portal import topic_contacts
from .test_verification import TrustedMembers


class TestTopicContacts(TrustedMembers, BusCase):
    def setUp(self):
        super().setUp()
        self.one, self.two = self.members[self.first.id].sudo(), self.members[self.second.id].sudo()
        self.model = self.env["waveacross.contact"]
        self.data = dict(topic="alpha", version=2, current_version=2, title="Test sensors")

    def act(self, member, action, target=0, **changes):
        return self.model.with_user(member.user_id)._respond(member, dict(self.data, **changes), action, target)

    def view(self, member):
        return topic_contacts(self.model.with_user(member.user_id), member, "alpha", 2)

    def invite(self):
        self.act(self.two, "open")
        offer = self.view(self.two)["mine"]
        self.act(self.one, "invite", offer)
        return self.view(self.two)["requests"][0]["id"]

    def test_membership_offer_and_reciprocal_visibility(self):
        self.act(self.two, "open")
        self.act(self.two, "open")
        offer, = self.view(self.one)["offers"]
        with self.assertRaises(AccessError):
            self.model.with_user(self.first).search([])
        with self.assertRaises(AccessError):
            self.model.with_user(self.first)._respond(self.two, self.data, "withdraw", offer["id"])
        for who, action, values in [(self.one, "withdraw", {}), (self.two, "invite", {}),
                                    (self.one, "invite", {"topic": "other"}),
                                    (self.one, "invite", {"current_version": 3}),
                                    (self.one, "invite", {"version": 3, "current_version": 3})]:
            with self.assertRaises(UserError):
                self.act(who, action, offer["id"], **values)
        self.act(self.two, "withdraw", offer["id"])
        self.assertFalse(self.view(self.one)["offers"])
        with self.assertRaises(UserError):
            self.act(self.one, "invite", offer["id"])

    def test_another_member_sees_availability_but_not_the_invitation(self):
        observer = new_test_user(self.env, login="wa-observer", groups="base.group_portal")
        third = self.trust(observer).sudo()
        self.act(self.two, "open")
        offer = self.view(self.two)["mine"]
        self.env.cr.flush()
        parties = [BusResult(user, "waveacross/map_changed", {}) for user in (self.first, self.second)]
        with self.assertBus(parties):
            self.act(self.one, "invite", offer)
        link = self.view(self.two)["requests"][0]["id"]
        with self.assertBus(parties):
            self.act(self.two, "accept", link)
        room = self.act(self.one, "start", link)
        self.assertEqual(len(self.view(third)["offers"]), 1)
        self.assertFalse(self.view(third)["requests"])
        self.assertFalse(self.model.with_user(observer)._visible(third, call=room))
        for member in (self.one, self.two, third):
            origin = room.with_user(member.user_id).sudo()._discussion_origin(member)
            self.assertEqual(origin.id, False if member == third else link)
            items = [{"topic": "alpha", "version": 2}]
            self.model.with_user(member.user_id)._summaries(member, items, include_calls=True)
            self.assertEqual(items[0].get("origins", []), [] if member == third else [{"call": room.id}])
        with self.assertRaises(UserError):
            self.act(third, "close", link)

    def test_closed_invitation_invalidates_an_open_citation_form(self):
        link = self.invite()
        self.act(self.two, "accept", link)
        room = self.act(self.one, "start", link)
        msg = self.env["mail.message"].create(dict(
            model="discuss.channel", res_id=room.channel_id.id, message_type="comment",
            subtype_id=self.env.ref("mail.mt_comment").id, body="Both observatories confirmed the overlap.",
        ))
        self.env.cr.flush()  # Dispatch the channel event before closing it in the next request.
        room._end(self.one)
        params = dict(kind="context", message=msg.id, call=room.id, revision=room._citation(msg.id)["revision"])
        manual = self.env["waveacross.verification"].with_user(self.first)
        with self.assertRaises(UserError):
            manual._decide(self.one, "other", 2, "cite", dict(params, discussion="1"))
        self.act(self.one, "close", link)
        with self.assertRaises(UserError):
            manual._decide(self.one, "alpha", 2, "cite", dict(params, discussion="1"))
        # The Discuss message is still shared. An explicit manual choice remains possible.
        manual._decide(self.one, "alpha", 2, "cite", params)

    def test_offer_pages_keep_the_origin_and_limit_forms(self):
        for index in range(9):
            actor = new_test_user(self.env, login=f"wa-guest-{index}", groups="base.group_portal")
            self.act(self.trust(actor).sudo(), "open")
        model = self.model.with_user(self.first)
        first = topic_contacts(model, self.one, "alpha", 2, meeting="77")
        second = topic_contacts(model, self.one, "alpha", 2, page=2, meeting="77")
        self.assertIn("meeting=77", first["pager"]["page_next"]["url"])
        self.assertEqual(len(first["offers"]), 8)
        self.assertEqual(len(second["offers"]), 1)
        self.assertEqual(len({r["id"] for r in first["offers"] + second["offers"]}), 9)
        self.act(self.one, "invite", second["offers"][0]["id"])
        mixed = self.view(self.one)
        self.assertEqual(len(mixed["requests"]), 1)
        self.assertEqual(len(mixed["offers"]), 7)
        self.assertEqual(mixed["total"], 8)
        own_queue = topic_contacts(model, self.one, "alpha", 2, incoming_only=True)
        self.assertFalse(own_queue["requests"] or own_queue["offers"])
        for offer in first["offers"]:
            self.act(self.one, "invite", offer["id"])
        last, = topic_contacts(model, self.one, "alpha", 2, page=2)["requests"]
        focus = str(last["id"])
        located = topic_contacts(model, self.one, "alpha", 2, invitation=focus)
        self.assertEqual(located["requests"], [last])
        self.assertEqual(located["invitation"], last["id"])
        self.assertFalse(located["invitation_missing"])
        hidden = topic_contacts(self.model.with_user(self.second), self.two, "alpha", 2, invitation=focus)
        self.assertTrue(hidden["invitation_missing"])
        self.assertFalse(hidden["requests"])
        self.act(self.one, "cancel", last["id"])
        self.assertTrue(topic_contacts(model, self.one, "alpha", 2, invitation=focus)["invitation_missing"])

    def test_incoming_list_excludes_resolved_sent_and_other_editions(self):
        target = self.invite()
        model = self.model.with_user(self.second)
        def pending():
            return topic_contacts(model, self.two, "alpha", 2, incoming_only=True)
        result = pending()
        self.assertEqual([r["id"] for r in result["requests"]], [target])
        self.assertFalse(result["offers"] or result["participants"])
        self.assertFalse(topic_contacts(model, self.two, "alpha", 1, incoming_only=True)["requests"])
        self.act(self.two, "accept", target)
        self.assertFalse(pending()["requests"])
        self.assertEqual(self.view(self.two)["requests"][0]["state"], "accepted")

    def test_decline_cancel_and_repeated_request(self):
        self.act(self.one, "open")
        link = self.invite()
        offer = self.view(self.two)["mine"]
        with self.assertRaises(UserError):
            self.act(self.one, "accept", link)
        with self.assertRaises(UserError):
            self.act(self.two, "invite", self.view(self.one)["mine"])
        with self.assertRaises(UserError):
            self.act(self.one, "start", link)
        self.act(self.two, "decline", link)
        self.assertFalse(self.view(self.one)["requests"])
        with self.assertRaises(UserError):
            self.act(self.one, "invite", offer)
        self.act(self.two, "withdraw", offer)
        other = self.invite()
        self.act(self.one, "cancel", other)
        with self.assertRaises(UserError):
            self.act(self.two, "accept", other)

    def test_room_requires_consent_and_does_not_reuse_another_call(self):
        link = self.invite()
        self.act(self.two, "accept", link)
        calls = self.env["waveacross.call"].with_user(self.first)
        another = calls._start_room(self.one, "Unrelated")
        with self.assertRaises(UserError):
            self.act(self.one, "start", link)
        self.env.cr.flush()
        another._end(self.one)
        room = self.act(self.one, "start", link)
        self.assertEqual(room.name, self.data["title"])
        self.assertEqual(self.act(self.two, "start", link), room)
        self.assertEqual(self.view(self.two)["requests"][0]["room"], room.id)
        self.act(self.two, "close", link)
        with self.assertRaises(UserError):
            self.act(self.one, "start", link)
        self.assertFalse(room.ended_at)

    def test_map_counts_and_membership_loss(self):
        self.two.user_id.name = "private@example.org"
        link = self.invite()
        self.assertNotIn("@", str(self.view(self.one)))
        items = [dict(self.data)]
        self.model.with_user(self.second)._summaries(self.two, items)
        self.assertEqual(items[0]["contact"], {"incoming": 1})
        self.act(self.two, "accept", link)
        self.one.with_user(self.owner)._transition("revoke", reason="Left")
        self.assertFalse(self.view(self.two)["requests"])
        self.assertFalse(self.model.sudo().browse(link).exists())
        with self.assertRaises(AccessError):
            self.view(self.one)
