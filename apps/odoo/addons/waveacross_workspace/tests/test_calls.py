from datetime import timedelta
from unittest.mock import patch

from lxml import html

from odoo import fields
from odoo.tests import HttpCase, tagged
from odoo.addons.bus.tests.common import BusCase, BusResult
from odoo.exceptions import AccessError, UserError

from .test_verification import TrustedMembers


class RecapCase(TrustedMembers):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # Leave existing meetings out of the test transaction's cron queue.
        cls.env["waveacross.call"].search([("recap_pending", "=", True)]).write({"recap_pending": False})


class TestCalls(RecapCase, BusCase):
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

    def test_map_invalidations_are_empty_scoped_and_batched(self):
        message = self._comment("First")
        private = self._comment("Internal", is_internal=True)
        self.env.cr.flush()
        audience = [BusResult(user, "waveacross/map_changed", {}) for user in (self.second, self.first)]
        with self.assertBus([]):
            private.write({"body": "Staff only"})
        with self.assertBus(audience):
            message.write({"body": "Corrected"})
            message.write({"body": "Rechecked"})
        with self.assertBus(audience):
            message.unlink()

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

    def test_struck_words_are_history_only(self):
        special = [
            "<p><s>已通过</s> 需复测</p>", "<del>测试成功</del>", "<strike>Retest now</strike>",
            '<p><span style="text-decoration: line-through">Failed</span></p>',
            '<p class="text-decoration-line-through">取消</p>',
            "<p>Did <s><strong>not</strong> yet</s> pass</p>",
        ]
        removed = [self._comment(body) for body in special]
        plain = self._comment("<p>5°C &lt;s&gt; <strong>原文</strong></p>")
        self.room._end(self.host)
        for row in removed:
            self.assertFalse(self.room._citation(row.id))
        notes, _ = self.room._chat()
        self.assertEqual([n["id"] for n in notes], [plain.id])
        self.assertEqual(self.room._citation(plain.id)["text"], notes[0]["text"])
        visible, _ = self.room._chat(history=True)
        self.assertEqual(len(visible), len(special) + 1)
        self.assertEqual(visible[0]["edits"], [(True, "已通过"), (False, " 需复测")])
        self.assertEqual(visible[-2]["edits"], [
            (False, "Did "), (True, "not"), (True, " yet"), (False, " pass")])
        self.assertEqual(self.room._card(visible), self.room._card(notes))
        self.assertFalse(self.room._card(visible[:-1]))

    def test_reviewed_first_edition_uses_live_discuss_receipt(self):
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        self.env.cr.flush()  # Deliver the Discuss membership event before ending the call.
        self.room.recap_allowed = True
        note = self._comment("Bench observation", author_id=self.first.partner_id.id)
        self._comment("Please verify", author_id=self.first.partner_id.id)
        self.room._end(self.host)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1"],"action":"2"}'):
            self.model._generate_recaps()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        self.assertFalse(ledger.with_user(self.first)._proposal(self.host, room=self.room))
        form = reviewer._proposal(self.peer, room=self.room)
        self.assertEqual(form["defaults"]["finding"], "Bench observation")
        self.assertEqual(form["defaults"]["next"], "Please verify")
        values = dict(form, **form["defaults"], confirm_publish="yes")
        with self.assertRaises(UserError):
            reviewer._first(self.peer, dict(values, stamp="changed"))
        topic = reviewer._first(self.peer, values)
        org = self.org.sudo()
        first = ledger._edition(org, topic)
        self.assertEqual(first["evidence"][0]["excerpt"], "Bench observation")
        self.assertEqual(reviewer._published_from_meeting(self.peer, room=self.room)["topic"], topic)
        self.assertNotIn("Bench observation", str(ledger.search([("topic", "=", topic)]).payload))
        self.assertFalse(reviewer._proposal(self.peer, room=self.room))
        with self.assertRaises(UserError):
            reviewer._first(self.peer, dict(values, topic=ledger._new_form()["topic"]))
        params.set_bool("waveacross.call_recaps", False)
        self.assertFalse(self.room._card(self.room._chat()[0]).get("ai"))
        self.assertFalse(ledger._selection(org, self.room, None, self.peer))
        self.assertEqual(ledger._edition(org, topic)["finding"], "Bench observation")
        self.room.recap_allowed = False
        self.assertFalse(reviewer._published_from_meeting(self.peer, room=self.room))
        self.assertNotIn("Bench observation", str(ledger._edition(org, topic)))
        self.room.recap_allowed = True
        note.write({"body": "<p><s>Bench observation</s></p>"})
        self.assertFalse(self.room._citation(note.id))
        self.assertNotIn("Bench observation", str(ledger._edition(org, topic)))
        self.assertNotIn("Bench observation", str(ledger._directory(org, {})))
        note.write({"body": "Correction"})
        view = ledger._edition(org, topic)
        self.assertFalse(view["evidence"][0]["excerpt"])
        self.assertNotIn("Bench observation", str(view))
        self.assertNotIn("Please verify", str(ledger._directory(org, {})))
        self.assertNotIn("Correction", str(view))
        reviewer._remove_shared(self.peer, topic, 1, "withhold",
                                dict(confirm="yes", expected=ledger._stamp(view), slot=0))
        note.write({"body": "Bench observation"})
        self.assertEqual(ledger._edition(org, topic)["evidence"][0]["share_status"], "withheld")
        self.assertNotIn("Bench observation", str(ledger._edition(org, topic)))

    def test_reviewer_can_restore_an_independent_observation_from_this_call_only(self):
        from .. import map_agent

        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        self.env.cr.flush()
        self.room.recap_allowed = True
        lines = ["智利从 03:00 开始。", "夏威夷从 11:00 开始。", "更正：夏威夷从 10:30 开始。"]
        first, _, last = [self._comment(t, author_id=self.first.partner_id.id) for t in lines]
        own = self._comment("我的判断", author_id=self.second.partner_id.id)
        question = self._comment("几点结束？", author_id=self.first.partner_id.id)
        self.room._end(self.host)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["2","3"]}'):
            self.model._generate_recaps()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        form = reviewer._proposal(self.peer, room=self.room)
        self.assertEqual(form["points"], lines[1:])
        self.assertEqual([note["id"] for note in form["other"]], [first.id])
        values = dict(form, **form["defaults"], adopt_1="yes", confirm_publish="yes")
        values["finding"] = ""
        for key in [own.id, question.id, last.id, 0]:
            with self.assertRaises(UserError):
                reviewer._first(self.peer, {**values, f"include_{key}": "yes"})
        values[f"include_{first.id}"] = "yes"
        topic = reviewer._first(self.peer, values)
        org = self.org.sudo()
        view = ledger._edition(org, topic)
        self.assertEqual(view["finding"], "\n".join(lines[::2]))
        self.assertEqual([e["excerpt"] for e in view["evidence"]], lines)
        row = ledger.search([("topic", "=", topic)]).ensure_one()
        self.assertEqual(row.payload["seed_extra"], [first.id])
        self.assertNotIn("03:00", str(row.payload))
        reader = self.peer.with_user(self.second).sudo()
        marker = f"call/{self.room.id}"
        self.assertTrue(map_agent.linked_event(reader, topic, 1, marker))
        self.assertEqual([q["text"] for q in map_agent.tool_result(self.peer, view)["excerpts"]],
                         [lines[0], lines[2], lines[1]])
        first.write({"body": "Edited"})
        changed = ledger._edition(org, topic)
        self.assertIn("待重新核对", changed["finding"])
        self.assertNotIn("03:00", str(map_agent.tool_result(self.peer, changed)))
        self.assertFalse(map_agent.linked_event(reader, topic, 1, marker))

    def test_correction_guides_new_review_without_rewriting_the_two_receipts(self):
        from .. import map_agent

        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        self.env.cr.flush()
        self.room.recap_allowed = True
        texts = ["夏威夷在 11:00 接拍。", "更正，夏威夷在 10:30 接拍。"]
        for line in texts:
            self._comment(line, author_id=self.first.partner_id.id)
        self.room._end(self.host)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["2","1"]}'):
            self.model._generate_recaps()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        org = self.org.sudo()
        form = reviewer._proposal(self.peer, room=self.room)
        self.assertTrue(form["correction"])
        self.assertEqual(form["defaults"]["finding"], "\n".join(texts))
        # Existing editions without a chosen slot still resolve both points.
        previous = ledger._selection(org, self.room, None, slots=[True, True])
        self.assertEqual(previous["defaults"]["finding"], "\n".join(texts))
        values = dict(form, **form["defaults"], confirm_publish="yes")
        for stale in (values, dict(values, finding=texts[1]), dict(values, adopt_2="yes")):
            with self.assertRaisesRegex(UserError, "更正"):
                reviewer._first(self.peer, stale)
        topic = reviewer._first(self.peer, dict(values, adopt_1="yes", finding=""))
        current = ledger._edition(org, topic)
        self.assertEqual(current["finding"], texts[1])
        self.assertEqual([e["excerpt"] for e in current["evidence"]], texts)
        excerpts = map_agent.tool_result(self.peer, current)["excerpts"]
        self.assertEqual([q["label"] for q in excerpts], ["首版依据", "首版背景"])
        self.assertEqual([q["text"] for q in excerpts], texts[::-1])
        self.assertEqual(map_agent.tool_result(self.peer, current, limit=1)["excerpts"], excerpts[:1])
        reviewer._remove_shared(self.peer, topic, 1, "withhold",
                                dict(slot=1, expected=ledger._stamp(current), confirm="yes"))
        changed = ledger._edition(org, topic)
        self.assertIn("待重新核对", changed["finding"])
        result = map_agent.tool_result(self.peer, changed)
        self.assertNotIn(texts[1], str(result))
        self.assertEqual([q["label"] for q in result["excerpts"]], ["首版背景"])

    def test_two_observations_have_independent_receipts_and_one_map_origin(self):
        from .. import map_agent

        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        self.env.cr.flush()
        self.room.recap_allowed = True
        texts = ["A1 深圳 25°C 运行八小时", "A1 柏林 5°C 只运行四小时"]
        messages = [self._comment(text, author_id=self.first.partner_id.id) for text in texts]
        self.room._end(self.host)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["2","1"]}'):
            self.model._generate_recaps()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        org = self.org.sudo()
        form = reviewer._proposal(self.peer, room=self.room)
        values = dict(form, **form["defaults"], confirm_publish="yes")
        self.assertEqual(values["finding"], "\n".join(texts))
        topic = reviewer._first(self.peer, values)
        current = ledger._edition(org, topic)
        self.assertEqual([e["excerpt"] for e in current["evidence"]], texts)
        for msg, entry in zip(messages, current["evidence"]):
            self.assertEqual(entry["href"], self.room._citation(msg.id)["href"])

        def origins():
            cards = ledger._directory(org, {})["items"]
            self.env["waveacross.verification"].with_user(self.second)._map_origins(self.peer, cards)
            return cards[0].get("origins", [])

        self.assertEqual(origins(), [{"call": self.room.id}])
        key = map_agent.reference(self.peer, "test", current)
        self.assertEqual([e["text"] for e in map_agent.tool_result(self.peer, current)["excerpts"]], texts)
        stale = dict(slot=1, expected=ledger._stamp(current), confirm="yes")
        reviewer._remove_shared(self.peer, topic, 1, "withhold", stale)
        with self.assertRaises(UserError):
            reviewer._remove_shared(self.peer, topic, 1, "withhold", dict(stale, slot=0))
        partial = ledger._edition(org, topic)
        self.assertIn("待重新核对", partial["finding"])
        self.assertNotIn(texts[1], str(partial))
        self.assertFalse(map_agent.current_finding(self.peer, "test", key, evidence=True))
        self.assertEqual([e["text"] for e in map_agent.tool_result(self.peer, partial)["excerpts"]], texts[:1])
        self.assertEqual(origins(), [{"call": self.room.id}])
        reviewer._remove_shared(self.peer, topic, 1, "withhold",
                                dict(slot=0, expected=ledger._stamp(partial), confirm="yes"))
        hidden = ledger._edition(org, topic)
        self.assertEqual([e["share_status"] for e in hidden["evidence"]], ["withheld", "withheld"])
        self.assertFalse(origins())
        self.assertFalse(map_agent.tool_result(self.peer, hidden)["excerpts"])
        self.assertEqual(len(self.room._chat()[0]), 2)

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
            "waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1"],"action":"2"}'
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
        for result in ['{"points":["Invented"]}', '{"points":["1"],"action":"2"}', "no json"]:
            self.room._queue_recap()
            with patch("waveacross_runtime.inference.structured_local_chat", return_value=result):
                self.model._generate_recaps()
            self.assertFalse(self.room.recap_refs)
            self.assertFalse(self.room.recap_pending)
        first.unlink()
        self.assertFalse(self.room._card(self.room._chat()[0]))

    def _queue_meeting(self, title):
        self.room = self.model._start_room(self.host, title)
        note = self._comment(title)
        self.room._end(self.host)
        self.assertTrue(self.room.recap_pending)
        return self.room, note

    def test_threaded_completion_uses_original_request_and_invalidates_old_review(self):
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        self.room.recap_allowed = True
        first = self._comment("Please check the cable.")
        second = self._comment("Please send the images.")
        answer = self._comment("Done.", parent_id=first.id)
        self.env.cr.flush()
        self.room._end(self.host)
        reviewer = self.env["waveacross.publication"].with_user(self.second)
        with patch("waveacross_runtime.inference.structured_local_chat", side_effect=[
            '{"points":["3"],"action":"2"}', '{"points":["3"],"action":"1"}',
            '{"action":"1"}',
        ]) as model:
            self.model._generate_recaps()
            self.assertEqual(model.call_args.args[4]["properties"]["action"]["enum"], ["2", "0"])
            notes = self.room._chat()[0]
            original = self.room._citation(answer.id)
            self.assertEqual(self.room._selected_notes(notes)["points"][0]["reply"]["id"], first.id)
            self.assertEqual(self.room._map_card(preview=True)["action"], "Please send the images.")
            form = reviewer._proposal(self.peer, room=self.room)
            answer.parent_id = second
            self.assertTrue(self.room.recap_pending)
            self.assertIsNone(self.room._selected_notes(notes))
            self.model._generate_recaps()
            self.assertEqual(model.call_args.args[4]["properties"]["action"]["enum"], ["1", "0"])
            self.assertNotEqual(reviewer._proposal(self.peer, room=self.room)["stamp"], form["stamp"])
            self.assertEqual(self.room._citation(answer.id), original)
            self.assertEqual(self.room._selected_notes(notes)["points"][0]["reply"]["id"], second.id)
            second.unlink()
            self.model._generate_recaps()
            self.assertEqual(self.room.recap_refs["replies"], {str(answer.id): False})
            self.assertEqual(self.room._map_card(preview=True)["action"], "Please check the cable.")
            current = self.room._chat()[0]
            self.assertNotIn("Done.", model.call_args.args[3])
            self.assertFalse(self.room._selected_notes(current)["points"])
            # Legacy receipts still resolve the same source without adding a parent.
            self.room.recap_refs = {k: v for k, v in self.room.recap_refs.items() if k != "replies"}
            self.assertEqual(self.room._selected_notes(current)["follow"]["id"], first.id)

    def test_reply_does_not_imply_completion(self):
        from ..recap import message_choices

        cases = [
            ("请分享彗星原图。", ["并未取消。", "不能取消。", "如果已完成，请告诉我。", "电池已完成充电。"],
             ["已完成。", "已发送。", "这项已取消。"]),
            ("Please share the raw images.", ["Not done yet.", "Don't cancel.", "We have not cancelled it.",
             "It should be ready tomorrow.", "If it's done, let us know.", "Calibration is done."],
             ["Done.", "It is done.", "Cancelled."]),
        ]
        for request, open_replies, closed_replies in cases:
            for reply in open_replies + closed_replies:
                with self.subTest(reply=reply):
                    notes = [{"id": 12, "text": request}, {"id": 35, "text": "Please check the mount."},
                             {"id": 47, "text": reply}]
                    expected = ["2", "1"] if reply in open_replies else ["2"]
                    self.assertEqual(message_choices(notes, replies={"47": 12})[1], expected)
                    # A later bare response only settles the second request.
                    notes.append({"id": 79, "text": "Done."})
                    self.assertEqual(message_choices(notes, replies={"47": 12})[1], expected[1:])

    def test_selector_receives_only_eligible_reply_ordinals(self):
        from ..recap import select_messages

        notes = [{"id": 91311, "text": "Please review the photos."},
                 {"id": 91312, "text": "Please share the originals."},
                 {"id": 91313, "text": "Not done yet."},
                 {"id": 91314, "text": "Done."}]
        with patch("waveacross_runtime.inference.structured_local_chat",
                   return_value='{"points":[],"action":"2"}') as chat:
            result = select_messages("test", notes, replies={"91313": 91312, "91314": 91311})
            self.assertEqual(result["follow"], 91312)
            instruction = chat.call_args.args[2]
            self.assertIn("第 3 行是对第 2 行的回复", instruction)
            self.assertNotIn("第 4 行是对", instruction)
            self.assertNotIn("9131", str(chat.call_args))
            self.assertNotIn("review the photos", str(chat.call_args))
            select_messages("test", notes, replies={"91313": False, "91314": 91311})
            self.assertNotIn("行的回复", chat.call_args.args[2])

    def test_expected_completion_is_not_an_observation(self):
        from ..recap import message_choices

        for answer in ["如果已完成，请告诉我。", "预计明天已完成。", "If it's done, let us know.",
                       "It should be ready tomorrow."]:
            notes = [{"id": 4, "text": "Please send the final frame."}, {"id": 7, "text": answer}]
            for replies in (None, {"7": 4}):
                with self.subTest(answer=answer, replies=replies):
                    facts, pending = message_choices(notes, replies=replies)
                    self.assertEqual(pending, ["1"])
                    self.assertNotIn("2", facts)

    def test_map_recap_keeps_requested_share_but_not_a_question(self):
        from ..recap import message_choices

        lines = ["请确认交接时间。", "请分享彗星原图。", "已完成。", "请问可以分享吗？", "请勿分享原图。"]
        notes = [dict(id=i, text=t) for i, t in enumerate(lines, 1)]
        self.assertEqual(message_choices(notes[:4], replies={"3": 1})[1], ["2"])
        self.assertFalse(message_choices(notes[3:])[1])

    def test_private_reply_target_is_not_a_fallback_or_a_source(self):
        from ..recap import message_choices

        private = self._comment("Private", is_internal=True)
        self._comment("请安排下次会议。")
        self._comment("请发送相关图片。")
        answer = self._comment("已完成。", parent_id=private.id)
        self.env.cr.flush()
        self.room._end(self.host)
        notes = self.room._chat()[0]
        links = self.room._reply_links(notes)
        self.assertEqual(links, {str(answer.id): False})
        self.assertEqual(message_choices(notes, replies=links)[1], ["2", "1"])
        for index, expected in [(0, ["2"]), (1, ["1"])]:
            links[str(answer.id)] = notes[index]["id"]
            self.assertEqual(message_choices(notes, replies=links)[1], expected)

    def test_review_requests_links_only_current_chat_and_explicit_answers(self):
        from ..recap import review_requests

        self.env["ir.config_parameter"].set_str("waveacross.summary_model", "test")
        self.env["ir.config_parameter"].set_bool("waveacross.call_recaps", True)
        self.room.recap_allowed = True
        first = self._comment("Please share the images.")
        self._comment("Please check the instrument.")
        closed = self._comment("Please review the log.")
        self._comment("Done.", parent_id=closed.id)
        self._comment("Internal", parent_id=first.id, is_internal=True)
        response = self._comment("Not yet.", parent_id=first.id)
        self.env.cr.flush()
        self.room._end(self.host)
        with patch("waveacross_runtime.inference.structured_local_chat",
                   return_value='{"points":[],"action":"2"}'):
            self.model._generate_recaps()
        self.assertNotIn("requestCount", self.room._map_card())
        self.assertEqual(self.room._map_card(preview=True)["requestCount"], 2)
        notes = self.room._chat()[0]
        rows = review_requests(notes, self.room.recap_refs, self.room._original_href)
        self.assertEqual([row["suggested"] for row in rows], [False, True])
        self.assertEqual(rows[0]["text"], "Please share the images.")
        self.assertEqual(len(rows[0]["answers"]), 1)
        self.assertIn(f"/cite/{response.id}?", rows[0]["answers"][0]["href"])
        self.assertIn("&reply=" + self.room._citation(first.id)["revision"], rows[0]["answers"][0]["href"])
        self.assertNotIn("Internal", str(rows))
        self.assertFalse(rows[1]["answers"])
        first.body = "Edited"
        self.assertFalse(self.room._map_card(preview=True))

    def test_request_reminders_are_separate_from_the_room_and_other_readers(self):
        self.env["ir.config_parameter"].set_str("waveacross.summary_model", "test")
        self.env["ir.config_parameter"].set_bool("waveacross.call_recaps", True)
        self.room.recap_allowed = True
        first = self._comment("Please share the images.")
        second = self._comment("Please check the instrument.")
        self.env.cr.flush()
        self.room._end(self.host)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"action":"2"}'):
            self.model._generate_recaps()
        a, b = [r["key"] for r in self.room._request_rows()]
        reminders = self.env["waveacross.followup"].with_user(self.first)
        other = reminders.with_user(self.second)

        def save(key, action):
            reminders._set(self.host, False, action, call=self.room, request_key=key)

        save("all", "hour")
        save(a, "day")
        save(b, "week")
        self.assertFalse(other._mine(self.peer))
        other._set(self.peer, False, "day", call=self.room, request_key=a)
        self.assertEqual(len(reminders._mine(self.host)), 3)
        self.assertEqual(reminders._mine(self.host, calls=True).request_key, "all")
        later = reminders._mine(self.host, calls=True, request_key=b)
        deadline = later.due
        save(a, "hour")
        save("all", "clear")
        self.assertEqual(len(reminders._mine(self.host)), 2)
        self.assertEqual(later.due, deadline)
        first.body = "Edited"
        self.assertFalse(other._mine(self.peer))
        self.assertEqual(reminders._mine(self.host), later)
        with self.assertRaises(UserError):
            save(a, "week")
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":[],"action":"2"}'):
            self.model._generate_recaps()
        rows = reminders._review(self.host, self.room._request_rows(), calls=self.room.ids)
        self.assertEqual([r["key"] for r in rows], [b])
        second.unlink()
        self.assertFalse(reminders._mine(self.host))

    def test_deleted_parent_before_first_recap(self):
        from ..recap import message_choices

        self.room.recap_allowed = True
        parent = self._comment("Please check the clock.")
        target = self._comment("Please share the images.")
        answer = self._comment("Done.", parent_id=parent.id)
        self.env.cr.flush()
        parent.unlink()
        self.room._end(self.host)
        self.assertFalse(self.room.recap_refs)
        self.assertFalse(answer.parent_id)
        notes = self.room._chat()[0]
        links = self.room._reply_links(notes)
        self.assertEqual(message_choices(notes, replies=links), ({"1": notes[0]["text"]}, ["1"]))
        self.assertEqual(links, {str(answer.id): False})
        answer.parent_id = target.id
        self.assertEqual(self.room._reply_links(notes), {str(answer.id): target.id})
        self.assertFalse(message_choices(notes, replies=self.room._reply_links(notes))[1])
        answer.unlink()
        self.env.invalidate_all()
        self.assertFalse(self.room.sudo().detached_reply_ids)

    def test_detached_reply_ignores_hidden_parent_and_batch_removal(self):
        from ..recap import select_messages

        self.room.recap_allowed = True
        hidden = self._comment("Private request", is_internal=True)
        self._comment("请分享图片。")
        answer = self._comment("已完成。", parent_id=hidden.id)
        deleted = self._comment("已取消。", parent_id=hidden.id)
        detached = self._comment("Done.", parent_id=hidden.id)
        detached.parent_id = False
        (hidden | deleted).unlink()
        self.room._end(self.host)
        self.assertEqual(set(self.room.sudo().detached_reply_ids.ids), {answer.id, detached.id})
        notes = self.room._chat()[0]
        self.assertEqual(self.room._reply_links(notes), {str(answer.id): False, str(detached.id): False})
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"action":"1"}') as chat:
            selection = select_messages("test", notes, replies=self.room._reply_links(notes))
            self.assertEqual(selection["follow"], notes[0]["id"])
            self.assertEqual(chat.call_args.args[4]["required"], ["action"])
            self.assertNotIn("Private request", str(chat.call_args))

    def test_completed_request_and_next_step_share_a_line(self):
        from ..recap import message_choices

        pairs = [
            ("请发送日志。", "请分享影像。日志已完成。"),
            ("Please send the log.", "Please share the images. The log is ready."),
            ("请发送日志。", "日志已完成。请分享影像。"),
            ("Please send the log.", "The log is ready. Please share the images."),
        ]
        for ask, answer in pairs:
            notes = [{"id": 11, "text": ask}, {"id": 28, "text": answer}]
            for links in (None, {"28": 11}):
                with self.subTest(answer=answer, links=links):
                    self.assertEqual(message_choices(notes, replies=links), ({"2": answer}, ["2"]))
        for answer in ["Please share the images. The log is not ready.", "Please share the images. Done.",
                       "Please share the images. The images are ready."]:
            notes[1]["text"] = answer
            self.assertEqual(message_choices(notes, replies={"28": 11})[1], ["1"])

    def test_corrected_recap_replaces_map_action_but_not_a_review(self):
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        self.room.recap_allowed = True
        observation = self._comment("First exposure at 11:00", author_id=self.first.partner_id.id)
        task = self._comment("Please check the gap")
        private = self._comment("Unshared", is_internal=True)
        self.env.cr.flush()
        self.room._end(self.host)
        reviewer = self.env["waveacross.publication"].with_user(self.second)
        with patch("waveacross_runtime.inference.structured_local_chat", side_effect=[
            '{"points":["1"],"action":"2"}', '{"points":["1"]}', '{"points":["1"]}',
        ]) as model:
            self.model._generate_recaps()
            form = reviewer._proposal(self.peer, room=self.room)
            before = self.room._map_card(preview=True)
            self.assertEqual(before["action"], "Please check the gap")
            private.body = "Still private"
            self.assertFalse(self.room.recap_pending)
            observation.body = "Correction: first exposure at 10:30"
            task.unlink()
            self.assertTrue(self.room.recap_pending)
            self.assertFalse(self.room._map_card(preview=True))
            self.assertFalse(reviewer._proposal(self.peer, room=self.room))
            self.model._generate_recaps()
            after = self.room._map_card(preview=True)
            self.assertNotEqual(before["version"], after["version"])
            self.assertFalse(after["action"])
            self.assertFalse(self.room.has_recap_action)
            self.assertIn("10:30", after["points"][0])
            self.assertNotIn("private", model.call_args.args[3])
            self.assertNotIn("11:00", model.call_args.args[3])
            self.assertNotIn("gap", model.call_args.args[3])
            with self.assertRaises(UserError):
                reviewer._first(self.peer, dict(form, **form["defaults"], confirm_publish="yes"))
            proposal = reviewer._proposal(self.peer, room=self.room)
            topic = reviewer._first(self.peer, dict(proposal, **proposal["defaults"], confirm_publish="yes"))
            observation.body = "Final time 10:20"
            self.model._generate_recaps()
            self.assertIn("10:20", self.room._map_card(preview=True)["points"][0])
            ledger = self.env["waveacross.publication"]._edition(self.org, topic)
            self.assertEqual(ledger["version"], 1)
            self.assertNotIn("10:30", str(ledger))
            self.assertNotIn("10:20", str(ledger))
            observation.is_internal = True
            self.assertTrue(self.room.recap_pending)
            self.model._generate_recaps()
            self.assertEqual(model.call_count, 3)
            self.assertFalse(self.room.recap_pending or self.room.recap_refs)

    def test_recap_refresh_ignores_unseen_history_and_respects_opt_out(self):
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        self.room.recap_allowed = True
        older = self._comment("Older observation")
        for i in range(30):
            recent = self._comment(f"Measurement {i}")
        self.room._end(self.host)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["30"]}') as model:
            self.model._generate_recaps()
            older.body = "Correction outside the input window"
            self.assertFalse(self.room.recap_pending)
            recent.body = "Mistake"
            recent.body = "Measurement 29"
            self.model._generate_recaps()
            model.assert_called_once()
            self.assertTrue(self.room._map_card(preview=True))
            params.set_bool("waveacross.call_recaps", False)
            recent.body = "Correction after opt-out"
            self.assertFalse(self.room.recap_pending)
            params.set_bool("waveacross.call_recaps", True)
            self.room.recap_allowed = False
            recent.unlink()
            self.assertFalse(self.room.recap_pending)
            self.model._generate_recaps()
            model.assert_called_once()

    def test_retry_yields_to_other_meetings_and_rereads_discuss(self):
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        self.room.recap_allowed = False
        self.room._end(self.host)
        first, note = self._queue_meeting("Before")
        second, _ = self._queue_meeting("Another")
        with patch("waveacross_runtime.inference.structured_local_chat", side_effect=TimeoutError):
            self.model._generate_recaps()
        self.assertTrue(first.recap_pending)
        self.assertTrue(first._card(first._chat()[0])["retrying"])
        self.assertGreater(first.recap_retry_at, fields.Datetime.now())
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1"]}') as model:
            self.model._generate_recaps()
            self.assertTrue(second.recap_refs)
            self.model._generate_recaps()
            model.assert_called_once()
            note.write({"body": "Corrected"})
            first.recap_retry_at = fields.Datetime.now()
            self.model._generate_recaps()
            self.assertIn("Corrected", model.call_args.args[3])
            self.assertNotIn("Before", model.call_args.args[3])
        self.assertFalse(first.recap_pending or first.recap_retry_at)
        self.assertTrue(first._card(first._chat()[0])["ai"])

    def test_retry_stops_after_second_failure_or_permission_change(self):
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        self.room.recap_allowed = False
        self.room._end(self.host)
        room, note = self._queue_meeting("Failed")
        with patch("waveacross_runtime.inference.structured_local_chat", side_effect=ConnectionError) as model:
            for _ in range(2):
                self.model._generate_recaps()
                self.assertTrue(room.recap_retry_at)
                room.recap_retry_at = fields.Datetime.now()
                self.model._generate_recaps()
                self.assertFalse(room.recap_pending or room.recap_retry_at or room.recap_refs)
                room._queue_recap()
            self.assertEqual(model.call_count, 4)
            self.model._generate_recaps()
            room.recap_retry_at = fields.Datetime.now()
            params.set_bool("waveacross.call_recaps", False)
            self.model._generate_recaps()
            self.assertEqual(model.call_count, 5)
            self.assertFalse(room.recap_pending or room.recap_retry_at)
            params.set_bool("waveacross.call_recaps", True)
            room._queue_recap()
            self.model._generate_recaps()
            note.unlink()
            room.recap_retry_at = fields.Datetime.now()
            self.model._generate_recaps()
            self.assertEqual(model.call_count, 6)
            self.assertFalse(room.recap_pending or room.recap_retry_at or room.recap_refs)

    def test_map_cards_advance_past_edited_calls(self):
        from ..verification import revision

        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        self.env.cr.flush()
        self.room._end(self.host)
        rooms = []
        for i in range(9):
            self.room = self.model._start_room(self.host, f"Review {i}")
            msg = self._comment("Please verify")
            self.env.cr.flush()
            self.room._end(self.host)
            self.room.recap_refs = {"revision": revision(self.room._chat()[0]), "follow": msg.id, "points": []}
            rooms.append(self.room.id)
            if i:
                msg.body = "Cancelled"
        page = self.model._map_cards(self.org, 0, 0)
        self.assertEqual(page, {"items": [], "next": rooms[1]})
        last = self.model._map_cards(self.org, 0, page["next"])
        self.assertEqual([card["id"] for card in last["items"]], rooms[:1])
        self.assertFalse(last["next"])
        params.set_bool("waveacross.call_recaps", False)
        self.assertFalse(self.model._map_cards(self.org, rooms[0], 0)["items"])

    def test_selection_uses_local_line_numbers_and_preserves_source_identity(self):
        from ..recap import select_messages

        notes = [{"id": "private-1", "text": "A1 在 25°C 运行八小时"},
                 {"id": "private-2", "text": "A1 在 5°C 只运行四小时"},
                 {"id": "private-3", "text": "A1 在 25°C 运行八小时"},
                 {"id": "private-4", "text": "Please verify the load"}]
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["3","2"],"action":"4"}') as chat:
            refs = select_messages("test", notes)
            self.assertNotIn("private-", str(chat.call_args))
            self.assertEqual(refs["points"], ["private-2", "private-3"])
            self.assertEqual(refs["follow"], "private-4")
        for raw in ('{"points":["1"],"action":"4"}', '{"points":["4"],"action":"2"}',
                    '{"points":["-1"],"action":"4"}', '{"points":[true],"action":"4"}',
                    '{"points":["3"],"action":null}', '{"points":["2"]}', '[]'):
            with patch("waveacross_runtime.inference.structured_local_chat", return_value=raw), self.assertRaises(ValueError):
                select_messages("test", notes)

    def test_latest_explicit_correction_joins_earlier_picks_for_review(self):
        from ..recap import select_messages

        def picks(*texts, answer='{"points":["1"]}'):
            notes = [dict(id=i, text=line) for i, line in enumerate(texts, 1)]
            with patch("waveacross_runtime.inference.structured_local_chat", return_value=answer):
                return select_messages("test", notes)["points"]

        original, corrected = "夏威夷在 11:00 接拍。", "更正，夏威夷在 10:30 接拍。"
        self.assertEqual(picks(original, "文件 8", corrected), [1, 3])
        self.assertEqual(picks(original, corrected, answer='{"points":[]}'), [])
        self.assertEqual(picks(original, corrected, answer='{"points":["2"]}'), [2])
        self.assertEqual(picks(original, "另一组已完成。", corrected), [1, 3])
        self.assertEqual(picks(original, "另一组已完成。", corrected, answer='{"points":["1","2"]}'), [1, 2, 3])
        self.assertEqual(picks(original, corrected, "更正：最新时间是 10:15。", answer='{"points":["1","2"]}'), [1, 2, 3])
        self.assertEqual(picks(original, "更正，改成 10:30 吗？"), [1])
        self.assertEqual(picks(original, "更正记录已经提交。"), [1])
        self.assertEqual(picks(original, "另一站在 11:30 开始。"), [1])

    def test_bare_labels_do_not_compete_with_measurements_or_actions(self):
        from ..recap import select_messages

        labels = ["Frame 19", "影像样本 20", "附件 A12", "clip_14.mp4"]
        notes = [{"id": n, "text": line} for n, line in enumerate(labels)]
        with patch("waveacross_runtime.inference.structured_local_chat") as model:
            self.assertEqual(select_messages("test", notes)["points"], [])
            model.assert_not_called()

        notes.extend([
            {"id": 4, "text": "样本 3 在 5°C 下失败"},
            {"id": 5, "text": "Frame 19 was blank."},
            {"id": 6, "text": "请复核测试结果。"},
        ])
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["5","6"],"action":"7"}') as model:
            refs = select_messages("test", notes)
            self.assertEqual(refs["points"], [4, 5])
            self.assertEqual(refs["follow"], 6)
            self.assertNotIn("影像样本 20", model.call_args.args[3])
            self.assertEqual(model.call_args.args[4]["properties"]["points"]["items"]["enum"], ["6", "5"])
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["2"],"action":"7"}'), self.assertRaises(ValueError):
            select_messages("test", notes)

    def test_relay_keeps_chat_ids_when_filtering_a_numbered_upload(self):
        from ..recap import select_messages

        notes = [{"id": i, "text": f"影像样本 {i}"} for i in range(2, 30)]
        notes.extend([{"id": 30, "text": "智利观测站已经记录了八小时。"},
                      {"id": 31, "text": "请夏威夷团队确认接力时间。"}])
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["29"],"action":"30"}') as chat:
            refs = select_messages("test", notes)
            self.assertNotIn("影像样本", chat.call_args.args[3])
            self.assertEqual(refs["points"], [30])
            self.assertEqual(refs["follow"], 31)

        with patch("waveacross_runtime.inference.structured_local_chat") as chat:
            self.assertFalse(select_messages("test", [{"id": 1, "text": "时间确定了吗？"}])["points"])
            chat.assert_not_called()

    def test_no_finding_keeps_chat_without_a_card_or_retry(self):
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        self.room.recap_allowed = True
        self._comment("Thanks")
        self.room._end(self.host)
        room = self.room
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":[]}') as chat:
            self.model._generate_recaps()
        schema = chat.call_args.args[4]["properties"]["points"]
        self.assertEqual(schema["minItems"], 0)
        self.assertFalse(room.recap_pending)
        self.assertFalse(room.recap_retry_at)
        notes, _ = room._chat()
        self.assertTrue(notes)
        self.assertFalse(room._card(notes))
        self.assertFalse(room._map_card(preview=True))
        self.assertFalse(self.env["waveacross.publication"].with_user(self.second)._proposal(self.peer, room=room))

    def test_conflicting_endings_cannot_share_a_source_reference(self):
        from ..recap import select_messages

        prefix = "A1 25°C " * 12
        notes = [{"id": 1, "text": prefix + "通过"}, {"id": 2, "text": prefix + "未通过"}]
        with patch("waveacross_runtime.inference.structured_local_chat") as chat, self.assertRaises(ValueError):
            select_messages("test", notes)
        chat.assert_not_called()

    def test_open_requests_use_their_own_completion_and_keep_local_line_numbers(self):
        from ..recap import message_choices

        cases = [
            (["请提交观测表。", "电池已完成充电。"], ["1"]),
            (["Please verify the alignment.", "The repair is done."], ["1"]),
            (["请安排观测。", "请整理原图。", "已完成。"], ["1"]),
            (["请确认电源。", "请准备展台。", "展台已经准备好了。"], ["1"]),
            (["Please check the card.", "Car ready."], ["1"]),
            (["请提交日志。", "请核对数据。", "日志已提交。"], ["2"]),
            (["Please check the report.", "Please send the notes.", "Report completed."], ["2"]),
            (["Please prepare the map.", "Map done. Please review the key."], ["2"]),
            (["请整理资料。", "整理已完成，请复核原文。"], ["2"]),
            (["Please check the file.", "Done.", "Please submit the data.", "Done."], []),
            (["我会在周一提交报告。"], ["1"]),
            (["I’ll send the results tomorrow."], ["1"]),
            (["请发送访谈原文。", "请不要发送访谈原文。"], []),
            (["Please send the images.", "Never send the images."], []),
            (["Please do not publish the data."], []),
            (["请勿联系观测站。"], []),
            (["If time permits, please verify the result."], []),
            (["请复测", "请复测"], ["2"]),
        ]
        for lines, expected in cases:
            with self.subTest(lines=lines):
                rows, actions = message_choices([{"text": line} for line in lines])
                self.assertEqual(actions, expected)
                for key in actions:
                    self.assertEqual(rows[key], lines[int(key) - 1])

    def test_selector_can_decline_an_action_without_discarding_the_finding(self):
        from ..recap import select_messages

        notes = [{"text": "The images arrived.", "id": 701},
                 {"text": "Please check the weather", "id": 702}]
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1"],"action":"0"}') as chat:
            refs = select_messages("test", notes)
            self.assertEqual(refs["points"], [701])
            self.assertIsNone(refs["follow"])
            schema = chat.call_args.args[4]["properties"]
            self.assertEqual(schema["action"]["enum"], ["2", "0"])
            self.assertEqual(schema["points"]["items"]["enum"], ["1"])
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"action":"0"}'):
            self.assertIsNone(select_messages("test", notes[1:])["follow"])
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1"],"action":"1"}'):
            with self.assertRaises(ValueError):
                select_messages("test", notes)

    def test_cancelled_or_partial_action_cannot_be_suggested(self):
        from ..recap import select_messages

        for last in ("Cancelled", "Please verify " + "x" * 96 + " cancelled", "已完成", "无需再提交", "Completed"):
            notes = [{"text": "Please verify", "id": 1}, {"text": last, "id": 2}]
            with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["2"]}') as chat:
                refs = select_messages("test", notes)
                self.assertNotIn("action", chat.call_args.args[4]["properties"])
                self.assertIsNone(refs["follow"])
                self.assertEqual(refs["points"], [2])
            with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1"]}'), self.assertRaises(ValueError):
                select_messages("test", notes)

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

    def test_evidence_scope_and_live_review(self):
        manual = self.env["waveacross.verification"].with_user(self.first)
        review = manual.with_user(self.second)
        msg = self._comment("Result at 5 C")
        private = self._comment("Private", is_internal=True)
        for i in range(30):
            self._comment(f"Further discussion {i}")
        self.assertFalse(self.room._citation(msg.id))
        self.env.cr.flush()  # Deliver the new channel event before closing the room.
        self.room._end(self.host)
        quote = self.room._citation(msg.id)
        self.assertEqual(quote["href"], f"/my/waveacross/calls/{self.room.id}/cite/{msg.id}?original={quote['revision']}")
        self.assertFalse(self.room._citation(private.id))
        params = {"kind": "challenge", "message": msg.id, "call": self.room.id, "revision": quote["revision"]}
        for broken in ({"kind": "arbitrary"}, {"message": private.id}, {"revision": "stale"}):
            with self.assertRaises(UserError):
                manual._decide(self.host, "trial", 2, "cite", {**params, **broken})
        manual._decide(self.host, "trial", 2, "claim", {})
        manual._decide(self.host, "trial", 2, "submit", {"report": "Manual", "locator": "Notes"})
        for _ in range(2):
            manual._decide(self.host, "trial", 2, "cite", params)
        rows = review._for_version(self.peer, "trial", 2)
        self.assertEqual(len(rows), 2)
        row = next(r for r in rows if r["citation"])
        self.assertEqual(row["quote"]["text"], "Result at 5 C")
        self.assertEqual(row["report"], "反例")
        self.assertFalse(row["locator"])
        self.assertTrue(row["reviewable"])
        decision = {"record_id": row["id"], "note": "Verified", "revision": quote["revision"], "category": "反例"}
        msg.write({"body": "Revised"})
        with self.assertRaises(UserError):
            review._decide(self.peer, "trial", 2, "accept", decision)
        with self.assertRaises(UserError):
            manual._decide(self.host, "trial", 2, "cite", params)
        params["revision"] = self.room._citation(msg.id)["revision"]
        manual._decide(self.host, "trial", 2, "cite", params)
        with self.assertRaises(UserError):
            review._decide(self.peer, "trial", 2, "accept", decision)
        decision["revision"] = params["revision"]
        review._decide(self.peer, "trial", 2, "return", decision)
        manual._decide(self.host, "trial", 2, "cite", {**params, "kind": "context"})
        with self.assertRaises(UserError):
            review._decide(self.peer, "trial", 2, "accept", decision)
        decision["category"] = "补充材料"
        review._decide(self.peer, "trial", 2, "accept", decision)
        accepted = next(r for r in manual._for_version(self.host, "trial", 2) if r["citation"])
        self.assertEqual(accepted["state"], "accepted")
        self.assertEqual(accepted["quote"]["text"], "Revised")
        items = [{"topic": "trial", "version": 2}]
        manual._map_origins(self.host, items)
        self.assertEqual(items[0].pop("origins"), [{"call": self.room.id}])
        msg.write({"body": "<p><del>Revised</del></p>"})
        manual._map_origins(self.host, items)
        self.assertNotIn("origins", items[0])
        from .. import map_agent
        self.assertFalse(map_agent.tool_result(self.host, items[0])["excerpts"])
        msg.unlink()
        manual._map_origins(self.host, items)
        self.assertNotIn("origins", items[0])
        stale = next(r for r in manual._for_version(self.host, "trial", 2) if r["citation"])
        self.assertTrue(stale["stale"])
        self.assertFalse(stale["quote"] or stale["report"] or stale["note"])
        self.host.with_user(self.first)._transition("leave")
        with self.assertRaises(AccessError):
            manual._for_version(self.host, "trial", 2)

    def test_multicall_evidence_and_withdrawal(self):
        submitter = self.env["waveacross.verification"].with_user(self.second)
        for i in range(2):
            self.room = self.model._start_room(self.host, f"Review {i}")
            msg = self._comment(f"Evidence {i}")
            self.env.cr.flush()
            self.room._end(self.host)
            params = {
                "kind": "context",
                "message": msg.id,
                "call": self.room.id,
                "revision": self.room._citation(msg.id)["revision"],
            }
            submitter._decide(self.peer, "trial", 2, "cite", params)
        rows = submitter._for_version(self.peer, "trial", 2)
        self.assertEqual(len(rows), 2)
        self.assertFalse(submitter.with_user(self.first)._for_version(self.host, "trial", 2))
        with self.assertRaises(UserError):
            submitter._decide(self.peer, "trial", 2, "accept", {"record_id": rows[0]["id"], "note": "self"})
        submitter._decide(self.peer, "trial", 2, "withdraw", {"record_id": rows[0]["id"]})
        current = submitter._for_version(self.peer, "trial", 2)
        self.assertFalse(current[0]["quote"])
        self.assertTrue(current[1]["quote"])
        submitter._decide(self.peer, "trial", 2, "claim", {})
        self.assertEqual(len(submitter._for_version(self.peer, "trial", 2)), 3)


@tagged("post_install", "-at_install")
class TestCallCards(RecapCase, HttpCase):
    def test_read_one_discuss_message_only_while_shareable(self):
        self.first.password = "qa-original"
        self.authenticate(self.first.login, "qa-original")
        host = self.members[self.first.id]
        room = self.env["waveacross.call"].with_user(self.first)._start_room(host, "Comet")
        note, private = self.env["mail.message"].create([
            dict(model="discuss.channel", res_id=room.channel_id.id, message_type="comment",
                 subtype_id=self.env.ref("mail.mt_comment").id, body=body, is_internal=internal)
            for body, internal in [("First image", False), ("Internal note", True)]
        ])
        path = f"/my/waveacross/calls/{room.id}"
        self.assertEqual(self.url_open(path + f"/cite/{note.id}?original=1").status_code, 404)
        self.env.cr.flush()
        room._end(host)
        link = room._citation(note.id)["href"]
        page = self.url_open(link)
        self.assertEqual(page.status_code, 200)
        self.assertNotIn("Internal note", page.text)
        content = html.fromstring(page.content).get_element_by_id("original-message")
        self.assertEqual(content.xpath(".//blockquote/text()"), ["First image"])
        self.assertIn(f"{path}?before={note.id + 1}#message-{note.id}", content.xpath(".//a/@href"))
        self.assertEqual(self.url_open(path + f"/cite/{private.id}?original=1").status_code, 404)
        headers = {"X-WaveAcross-Evidence": content.get("data-evidence-stamp")}
        self.assertEqual(self.url_open(link, headers=headers).status_code, 204)
        note.body = "<p><s>First image</s> Needs review</p>"
        self.assertEqual(self.url_open(link, headers=headers).status_code, 404)
        self.assertEqual(self.url_open(link).status_code, 404)

    def test_request_review_groups_answers_once_and_expires_after_an_edit(self):
        self.first.password = "qa-request"
        self.authenticate(self.first.login, "qa-request")
        host = self.members[self.first.id]
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        model = self.env["waveacross.call"].with_user(self.first)
        room = model._start_room(host, "Observations")
        first, _, reply = self.env["mail.message"].create([
            dict(model="discuss.channel", res_id=room.channel_id.id, message_type="comment",
                 subtype_id=self.env.ref("mail.mt_comment").id, body=body)
            for body in ["Please share the image.", "Please confirm the time.", "Not yet."]
        ])
        reply.parent_id = first
        self.env.cr.flush()
        room._end(host)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["3"],"action":"1"}'):
            model._generate_recaps()
        path = f"/my/waveacross/calls/{room.id}?review=1"
        page = html.fromstring(self.url_open(path).content)
        recap, = page.xpath('//*[@id="recap"]')
        self.assertEqual(recap.text_content().count("Please share the image."), 1)
        self.assertEqual(recap.text_content().count("Not yet."), 1)
        self.assertIn("有回复，待核对", recap.text_content())
        self.assertNotIn("建议跟进", recap.text_content())
        self.assertTrue(room._map_card()["hasReply"])
        self.assertTrue(room._map_card(preview=True)["hasReply"])
        self.assertEqual(len(recap.xpath('.//details[@id="requests" and @open]//li')), 2)
        article, = page.xpath('//*[@data-evidence-stamp]')
        headers = {"X-WaveAcross-Evidence": article.get("data-evidence-stamp")}
        self.assertEqual(self.url_open(path, headers=headers).status_code, 204)
        reply.body = "Done."
        self.assertEqual(self.url_open(path, headers=headers).status_code, 409)
        self.assertNotIn('id="requests"', self.url_open(path).text)

    def test_map_reply_original_follows_only_the_verified_parent(self):
        self.first.password = "qa-reply"
        self.authenticate(self.first.login, "qa-reply")
        host = self.members[self.first.id]
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        model = self.env["waveacross.call"].with_user(self.first)
        room = model._start_room(host, "Follow up")
        request, private, reply = self.env["mail.message"].create([
            dict(model="discuss.channel", res_id=room.channel_id.id, message_type="comment",
                 subtype_id=self.env.ref("mail.mt_comment").id, body=body, is_internal=internal)
            for body, internal in [("Please send the photos.", False), ("Internal notes", True), ("Done.", False)]
        ])
        reply.parent_id = request
        self.env.cr.flush()
        room._end(host)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["2"]}'):
            model._generate_recaps()
        source, = room._map_card(preview=True)["sources"]["points"]
        self.assertEqual(source["reply"], "Please send the photos.")
        link = source["href"]
        self.assertIn(room._citation(reply.id)["href"] + "&reply=", link)
        page = self.url_open(link)
        original = html.fromstring(page.content).get_element_by_id("original-message")
        self.assertIn("Please send the photos.", original.text_content())
        self.assertIn("Done.", original.text_content())
        headers = {"X-WaveAcross-Evidence": original.get("data-evidence-stamp")}
        self.assertEqual(self.url_open(link, headers=headers).status_code, 204)
        request.body = "A different task"
        self.assertEqual(self.url_open(link, headers=headers).status_code, 409)
        page = self.url_open(link)
        self.assertIn("回复对象已变化", page.text)
        self.assertNotIn("A different task", page.text)
        reply.parent_id = private
        page = self.url_open(link)
        self.assertIn("回复对象已变化", page.text)
        self.assertNotIn("Internal notes", page.text)
        reply.unlink()
        self.assertEqual(self.url_open(link).status_code, 404)

    def test_live_action_and_private_map_reminder(self):
        self.first.password = "qa-only"
        self.authenticate(self.first.login, "qa-only")
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        host = self.members[self.first.id]
        model = self.env["waveacross.call"].with_user(self.first)
        room = model._start_room(host, "Review")
        org = room.organization_id.external_key
        endpoint = f"/my/waveacross/map/{org}/call-cards"
        path = f"/my/waveacross/calls/{room.id}"
        messages = self.env["mail.message"].create([
            dict(model="discuss.channel", res_id=room.channel_id.id, message_type="comment",
                 subtype_id=self.env.ref("mail.mt_comment").id, body=body, is_internal=private)
            for body, private in [("Observed", False), ("Please verify", False), ("Private", True)]
        ])
        # Deliver Discuss join notifications while the host still belongs to the channel.
        self.env.cr.flush()
        room._end(host)
        self.assertFalse(self.url_open(endpoint).json()["items"])
        def version(response, key):
            node, = html.fromstring(response.content).xpath(f"//*[@{key}]")
            return {"X-WaveAcross-Evidence": node.get(key)}

        page = self.url_open(path)
        pending = version(page, "data-evidence-stamp")
        self.assertEqual(self.url_open(path, headers=pending).status_code, 204)
        history_url = path + f"?before={messages[1].id}"
        older = version(self.url_open(history_url), "data-evidence-stamp")
        self.assertEqual(self.url_open(history_url, headers=pending).status_code, 409)
        with patch("waveacross_runtime.inference.structured_local_chat", side_effect=TimeoutError):
            model._generate_recaps()
        waiting = self.url_open(path, headers=pending)
        self.assertIn("自动重试", waiting.text)
        self.assertNotIn('id="followup"', waiting.text)
        retry = version(waiting, "data-recap-stamp")
        self.assertEqual(self.url_open(path, headers=retry).status_code, 204)
        room.recap_retry_at = fields.Datetime.now()
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1"],"action":"2"}'):
            model._generate_recaps()
        partial = self.url_open(path, headers=retry)
        self.assertIn("会后要点", partial.text)
        self.assertNotIn("Private", partial.text)
        self.assertNotIn('id="messages"', partial.text)
        live = version(partial, "data-recap-stamp")
        self.assertEqual(self.url_open(path, headers=live).status_code, 204)
        self.assertEqual(self.url_open(history_url, headers=older).status_code, 204)
        for query in ("?room=-1", "?room=1&after=1", "?after=3000000000"):
            self.assertEqual(self.url_open(endpoint + query).status_code, 400)
        items = self.url_open(endpoint).json()["items"]
        self.assertEqual(len(items), 1)
        card = items[0]
        self.assertEqual(card["action"], "Please verify")
        self.assertEqual(card["points"], [])
        detail = self.url_open(endpoint + f"?room={room.id}").json()
        self.assertNotIn("sources", card)
        sources = {"points": [{"href": room._citation(messages[0].id)["href"]}],
                   "action": {"href": room._citation(messages[1].id)["href"]}}
        self.assertEqual(detail["items"], [dict(card, points=["Observed"], sources=sources)])
        self.assertNotIn("Private", str(detail))
        token = html.fromstring(self.url_open(path).content).xpath('//input[@name="csrf_token"]/@value')[0]

        def save(action, scope=org, version=card["version"]):
            return self.url_open(path + "/action", data=dict(response="json", action=action, csrf_token=token,
                                                            org=scope, version=version))

        self.assertEqual(save("day", scope="other").status_code, 404)
        self.assertEqual(save("day", version="outdated").status_code, 409)
        for _ in range(2):
            self.assertTrue(save("day").json()["saved"])
        reminders = self.env["waveacross.followup"]
        self.assertEqual(len(reminders.with_user(self.first)._mine(host, calls=True)), 1)
        self.assertFalse(reminders.with_user(self.second)._mine(self.members[self.second.id], calls=True))
        messages[0].body = "<p><s>Observed</s><br/>请重新确认</p>"
        self.assertFalse(self.url_open(endpoint).json()["items"])
        self.assertEqual(save("day").status_code, 409)
        history = html.fromstring(self.url_open(path).content)
        edited, = history.xpath(f'//*[@id="message-{messages[0].id}"]')
        self.assertEqual(edited.xpath(".//del/text()"), ["Observed"])
        self.assertIn("请重新确认", edited.text_content())
        self.assertFalse(edited.xpath(".//a"))
        self.assertEqual(self.url_open(path + f"/cite/{messages[0].id}").status_code, 404)
        for url, headers in ((path, live), (path, pending), (history_url, older)):
            invalid = self.url_open(url, headers=headers)
            self.assertEqual(invalid.status_code, 409)
            self.assertFalse(invalid.content)
        messages[0].body = "Corrected"
        self.assertFalse(self.url_open(endpoint).json()["items"])
        self.assertEqual(save("day").status_code, 409)
        self.assertTrue(save("clear").json()["saved"])
        messages[1].unlink()
        self.assertFalse(self.url_open(endpoint + f"?room={room.id}").json()["items"])
        self.assertTrue(save("day", version="").json()["saved"])
        self.assertTrue(save("clear", version="").json()["saved"])
