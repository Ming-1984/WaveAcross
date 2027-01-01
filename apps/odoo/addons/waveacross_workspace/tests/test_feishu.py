"""Native permissions, QWeb, cursor and revision checks with Feishu API fixtures."""
from datetime import timedelta
import json
from unittest.mock import MagicMock, Mock, patch
from urllib.parse import parse_qs, urlsplit

from lxml import html
from odoo import fields
from odoo.exceptions import AccessError, UserError
from odoo.tests import HttpCase, tagged
from odoo.tests.common import new_test_user

from .. import feishu, feishu_minutes, measurement, topic_ranking
from .test_sources import IsolatedMatchQueue
from .test_verification import TrustedMembers


class FeishuFixture:
    def setUp(self):
        super().setUp()
        self.org = self.org.sudo()  # Same recordset returned by source_portal.organizations().
        self.model = self.env["waveacross.source"].with_user(self.owner)
        self.app = {"id": "cli_test", "binding": "test-binding", "secret": "qa-feishu-secret"}
        self.apps = {self.org.external_key: self.app}
        self.patch(feishu, "APPS", Mock(read_text=lambda **kw: json.dumps(self.apps)))
        self.patch(feishu.readers, "api", self.request_api)
        self.pages = {}
        self.thread_pages = {}
        self.old = {}
        self.calls = []
        self.chats = [{"chat_id": "oc_first001", "name": "同名群"}, {"chat_id": "oc_second002", "name": "同名群"}]

    def request_api(self, host, path, *, params=None, headers=None, body=None):
        self.assertEqual(host, "open.feishu.cn")
        self.calls.append((path, params))
        if path.endswith("/tenant_access_token/internal"):
            self.assertEqual(body, {"app_id": self.app["id"], "app_secret": self.app["secret"]})
            return {"tenant_access_token": "qa-access-only"}
        self.assertEqual(headers, {"Authorization": "Bearer qa-access-only"})
        if path.endswith("/chats"):
            return {"data": {"items": self.chats, "has_more": False}}
        if path.endswith("/messages") and params["container_id_type"] == "thread":
            self.assertEqual((params["sort_type"], params["page_size"]), ("ByCreateTimeDesc", 50))
            self.assertFalse({"start_time", "end_time"} & params.keys())
            data = self.thread_pages[(params["container_id"], params.get("page_token"))]
        elif path.endswith("/messages"):
            self.assertEqual(params["container_id_type"], "chat")
            data = self.pages.get(params.get("page_token"), {"items": []})
        else:
            data = self.old[path.rsplit("/", 1)[1]]
        if isinstance(data, Exception):
            raise data
        return {"data": data}


class TestFeishu(IsolatedMatchQueue, FeishuFixture, TrustedMembers):
    def setUp(self):
        super().setUp()
        self.now = fields.Datetime.now()
        self.start = self.now - timedelta(minutes=3)
        with patch.object(fields.Datetime, "now", return_value=self.start):
            picker = self.model._feishu_groups(self.org)
            self.choice = picker["groups"][1]["key"]
            self.model._feishu_groups(self.org, choice=self.choice)
        self.row = self.model._current(self.org).ensure_one()
        self.messages = self.env["waveacross.source.message"]

    def event(self, mid="om_a", text="原文", **overrides):
        created = (feishu.epoch(self.start) + 1) * 1000
        return {"chat_id": self.row.channel, "message_id": mid, "msg_type": "text",
                "create_time": str(created), "update_time": str(created), "sender": {"sender_type": "user"},
                "body": {"content": json.dumps({"text": text})}, **overrides}

    def messages_for_group(self):
        return self.messages.search([("source_id", "=", self.row.id)], order="id")

    def push(self, event, **values):
        params = {"organization": self.org.external_key, "app_id": self.app["id"],
                  "binding": self.app["binding"], "event": event}
        self.model.sudo()._push_feishu(**{**params, **values})

    def test_busy_topic_leaves_room_for_other_personal_verifications(self):
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.env["ir.config_parameter"].set_str("waveacross.summary_model", "")
        self.row._set_matching(True, True)
        ledger = self.env["waveacross.publication"].with_user(self.second)
        member = self.members[self.first.id]
        checks = self.env["waveacross.verification"].with_user(self.first)
        inbox = self.messages.with_user(self.first)
        titles = ["电池寿命", "显微镜校准", "志愿者排班"]
        for letter, title in zip("abc", titles):
            topic = letter * 32
            ledger._first(self.members[self.second.id], dict(topic=topic, title=title, finding="首轮完成",
                          conditions="首轮试点", next="再测一次", confirm_publish="yes"))
            checks._decide(member, topic, 1, "claim", {})
        observations = [2, 1] + [0] * 14 + [None]
        with patch("waveacross_runtime.inference.related_topic", side_effect=observations):
            for i, index in enumerate(observations):
                self.push(self.event(f"om_test{i}", titles[index] + "有新的试验记录" if index is not None else "午餐已送达"))
                self.messages._match_incoming()
        queue = inbox._review_queue(member, personal_only=True)
        self.assertEqual([r["title"] for r in queue], titles)
        self.assertEqual([r["message"].external_id for r in queue], ["om_test15", "om_test1", "om_test0"])
        self.assertEqual([r["original"] for r in queue], [self.row._citation(r["message"].id)["href"] for r in queue])
        peer_inbox = self.messages.with_user(self.second)
        self.assertFalse(peer_inbox._review_queue(self.members[self.second.id], personal_only=True))

    def test_claim_ahead_of_newer_suggestions(self):
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.row._set_matching(True, True)
        member = self.members[self.first.id]
        ledger = self.env["waveacross.publication"].with_user(self.second)
        for key, title in (("a", "彗星观测"), ("b", "采购计划")):
            ledger._first(self.members[self.second.id], {
                "topic": key * 32, "title": title, "finding": "初步判断", "conditions": "待核对",
                "next": "补充数据", "confirm_publish": "yes",
            })
        self.env["waveacross.verification"].with_user(self.first)._decide(member, "a" * 32, 1, "claim", {})
        with patch("waveacross_runtime.inference.related_topic", side_effect=[0, 1, 1, 1, 1]):
            for i in range(5):
                self.push(self.event(f"om_0{i}", f"收到消息 {i}"))
                self.messages._match_incoming()
        inbox = self.messages.with_user(self.first)
        matches = inbox._review_queue(member)
        self.assertEqual([item["title"] for item in matches], ["彗星观测", "采购计划", "采购计划"])
        self.assertEqual(inbox._review_queue(member, personal_only=True), matches[:1])
        self.assertEqual([item["personal"] for item in matches], [True, False, False])
        self.row._set_matching(False)
        self.assertFalse(inbox._review_queue(member))

    def test_personal_review_uses_live_claim_version_and_member_choice(self):
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.row._set_matching(True, True)
        topic = "f" * 32
        first, second = self.members[self.first.id], self.members[self.second.id]
        self.env["waveacross.publication"].with_user(self.second)._first(second, {
            "topic": topic, "title": "彗星观测接力", "finding": "智利只能拍八小时", "conditions": "天亮前",
            "next": "核对交接时间", "confirm_publish": "yes",
        })
        self.push(self.event(text="夏威夷可以提前半小时接力"))
        with patch("waveacross_runtime.inference.related_topic", return_value=0):
            self.messages._match_incoming()
        item = self.messages_for_group().ensure_one()
        def queue(user, personal=True):
            return self.messages.with_user(user)._review_queue(self.members[user.id], personal_only=personal)

        self.assertFalse(queue(self.first))
        self.assertFalse(queue(self.first, False)[0]["personal"])
        verify = self.env["waveacross.verification"]
        verify.with_user(self.first)._decide(first, topic, 1, "claim", {})
        verify.with_user(self.second)._decide(second, topic, 1, "claim", {"independent": "yes"})
        self.assertEqual(queue(self.first)[0]["message"], item)
        self.assertEqual(queue(self.second)[0]["message"], item)
        with self.assertRaises(AccessError):
            self.messages.with_user(self.second)._review_queue(first)
        task = verify.with_user(self.first)._open_claims(first, [topic])
        for action in ("mute_challenges", "resume_challenges"):
            verify.with_user(self.first)._decide(first, topic, 1, action, {"record_id": task.id})
            self.assertEqual(bool(queue(self.first, False)), action == "resume_challenges")
            self.assertTrue(queue(self.second))
        basis = item.match_basis
        for _ in range(2):
            item.with_user(self.first)._ignore_match(first, basis)
        self.assertFalse(queue(self.first, False))
        self.assertTrue(queue(self.second))
        self.assertTrue(self.messages._suggestions(self.org))
        item._revise("夏威夷交接改为 10:30", self.now)
        self.assertFalse(queue(self.second))
        with patch("waveacross_runtime.inference.related_topic", return_value=0):
            self.messages._match_incoming()
        self.assertNotEqual(item.match_basis, basis)
        item.with_user(self.first)._ignore_match(first, basis)
        self.assertTrue(queue(self.first))
        self.row.problem = "暂停读取"
        self.assertFalse(queue(self.first))
        self.row.problem = False
        task.version = 2
        self.assertFalse(queue(self.first))
        self.assertTrue(queue(self.second))
        second.with_user(self.reviewer)._transition("revoke", reason="QA")
        with self.assertRaises(AccessError):
            queue(self.second)
        item._revise("", self.now)
        self.assertFalse(queue(self.first, False))

    def test_auto_match_needs_consent_and_keeps_conditions_separate(self):
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.row._set_matching(True)
        self.push(self.event("om_old", "历史消息"))
        self.row._set_matching(True, True)
        topic = "a" * 32
        self.env["waveacross.publication"].with_user(self.second)._first(self.members[self.second.id], {
            "topic": topic, "title": "样机续航", "finding": "三次均通过", "conditions": "室温",
            "next": "补充低温数据", "confirm_publish": "yes",
        })
        event = self.event(text="柏林样机续航低温未达标")
        self.push(event)
        self.push(event)
        old, item = self.messages_for_group()
        self.assertFalse(old.match_due)
        self.assertTrue(item.match_due)
        with patch("waveacross_runtime.inference.related_topic", return_value=0) as model:
            self.messages._match_incoming()
            self.messages._match_incoming()
        model.assert_called_once()
        self.assertTrue(model.call_args.kwargs["evidence"])
        self.assertIsNone(model.call_args.kwargs["nearby"])
        self.assertEqual(model.call_args.args[0], item.body)
        self.assertEqual([r["topic"] for r in model.call_args.args[1]], [topic])
        self.assertEqual(self.messages._suggestions(self.org)[item.id]["conditions"], "室温")
        self.assertFalse(self.env["waveacross.verification"].search([("source_message_id", "=", item.id)]))
        self.row.problem = "暂不可读"
        self.assertFalse(self.messages._suggestions(self.org))
        self.row.problem = False
        quote = self.row._citation(item.id)
        verification = self.env["waveacross.verification"]
        verification.with_user(self.first)._decide(self.members[self.first.id], topic, 1, "cite", {
            "source": self.row.id, "message": item.id, "revision": quote["revision"], "kind": "conditions"})
        self.assertFalse(self.messages._suggestions(self.org))
        report = verification.search([("source_message_id", "=", item.id)]).ensure_one()
        verification.with_user(self.second)._decide(self.members[self.second.id], topic, 1, "accept", {
            "record_id": report.id, "revision": quote["revision"], "category": "条件不同", "note": "室温结果保留"})
        self.assertEqual(report.state, "accepted")
        self.assertFalse(self.env["waveacross.challenge"].search([("citation_id", "=", report.id)]))
        data = self.env["waveacross.publication"]._edition(self.org, topic)
        self.assertEqual(data["finding"], "三次均通过")
        member = self.members[self.second.id]
        drafts = self.env["waveacross.revision.draft"].with_user(self.second)
        reports = verification.with_user(self.second)._for_version(member, topic, 1)
        proposal = drafts._prepare(member, data, reports)[report.id]
        values = dict(proposal["suggestion"], expected=proposal["token"], record_id=report.id)
        drafts._save(member, data, values)
        values.update(expected=drafts._prepare(member, data, reports)[report.id]["token"], confirm_publish="yes")
        item._revise("新版", self.now)
        with self.assertRaises(UserError):
            drafts._publish(member, data, values)
        # The approval stays in the audit trail. Its superseded quote must disappear.
        self.assertEqual(report.state, "accepted")
        self.assertFalse(report._live_quote())
        with patch("waveacross_runtime.inference.related_topic", return_value=None):
            self.messages._match_incoming()
        self.assertFalse(item.suggested_edition_id or item.match_due)

    def test_unreviewed_message_is_compared_again_after_publication(self):
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.row._set_matching(True, True)
        author, reviewer = self.members[self.first.id], self.members[self.second.id]
        ledger = self.env["waveacross.publication"].with_user(self.second)
        topic = ledger._first(reviewer, {
            "topic": "b" * 32, "title": "电池续航", "finding": "室温运行八小时", "conditions": "室温",
            "next": "核对低温记录", "confirm_publish": "yes",
        })
        verify = self.env["waveacross.verification"]
        self.push(self.event("om_first", "第二次试验仅运行七小时"))
        self.push(self.event("om_next", "另一次试验运行六小时"))
        used, pending = self.messages_for_group()
        with patch("waveacross_runtime.inference.related_topic", return_value=0):
            self.messages._match_incoming()
            self.messages._match_incoming()
        self.assertEqual(pending.suggested_edition_id.version, 1)
        pending.with_user(self.first)._ignore_match(author, pending.match_basis)
        cite = self.row._citation(used.id)["revision"]
        verify.with_user(self.first)._decide(author, topic, 1, "cite", {
            "source": self.row.id, "kind": "context", "message": used.id, "revision": cite})
        report = verify.with_user(self.second)._to_review(reviewer).ensure_one()
        verify.with_user(self.second)._decide(reviewer, topic, 1, "accept", {
            "record_id": report.id, "category": report.report, "revision": cite, "note": "室温结果有变化"})
        data = ledger.sudo()._edition(self.org, topic)
        draft = self.env["waveacross.revision.draft"].with_user(self.second)
        reports = verify.with_user(self.second)._for_version(reviewer, topic, 1)
        proposal = draft._prepare(reviewer, data, reports)[report.id]
        edits = {key: text for key, _, _, text in proposal["sections"]}
        edits.update(finding="第二次室温试验运行七小时", next="检查六小时记录",
                     record_id=report.id, expected=proposal["token"])
        draft._save(reviewer, data, edits)
        edits.update(expected=draft._prepare(reviewer, data, reports)[report.id]["token"], confirm_publish="yes")
        self.assertEqual(draft._publish(reviewer, data, edits), 2)
        self.assertFalse(self.messages._suggestions(self.org))
        with patch("waveacross_runtime.inference.related_topic", side_effect=OSError) as unavailable:
            self.messages._match_incoming()
            self.messages._match_incoming()
        unavailable.assert_called_once()
        self.assertGreater(pending.match_due, fields.Datetime.now())
        pending.match_due = fields.Datetime.now()
        with patch("waveacross_runtime.inference.related_topic", return_value=0) as rank:
            self.messages._match_incoming()
            self.messages._match_incoming()
        rank.assert_called_once()
        self.assertEqual(rank.call_args.args[1][0]["finding"], edits["finding"])
        self.assertEqual(pending.suggested_edition_id.version, 2)
        self.assertFalse(self.messages.with_user(self.first)._review_queue(author))
        self.assertEqual(self.messages.with_user(self.second)._review_queue(reviewer)[0]["message"], pending)
        self.assertFalse(used.suggested_edition_id)
        self.assertEqual(verify.sudo().search_count([("source_message_id", "=", pending.id)]), 0)

        ledger._first(reviewer, {
            "topic": "c" * 32, "title": "其他议题", "finding": "另一组数据", "conditions": "室外",
            "next": "查新数据", "confirm_publish": "yes",
        })
        current = ledger.sudo()._edition(self.org, topic)
        ledger._remove_shared(reviewer, topic, 2, "withdraw_topic",
                              {"confirm": "yes", "expected": ledger._stamp(current)})
        with patch("waveacross_runtime.inference.related_topic") as rank:
            self.messages._match_incoming()
        rank.assert_not_called()
        self.assertFalse(pending.suggested_edition_id or pending.match_due)
        self.assertFalse(self.messages.with_user(self.second)._review_queue(reviewer))

    def test_shared_name_alone_does_not_alert_the_claimant(self):
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.row._set_matching(True, True)
        member, topic = self.members[self.first.id], "b" * 32
        self.env["waveacross.publication"].with_user(self.second)._first(self.members[self.second.id], {
            "topic": topic, "title": "B07 runtime", "finding": "The battery ran for eight hours.",
            "conditions": "20 C", "next": "Check the battery", "confirm_publish": "yes",
        })
        self.env["waveacross.verification"].with_user(self.first)._decide(member, topic, 1, "claim", {})
        self.push(self.event(text="B07 这趟公交车每八分钟一班。"))
        item = self.messages_for_group().ensure_one()
        inbox = self.messages.with_user(self.first)
        replies = [{"embeddings": [[1], [s]]} for s in (.62, .51, .62, .68)]
        with patch.object(topic_ranking, "worker_cache", return_value=None), patch(
                "waveacross_runtime.inference._ollama", side_effect=replies):
            self.messages._match_incoming()
            self.assertFalse(item.suggested_edition_id or item.match_due)
            self.assertFalse(inbox._review_queue(member, personal_only=True))
            item._revise("B07 这次电池没能撑满八小时。", self.now)
            self.messages._match_incoming()
            self.assertEqual(inbox._review_queue(member, personal_only=True)[0]["message"], item)
            item._revise("更正，B07 是公交车。", self.now)
            self.assertFalse(inbox._review_queue(member, personal_only=True))

    def test_measurement_abstains_on_different_specimens_and_unusable_spans(self):
        from time import monotonic

        card = {"finding": "Prototype A ran for eight hours", "conditions": "25°C"}
        observation = '{"kind":"measured","condition":"25°C","result":"stopped"}'
        for message in ("Prototype B stopped at 25°C", "Prototype A stopped twice and stopped again at 25°C",
                        "Prototype A stopped at 25 °C", "A stopped at 25°C" + " " * 360):
            with patch("waveacross_runtime.inference.structured_local_chat", return_value=observation) as chat:
                self.assertFalse(measurement.compare("fixture", message, card, monotonic() + 10))
                self.assertLessEqual(chat.call_count, 1)
        with patch("waveacross_runtime.inference.structured_local_chat") as chat:
            self.assertFalse(measurement.compare("", "Prototype A stopped at 25°C", card, monotonic() + 10))
            self.assertFalse(measurement.compare("fixture", "Prototype A stopped at 25°C", card, monotonic() - 1))
            chat.assert_not_called()

    def test_clipped_measurements_never_reach_the_comparison_model(self):
        from time import monotonic

        card = {"finding": "设备持续运行", "conditions": "5°C"}
        observation = '{"kind":"measured","condition":"5°C","result":"停机"}'
        for value in ("25", "-5", "−5", "− 5", "0.5", "0,5", "1e-5", "２5"):
            with self.subTest(value=value), patch("waveacross_runtime.inference.structured_local_chat", return_value=observation) as chat:
                self.assertFalse(measurement.compare("fixture", f"设备在{value}°C停机", card, monotonic() + 10))
                chat.assert_called_once()
        for text, part in (("At 5°C, ran 7.5 h", "7"), ("At 5°C, ran 17 h", "7 h")):
            with patch("waveacross_runtime.inference.structured_local_chat", return_value=observation.replace("停机", part)) as chat:
                self.assertFalse(measurement.compare("fixture", text, card, monotonic() + 10))
                chat.assert_called_once()
        text = "At −5.5°C, ran 7.5 h."
        self.assertTrue(measurement.whole_numbers(
            text, measurement._span(text, "−5.5°C"), measurement._span(text, "7.5 h")))

    def test_quantity_keeps_literal_source_and_requires_unique_result(self):
        from time import monotonic

        card = {"finding": "B07 续航至少 8 小时", "conditions": "25°C"}
        observation = '{"kind":"measured","condition":"25°C","result":"7.5小时"}'
        for gap in ("", " ", "\u00a0", "\u202f", "\u3000"):
            text = f"B07 在 25°C 复测，电池只能维持 7.5{gap}小时。"
            with patch("waveacross_runtime.inference.structured_local_chat", side_effect=[
                observation, '{"subject":"same","outcome":"support"}'
            ]):
                match = measurement.compare("fixture", text, card, monotonic() + 10)
            self.assertEqual(text[slice(*match["result"])], f"7.5{gap}小时")
            self.assertEqual(measurement.visible_comparison(text, card, match)["hint"], "values")
            self.assertEqual(match["hint"], "review")
            adverse = measurement.visible_comparison(text, card, dict(match, hint="challenge"))
            self.assertEqual(adverse["hint"], "challenge")
            self.assertTrue(adverse["values"])
        for value in ("7.5\n小时", "7.5小时和7.5 小时", "7.5 小时和7.5 小时", "17.5 小时", "7.5 分钟"):
            with patch("waveacross_runtime.inference.structured_local_chat", return_value=observation) as chat:
                self.assertFalse(measurement.compare("fixture", f"B07 在 25°C 复测 {value}", card, monotonic() + 10))
                chat.assert_called_once()
        text = "B07 在 25°C 运行 7.5小时和7.5 小时"
        start = text.index("7.5")
        old = dict(result=[start, start+5], condition=measurement._span(text, "25°C"), hint="support")
        self.assertFalse(measurement.visible_comparison(text, card, old))
        with patch("waveacross_runtime.inference.structured_local_chat") as ask:
            for question in ("Will B07 last 7.5 hours at 25°C?", "B07 在 25°C 能用 7.5 小时吗？"):
                self.assertFalse(measurement.compare("fixture", question, card, monotonic() + 10))
            ask.assert_not_called()

    def test_numeric_review_never_converts_or_chooses_among_multiple_values(self):
        card = dict(finding="A12 lasts at least 9 hours.", conditions="10°C")
        for result, expected in (("8.5 hours", True), ("9.00 hours", False), ("450 minutes", False),
                                 ("7 hours or 8 hours", False), ("8 hours/day", False), ("-8 hours", False)):
            text = f"At 10°C A12 lasted {result}."
            match = dict(hint="review", condition=measurement._span(text, "10°C"),
                         result=measurement._span(text, result))
            self.assertEqual(measurement.different_values(text, card, match), expected)
            self.assertFalse(measurement.different_values(text, dict(card, conditions="5°C"), match))
            self.assertFalse(measurement.different_values(text, card, dict(match, hint="check")))

    def test_changed_condition_cannot_hide_a_different_device(self):
        from time import monotonic

        card = dict(finding="S24 uses at most 200 mA.", conditions="standby")
        text = "In standby S25 used 220 mA."
        saved = dict(hint="check", condition=measurement._span(text, "standby S25"),
                     result=measurement._span(text, "220 mA"))
        self.assertFalse(measurement.visible_comparison(text, card, saved))
        with patch("waveacross_runtime.inference.structured_local_chat") as ask:
            self.assertFalse(measurement.compare("fixture", text, card, monotonic() + 10))
            ask.assert_not_called()
        self.assertEqual(measurement.visible_comparison(text.replace("S25", "S24"), card, saved), saved)

    def test_model_agreement_does_not_classify_evidence(self):
        from time import monotonic

        card = {"finding": "水泵连续运转未停机", "conditions": "满载"}
        text = "满载复测同一台水泵，运行十分钟后停机一次。"
        with patch("waveacross_runtime.inference.structured_local_chat", side_effect=[
            '{"kind":"measured","condition":"满载","result":"停机一次"}',
            '{"subject":"same","outcome":"support"}',
        ]):
            result = measurement.compare("fixture", text, card, monotonic() + 10)
        self.assertEqual(result["hint"], "review")
        self.assertEqual(text[slice(*result["result"])], "停机一次")

    def test_highlights_preserve_qualifiers_and_negation(self):
        for text, condition, result in (
            ("低温下未发生失败", "低温", "失败"),
            ("No failure at 5.5°C.", "5.5°C", "failure"),
            ("室温下，三次启动都没有失败。", "室温", "失败"),
        ):
            spans = {"condition": measurement._span(text, condition), "result": measurement._span(text, result)}
            parts = measurement.highlights(text, spans)
            self.assertEqual("".join(s for _, s in parts), text)
            self.assertNotIn((True, result), parts)
            self.assertTrue(any(mark and result in value for mark, value in parts))

    def test_measurement_only_marks_verbatim_live_evidence(self):
        params = self.env["ir.config_parameter"]
        params.set_bool("waveacross.topic_matching", True)
        params.set_str("waveacross.summary_model", "fixture")
        self.row._set_matching(True, True)
        self.env["waveacross.publication"].with_user(self.second)._first(self.members[self.second.id], {
            "topic": "a" * 32, "title": "样机启动", "finding": "三次均通过", "conditions": "室温",
            "next": "复测", "confirm_publish": "yes",
        })
        text = "室温复测有一次失败"
        self.push(self.event(text=text))
        item = self.messages_for_group().ensure_one()
        observation = '{"kind":"measured","condition":"室温","result":"一次失败"}'
        opposite = '{"subject":"same","outcome":"challenge"}'
        with patch("waveacross_runtime.inference.related_topic", return_value=0), patch(
            "waveacross_runtime.inference.structured_local_chat", side_effect=[observation, opposite]
        ) as local:
            self.messages._match_incoming()
        self.assertEqual(local.call_count, 2)
        self.assertEqual(item.match_comparison, {"condition": [0, 2], "result": [5, 9], "hint": "challenge"})
        self.assertFalse(self.env["waveacross.verification"].search([("source_message_id", "=", item.id)]))
        self.assertTrue(self.messages._suggestions(self.org)[item.id]["comparison"])
        params.set_str("waveacross.summary_model", "")
        self.assertFalse(self.messages._suggestions(self.org)[item.id]["comparison"])
        params.set_str("waveacross.summary_model", "fixture")
        item._revise("低温复测有一次失败", self.now)
        self.assertFalse(item.match_comparison)
        self.assertFalse(self.messages._suggestions(self.org))
        with patch("waveacross_runtime.inference.related_topic", return_value=0), patch(
            "waveacross_runtime.inference.structured_local_chat", return_value=observation
        ) as local:
            self.messages._match_incoming()
        local.assert_called_once()
        self.assertFalse(self.messages._suggestions(self.org)[item.id]["comparison"])
        item._revise("25°C启动失败", self.now)
        with patch("waveacross_runtime.inference.related_topic", return_value=0), patch(
            "waveacross_runtime.inference.structured_local_chat", return_value='{"kind":"measured","condition":"25°C","result":"失败"}'
        ):
            self.messages._match_incoming()
        self.assertTrue(item.match_comparison)
        item.match_comparison = dict(item.match_comparison, condition=[1, 4], hint="challenge")
        self.assertFalse(self.messages._suggestions(self.org)[item.id]["comparison"])
        self.assertEqual(item.match_comparison["hint"], "challenge")
        item._revise("室温复测通过", self.now)
        with patch("waveacross_runtime.inference.related_topic", return_value=0), patch(
            "waveacross_runtime.inference.structured_local_chat", side_effect=TimeoutError
        ):
            self.messages._match_incoming()
        self.assertFalse(item.match_due or item.match_comparison)
        self.assertTrue(item.suggested_edition_id)

    def test_auto_match_retry_edit_recall_and_revocation(self):
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.row._set_matching(True, True)
        self.env["waveacross.publication"].with_user(self.second)._first(self.members[self.second.id], {
            "topic": "a" * 32, "title": "电池", "finding": "通过", "conditions": "室温",
            "next": "复测", "confirm_publish": "yes",
        })
        self.push(self.event())
        item = self.messages_for_group()
        with patch("waveacross_runtime.inference.related_topic", side_effect=TimeoutError):
            self.messages._match_incoming()
        self.assertGreater(item.match_due, self.now)
        item._revise("电池新版", self.now)
        with patch("waveacross_runtime.inference.related_topic", return_value=0):
            self.messages._match_incoming()
            self.assertTrue(self.messages._suggestions(self.org))
            edition = item.suggested_edition_id
            edition.current = False
            self.assertFalse(self.messages._suggestions(self.org))
            edition.current = True
            self.row._set_matching(True)
            self.assertFalse(item.match_basis or item.suggested_edition_id or item.match_due)
            self.row._set_matching(True, True)
            self.assertFalse(self.messages._suggestions(self.org))
            item._revise("新结果", self.now)
            self.messages._match_incoming()
            self.assertTrue(self.messages._suggestions(self.org))
            self.push({"chat_id": self.row.channel, "message_id": "om_a", "deleted": True,
                       "recall_time": feishu.epoch(self.now) * 1000})
            self.assertFalse(item.match_basis or item.suggested_edition_id or item.match_due)

    def test_imported_edition_uses_the_approved_live_revision(self):
        event = self.event(text="开机记录：低温复测失败，待确认")
        self.push(event)
        message = self.messages_for_group().ensure_one()
        parsed = feishu.readers.feishu_event(event, {}, {}, {})
        org = self.org
        ref = dict(provider="feishu", org=org.external_key, external_id=event["message_id"],
                   sequence=1, state="observed", created=parsed["at"], version=parsed["version"],
                   scope=feishu.readers.scope_key(org.external_key, "feishu", (self.app["id"], self.row.channel)))
        original = dict(name="复测", locator="第 2 行", excerpt="低温复测失败")
        item = dict(original, receipt=ref)
        references = [item, dict(item, receipt=dict(ref, scope="different")),
                      dict(item, receipt=dict(ref, version="old")), dict(item, receipt=dict(ref, state="denied")),
                      dict(item, receipt=dict(ref, provider="tencent")), dict(item, excerpt="不在原文中")]
        row = dict(org=org.external_key, topic="battery", version=1, current=True, withdrawn=False,
                   published_at=parsed["at"], legacy_audit={}, payload={"evidence": references})
        ledger = self.env["waveacross.publication"]
        saved = ledger._load_editions(org, [row])
        self.assertNotIn("低温复测失败", str(saved.payload))

        def read():
            return ledger._edition(org, "battery")["evidence"]

        hidden = dict(name="", locator="", excerpt="", source_status="unknown")
        self.assertEqual(read(), [dict(original, source_status="observed")] + [hidden] * 5)
        self.assertNotIn("receipt", str(read()))
        original_channel = self.row.channel
        self.row.channel = "oc_different"
        self.assertEqual(read()[0], hidden)
        self.row.channel = original_channel
        message.feishu_updated = str(int(event["update_time"]) + 1)
        self.assertEqual(read()[0], hidden)
        message.feishu_updated = event["update_time"]
        self.row.problem = "暂时不可读"
        self.assertEqual(read()[0], hidden)
        self.row.problem = False
        self.assertEqual(read()[0]["excerpt"], original["excerpt"])
        self.row.state = "stopped"
        self.assertEqual(read()[0], hidden)
        self.row.state = "active"
        message._revise("开机记录：低温复测失败，已经更新", message.revision)
        self.assertEqual(read()[0], hidden)
        message._revise(parsed["body"], message.revision)
        self.assertEqual(read()[0], hidden)
        message._revise(False, message.revision)
        self.assertEqual(read()[0], hidden)

    def test_push_replay_catchup_and_recall(self):
        first = self.event()
        self.push(first)
        message = self.messages_for_group().ensure_one()
        self.assertTrue(self.row.feishu_event_at)
        self.assertFalse(self.row.sync_cursor or self.row.checked_at)
        self.assertEqual(self.row.last_message, message.id)
        self.assertEqual(self.row._citation(message.id)["text"], "原文")
        self.push(first)
        self.assertFalse(message.edit_number)
        # A missed message is still collected by the original history reader.
        edit = self.event(text="新版", update_time=str(int(first["update_time"]) + 1))
        self.pages[None] = {"items": [first, edit, self.event("om_b")]}
        self.model._poll_feishu()
        self.push(first)
        self.assertEqual(self.messages_for_group().mapped("body"), ["新版", "原文"])
        checkpoint = self.row.sync_cursor
        quote = self.row._citation(message.id)
        model = self.env["waveacross.verification"].with_user(self.first)
        model._decide(self.members[self.first.id], "trial", 2, "cite", {
            "source": self.row.id, "message": message.id, "revision": quote["revision"], "kind": "challenge",
        })
        before = self.row._map_revision()
        recall = {"chat_id": self.row.channel, "message_id": "om_a", "deleted": True,
                  "recall_time": feishu.epoch(self.now) * 1000}
        self.push(recall)
        self.push(recall)
        self.assertNotEqual(before, self.row._map_revision())
        self.assertFalse(message.body or self.row._citation(message.id))
        self.assertEqual(model.sudo().search([("source_message_id", "=", message.id)]).state, "withdrawn")
        self.assertEqual(self.row.sync_cursor, checkpoint)
        self.assertEqual(message.edit_number, 2)

    def test_recall_before_original_and_stale_history(self):
        original = self.event()
        self.push({"chat_id": self.row.channel, "message_id": "om_a", "deleted": True,
                   "recall_time": feishu.epoch(self.now) * 1000})
        self.push(original)
        self.pages[None] = {"items": [original, self.event("om_b", deleted=True), self.event("om_b")]}
        self.model._poll_feishu()
        markers = self.messages_for_group()
        self.assertEqual(len(markers), 2)
        self.assertTrue(all(markers.mapped("withdrawn")))
        self.assertFalse(any(markers.mapped("body")) or self.row.last_message)
        self.assertFalse(self.row._citation(markers[0].id))

    def test_push_checks_binding_scope_and_disconnect(self):
        event = self.event()
        self.push(event, organization="another")
        self.push(event, app_id="cli_other")
        self.push(event, binding="old")
        self.push(self.event(chat_id="oc_first001"))
        self.assertFalse(self.row.feishu_event_at)
        self.push(self.event(create_time="1"))
        self.push(self.event(sender={"sender_type": "app"}))
        self.push(self.event(msg_type="audio"))
        self.assertFalse(self.messages_for_group())
        self.push(event)
        self.row.problem = "暂时无法读取"
        self.push(self.event("om_b"))
        self.push(self.event(deleted=True))
        self.assertTrue(self.messages_for_group().ensure_one().withdrawn)
        self.assertTrue(self.row.problem)
        self.row.problem = False
        self.app["binding"] = "changed"
        self.push(self.event("om_c"), binding="test-binding")
        self.app["binding"] = "test-binding"
        self.row._stop("disconnect")
        self.push(self.event("om_d"))
        self.assertEqual(len(self.messages_for_group()), 1)
        self.assertFalse(self.model._visible(self.org))

    def test_scope_selection_rotation_and_disconnect(self):
        self.assertEqual(self.row.channel, "oc_second002")
        self.assertFalse(self.row.matching_allowed)
        with self.assertRaises(AccessError):
            self.model.with_user(self.first)._feishu_groups(self.org)
        with self.assertRaises(UserError):
            self.model._feishu_groups(self.org, choice=self.choice)
        self.chats[1]["name"] = "已改名"
        with self.assertRaises(UserError):
            self.model._feishu_groups(self.org, choice=self.choice)
        self.app["binding"] = "new binding"
        self.assertFalse(self.model._visible(self.org))
        self.model._poll_feishu()
        self.assertEqual(self.row.state, "stopped")
        self.assertFalse(self.messages_for_group())

    def test_page_failure_replay_edit_and_recall(self):
        event = self.event()
        rich = self.event("om_b", msg_type="post", body={"content": json.dumps(
            {"content": [[{"tag": "text", "text": "富文本"}, {"tag": "img"}]]})})
        self.pages[None] = {"has_more": True, "page_token": "next", "items": [
            event, event, self.event("om_c", chat_id="oc_first001"), self.event("om_d", create_time="1"),
            self.event("om_e", sender={"sender_type": "app"}), self.event("om_f", msg_type="audio"),
        ]}
        self.model._poll_feishu()
        saved = self.row.sync_cursor
        self.assertEqual(saved["page"], "next")
        first = self.messages_for_group().ensure_one()
        self.assertEqual(first.body, "原文")
        self.assertIn("飞书", self.row._citation(first.id)["room"])
        self.pages["next"] = TimeoutError()
        self.model._poll_feishu()
        self.assertEqual(self.row.sync_cursor, saved)
        self.assertFalse(self.model._visible(self.org))
        edit = self.event(text="修订", update_time=str(int(event["update_time"]) + 1))
        self.pages["next"] = {"items": [edit, event, rich]}
        self.model._poll_feishu()
        self.assertEqual(self.calls[-1][1]["end_time"], saved["end"])
        self.assertEqual(self.messages_for_group().mapped("body"), ["修订", "富文本"])
        self.assertEqual(self.model._visible(self.org), self.row)
        self.assertEqual(self.row.sync_cursor, {"through": saved["end"]})
        quote = self.row._citation(first.id)
        model = self.env["waveacross.verification"].with_user(self.first)
        model._decide(self.members[self.first.id], "trial", 2, "cite", {
            "source": self.row.id, "message": first.id, "revision": quote["revision"], "kind": "challenge",
        })
        report = model.sudo().search([("source_message_id", "=", first.id)]).ensure_one()
        generation = self.row._map_revision()
        self.pages[None] = {"items": [{**event, "deleted": True}, event]}
        self.model._poll_feishu()
        self.assertTrue(first.withdrawn)
        self.assertFalse(first.body or self.row._citation(first.id))
        self.assertEqual(report.state, "withdrawn")
        self.assertNotEqual(generation, self.row._map_revision())

    def test_one_failed_group_does_not_block_another(self):
        other = self.model._feishu_groups(self.org)["groups"][0]["key"]
        with patch.object(fields.Datetime, "now", return_value=self.start):
            self.model._feishu_groups(self.org, choice=other)
        failed = (self.model._current(self.org) - self.row).ensure_one()
        original = feishu.readers.feishu_messages

        def read(token, chat, *args):
            if chat == failed.channel:
                raise TimeoutError()
            return original(token, chat, *args)

        self.pages[None] = {"items": [self.event()]}
        with patch.object(feishu.readers, "feishu_messages", read):
            self.model._poll_feishu()
        self.assertTrue(failed.problem)
        self.assertFalse(failed.sync_cursor)
        self.assertEqual(self.model._visible(self.org), self.row)
        self.assertEqual(self.messages_for_group().ensure_one().body, "原文")

    def test_concurrent_push_does_not_cancel_other_groups(self):
        other = self.model._feishu_groups(self.org)["groups"][0]
        with patch.object(fields.Datetime, "now", return_value=self.start):
            self.model._feishu_groups(self.org, choice=other["key"])
        second = self.model._current(self.org) - self.row
        original = feishu.readers.feishu_messages

        def overlap(token, chat, *args):
            if chat == self.row.channel:
                raise feishu.SerializationFailure("newer snapshot")
            return original(token, chat, *args)

        self.pages[None] = {"items": [self.event(chat_id=second.channel)]}
        with patch.object(feishu.readers, "feishu_messages", overlap):
            self.model._poll_feishu()
        self.assertFalse(self.row.sync_cursor or self.row.problem)
        self.assertTrue(second.sync_cursor and second.last_message)
        self.push(self.event())
        self.pages[None] = {"items": [self.event()]}
        self.model._poll_feishu()
        self.assertTrue(self.row.sync_cursor)
        self.assertEqual(len(self.messages_for_group()), 1)

    def test_recover_thread_after_consent_and_resume_its_own_cursor(self):
        root = self.event(thread_id="omt_group")
        self.pages[None] = {"items": [root]}
        self.model._poll_feishu()
        parent = self.messages_for_group().ensure_one()
        self.assertFalse(self.row.feishu_threads_since)
        self.assertEqual(parent.feishu_thread_key, "omt_group")
        with patch.object(fields.Datetime, "now", return_value=self.now):
            self.row._set_feishu_threads(True)
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.row._set_matching(True, True)

        def reply(mid, offset, **changes):
            stamp = str((feishu.epoch(self.now) + offset) * 1000)
            return {**self.event(mid, text=mid, thread_id="omt_group", root_id="om_a", parent_id="om_a",
                                 create_time=stamp, update_time=stamp), **changes}
        def poll(seconds):
            with patch.object(fields.Datetime, "now", return_value=self.now + timedelta(seconds=seconds)):
                self.model._poll_feishu()
        self.thread_pages[("omt_group", None)] = {"has_more": True, "page_token": "p2", "items": [
            root, reply("om_second", 2), reply("om_second", 2), reply("om_wrong_chat", 2, chat_id="oc_else"),
            reply("om_wrong_root", 2, root_id="om_else"), reply("om_wrong_thread", 2, thread_id="omt_else"),
        ]}
        poll(10)
        child = self.messages_for_group() - parent
        self.assertEqual(child.external_id, "om_second")
        self.assertTrue(child.match_due)
        self.assertEqual(child._feishu_parent_quote()["id"], parent.id)
        first_cursor = dict(parent.feishu_thread_cursor)
        self.thread_pages[("omt_group", "p2")] = TimeoutError()
        poll(20)
        self.assertEqual(parent.feishu_thread_cursor, first_cursor)
        self.assertFalse(self.row._citation(child.id))
        self.thread_pages[("omt_group", "p2")] = {"items": [
            reply("om_first", 1), reply("om_same_second", 0), reply("om_before", -1)]}
        poll(30)
        self.assertEqual(set(self.messages_for_group().mapped("external_id")), {"om_a", "om_first", "om_second"})
        self.assertEqual(self.row._citation(child.id)["text"], "om_second")
        self.assertEqual(parent.feishu_thread_cursor, {"through": int(child.feishu_updated)})
        self.push(reply("om_second", 2, deleted=True))
        self.push(reply("om_second", 2))
        self.assertFalse(self.row._citation(child.id))
        self.assertFalse(child.match_due)

    def test_new_thread_consent_discards_an_unfinished_page(self):
        self.row.feishu_threads_since = self.row.since
        self.pages[None] = {"items": [self.event(thread_id="omt_a")]}
        self.thread_pages[("omt_a", None)] = {"items": [], "has_more": True, "page_token": "old"}
        self.model._poll_feishu()
        root = self.messages_for_group().ensure_one()
        self.assertEqual(root.feishu_thread_cursor["page"], "old")
        self.row._set_feishu_threads(False)
        with patch.object(fields.Datetime, "now", return_value=self.now + timedelta(seconds=2)):
            self.model._poll_feishu()
            self.row._set_feishu_threads(True)
        def reply(mid, seconds):
            return self.event(mid, thread_id="omt_a", root_id="om_a", parent_id="om_a",
                              create_time=str((feishu.epoch(self.now) + seconds) * 1000))
        self.thread_pages[("omt_a", None)] = {"items": [reply("om_new", 3), reply("om_gap", 1)]}
        with patch.object(fields.Datetime, "now", return_value=self.now + timedelta(seconds=4)):
            self.model._poll_feishu()
        self.assertEqual(self.messages_for_group().mapped("external_id"), ["om_a", "om_new"])
        self.assertFalse(self.row.problem)

    def test_thread_rotation_and_invalid_page_restart(self):
        self.row.feishu_threads_since = self.row.since
        self.pages[None] = {"items": [self.event("om_a", thread_id="omt_a"), self.event("om_b", thread_id="omt_b")]}
        self.thread_pages[("omt_a", None)] = {"items": [], "has_more": True, "page_token": "expired"}
        self.thread_pages[("omt_b", None)] = {"items": []}
        self.thread_pages[("omt_a", "expired")] = feishu.readers.SourceError("invalid cursor", 400, 230001)
        for seconds in (1, 2, 3):
            with patch.object(fields.Datetime, "now", return_value=self.now + timedelta(seconds=seconds)):
                self.model._poll_feishu()
        calls = [(p["container_id"], p.get("page_token")) for _, p in self.calls if p and p.get("container_id_type") == "thread"]
        self.assertEqual(calls, [("omt_a", None), ("omt_b", None), ("omt_a", "expired")])
        a = self.messages_for_group()[0]
        self.assertEqual(a.feishu_thread_cursor, {"through": 0})
        self.assertFalse(self.row._citation(a.id))
        self.thread_pages[("omt_a", None)] = {"items": []}
        with patch.object(fields.Datetime, "now", return_value=self.now + timedelta(seconds=4)):
            self.model._poll_feishu()
        self.assertTrue(self.row._citation(a.id))

    def test_history_adds_reply_context_to_an_existing_copy(self):
        self.push(self.event(parent_id="om_a"))
        msg = self.messages_for_group().ensure_one()
        self.assertFalse(msg.feishu_parent_key)
        before = self.row._map_revision()
        original = self.row._citation(msg.id)
        event = self.event(parent_id="om_other", root_id="om_root")
        self.pages[None] = {"items": [event]}
        self.model._poll_feishu()
        changes = self.row._map_changes(before)["items"]
        self.assertEqual([(entry["id"], entry["replyContext"]) for entry in changes],
                         [(msg.id, original["revision"])])
        self.assertNotIn("om_other", json.dumps(changes))
        self.assertEqual(msg.feishu_parent_key, "om_other")
        self.assertEqual(original, self.row._citation(msg.id))
        version = self.row._map_revision()
        self.model._poll_feishu()
        self.assertEqual(self.row._map_revision(), version)

    def test_recalled_citation_disappears_while_chat_history_is_paginating(self):
        event = self.event()
        self.pages[None] = {"items": [event]}
        self.model._poll_feishu()
        message = self.messages_for_group().ensure_one()
        self.pages.clear()
        tomorrow = self.now + timedelta(days=1)
        with patch.object(fields.Datetime, "now", return_value=tomorrow):
            self.model._poll_feishu()
        self.assertTrue(self.row._citation(message.id))
        self.old["om_a"] = {"items": [{**event, "deleted": True}]}
        self.pages[None] = {"has_more": True, "page_token": "more", "items": []}
        with patch.object(fields.Datetime, "now", return_value=tomorrow + timedelta(minutes=5)):
            self.model._poll_feishu()
        self.assertEqual(self.row.sync_cursor["page"], "more")
        self.assertTrue(message.withdrawn)
        self.assertFalse(self.row._citation(message.id))

    def test_old_recheck_and_channel_loss(self):
        self.pages[None] = {"items": [self.event()]}
        self.model._poll_feishu()
        first = self.messages_for_group().ensure_one()
        self.pages.clear()
        self.old["om_a"] = {"items": [self.event(text="隔天更新", update_time=str(feishu.epoch(self.now) * 1000))]}
        with patch.object(fields.Datetime, "now", return_value=self.now + timedelta(days=1)):
            self.model._poll_feishu()
            self.model._poll_feishu()
            self.assertEqual(first.body, "隔天更新")
            self.old["om_a"] = feishu.readers.SourceError("deleted", 400, 230110)
            self.model._poll_feishu()
            self.assertTrue(first.withdrawn)
            self.pages[None] = feishu.readers.SourceError("bot removed", 400, 230002)
            self.model._poll_feishu()
        self.assertEqual(self.row.state, "stopped")
        self.assertFalse(self.model._visible(self.org))


@tagged("post_install", "-at_install")
class TestFeishuReplyPortal(FeishuFixture, TrustedMembers, HttpCase):
    def test_private_minute_from_shared_message(self):
        key = "obcnq3b9jl72l83w4f149w9c"
        url = "https://team.feishu.cn/minutes/" + key
        self.assertEqual(feishu_minutes.minute_keys(url + " " + url), [key])
        for other in (url.replace(".cn/", ".cn.example.com/"), url + "/other", url.replace("https:", "http:")):
            self.assertFalse(feishu_minutes.minute_keys(other))
        group = self.model._feishu_groups(self.org)["groups"][0]
        self.model._feishu_groups(self.org, choice=group["key"])
        source = self.model._current(self.org).ensure_one()
        item = self.env["waveacross.source.message"].sudo().create({
            "source_id": source.id, "external_id": "om_minutes", "sent_at": fields.Datetime.now(),
            "revision": fields.Datetime.now(), "body": "复测记录 " + url})
        start = feishu_minutes.ROOT + "/" + str(item.id)
        self.first.sudo().password = "qa-minute-only"
        self.authenticate(self.first.login, "qa-minute-only")
        directory = "/my/waveacross/sources?org=" + self.org.external_key
        self.assertNotIn(start, self.url_open(directory).text)
        params = self.env["ir.config_parameter"].sudo()
        params.set_str("web.base.url", "https://workspace.example")
        params.set_bool("waveacross.feishu_minutes." + self.org.external_key, True)
        topic = "c" * 32
        self.env["waveacross.publication"].with_user(self.second)._first(self.members[self.second.id], {
            "topic": topic, "title": "复测", "finding": "初步判断", "conditions": "室温",
            "next": "独立复测", "confirm_publish": "yes",
        })
        form = html.fromstring(self.url_open(directory).content).xpath(f'//form[@action="{start}"]')[0]
        data = {i.get("name"): i.get("value") for i in form.xpath("./input")}

        def begin(payload=None):
            result = self.url_open(start, data=payload or data, allow_redirects=False)
            self.assertEqual(result.status_code, 303)
            target = urlsplit(result.headers["Location"])
            self.assertEqual(target.hostname, "accounts.feishu.cn")
            auth = parse_qs(target.query)
            self.assertEqual(auth["scope"], [feishu_minutes.SCOPE])
            self.assertEqual(auth["code_challenge_method"], ["S256"])
            return feishu_minutes.CALLBACK + "?code=fixture&state=" + auth["state"][0], auth["code_challenge"][0]

        self.assertEqual(self.url_open(start, data=dict(data, minute="unknown")).status_code, 404)
        callback, challenge = begin()
        transcript = MagicMock()
        transcript.status_code = 200
        transcript.headers = {"Content-Type": "text/plain"}
        transcript.iter_content.return_value = [b"00:10 <test> private transcript\n00:20 private follow-up"]
        transcript.__enter__.return_value = transcript
        with patch.object(feishu_minutes, "requests") as vendor:
            vendor.post.return_value = Mock(status_code=200, json=lambda: {"access_token": "fixture-user"})
            vendor.get.return_value = transcript
            page = self.url_open(callback)
            self.assertEqual(page.status_code, 200)
            self.assertIn("00:10 &lt;test&gt; private transcript", page.text)
            self.assertIn("no-store", page.headers["Cache-Control"])
            self.assertIn("message-" + str(item.id), page.text)
            cite_url = html.fromstring(page.content).xpath('//a[contains(@href,"/sources/cite/")]/@href')[0]
            evidence = self.url_open(cite_url)
            self.assertEqual(evidence.status_code, 200)
            self.assertNotIn("private transcript", evidence.text)
            private_page = html.fromstring(page.content)
            ref = private_page.xpath('//select[@name="passage"]/option/@value')[-1]
            cite_section = cite_url + "?passage=" + ref
            choice = html.fromstring(self.url_open(cite_section).content).xpath('//form[input[@name="passage"]]')[0]
            submit = {i.get("name"): i.get("value") for i in choice.xpath("./input")}
            submit.update(action="cite", kind="context")
            target = choice.get("action")
            self.assertEqual(self.url_open(target, data=dict(submit, passage=ref[:-1] + "3")).status_code, 410)
            for _ in range(2):
                self.assertEqual(self.url_open(target, data=submit, allow_redirects=False).status_code, 303)
            report = self.env["waveacross.verification"].sudo().search([("source_message_id", "=", item.id)]).ensure_one()
            topic_url = target.removesuffix("/verify")
            link = private_page.xpath('//a[contains(@href,"/passage/")]/@href')[-1]
            self.assertEqual(report.minute_passage, link)
            self.assertEqual(feishu_minutes.pkce_challenge(vendor.post.call_args.kwargs["data"]["code_verifier"]), challenge)
            self.assertEqual(vendor.get.call_args.args, ("https://open.feishu.cn/open-apis/minutes/v1/minutes/" + key + "/transcript",))
            self.assertEqual(vendor.get.call_args.kwargs["headers"]["Authorization"], "Bearer fixture-user")
            self.assertNotIn("private transcript", self.url_open(directory).text)
            self.assertEqual(self.url_open(callback).status_code, 400)
            self.assertNotIn("transcript", link)
            def passage_form():
                confirm = self.url_open(link)
                self.assertNotIn("private transcript", confirm.text)
                form = html.fromstring(confirm.content).xpath(f'//form[@action="{start}"]')[0]
                return {i.get("name"): i.get("value") for i in form.xpath("./input")}
            self.second.sudo().password = "qa-minute-peer"
            self.authenticate(self.second.login, "qa-minute-peer")
            self.assertEqual(self.url_open(cite_section).status_code, 410)
            review = self.url_open(topic_url)
            self.assertIn(link, review.text)
            self.assertNotIn("private follow-up", review.text)
            selected = html.fromstring(self.url_open(begin(passage_form())[0]).content)
            self.assertIn("private follow-up", selected.get_element_by_id("selected-minute-passage").text_content())
            self.assertEqual(selected.xpath('//option[@selected]/@value'), [ref])
            transcript.iter_content.return_value = [b"replacement edition"]
            corrected = self.url_open(begin(passage_form())[0])
            self.assertIn("旧定位已失效", corrected.text)
            self.assertNotIn('id="selected-minute-passage"', corrected.text)
            self.assertEqual(self.url_open(cite_section).status_code, 410)
            self.owner.sudo().password = "qa-minute-manager"
            self.authenticate(self.owner.login, "qa-minute-manager")
            self.assertEqual(self.url_open(link).status_code, 404)
            self.authenticate(self.first.login, "qa-minute-only")
            data["csrf_token"] = passage_form()["csrf_token"]
            transcript.status_code = 403
            self.assertIn("无法导出", self.url_open(begin()[0]).text)
            transcript.status_code = 400
            for error_code, notice in ((2091003, "正在生成"), (2091004, "已在飞书移除")):
                transcript.iter_content.return_value = iter([json.dumps({"code": error_code}).encode()])
                self.assertIn(notice, self.url_open(begin()[0]).text)
            callback, _ = begin()
            self.assertIn("未获得飞书授权", self.url_open(callback.replace("code=fixture", "error=access_denied")).text)
            self.assertEqual(vendor.get.call_count, 6)
            callback, _ = begin()
            item._revise("同一链接的新版本 " + url, fields.Datetime.now())
            self.assertNotIn(link, self.url_open(topic_url).text)
            self.assertEqual(self.url_open(callback).status_code, 404)
            self.assertEqual(vendor.get.call_count, 6)
            callback, _ = begin()
            def withdraw_while_reading(*_):
                item._revise("", fields.Datetime.now())
                return "withdrawn private transcript"
            with patch.object(feishu_minutes, "read_transcript", side_effect=withdraw_while_reading):
                hidden = self.url_open(callback)
                self.assertEqual(hidden.status_code, 404)
                self.assertNotIn("withdrawn private transcript", hidden.text)

    def test_follow_reply_to_current_shared_parent(self):
        group_model = self.model
        groups = group_model._feishu_groups(self.org)["groups"]
        for group in groups:
            group_model._feishu_groups(self.org, choice=group["key"])
        other, source = group_model._current(self.org).sorted("channel")
        sent = (feishu.epoch(fields.Datetime.now()) + 2) * 1000
        def deliver(group, key, text, **kwargs):
            event = {"chat_id": group.channel, "message_id": key, "msg_type": "text",
                     "create_time": str(sent), "sender": {"sender_type": "user"},
                     "body": {"content": json.dumps({"text": text})}, **kwargs}
            self.env["waveacross.source.message"].sudo()._receive_feishu(group, event)

        deliver(other, "om_parent", "Another group's message")
        deliver(source, "om_reply", "We repeated the measurement.", parent_id="om_parent", root_id="om_topic")
        rows = self.env["waveacross.source.message"].sudo()
        child = rows.search([("source_id", "=", source.id)]).ensure_one()
        self.first.sudo().password = "qa-reply-only"
        self.authenticate(self.first.login, "qa-reply-only")
        page = self.url_open("/my/waveacross/sources?org=" + self.org.external_key)
        doc = html.fromstring(page.content)
        self.assertEqual(doc.get_element_by_id(f"message-{child.id}").xpath('.//a[text()="在地图查看"]/@href'),
                         [f"/my/waveacross/map?org={self.org.external_key}&message={child.id}#map"])
        href = doc.xpath('//a[text()="查看回复上下文"]/@href')[0]
        self.assertEqual(href, source._citation(child.id)["href"])
        def original():
            return html.fromstring(self.url_open(href).content).get_element_by_id("original-message")
        def status(stamp):
            return self.url_open(href, headers={"X-WaveAcross-Evidence": stamp}).status_code

        waiting = original()
        self.assertIn("回复对象当前不可见", waiting.text_content())
        self.assertNotIn("Another group's message", waiting.text_content())
        deliver(source, "om_topic", "Root question")
        deliver(source, "om_parent", "Please repeat the measurement.")
        self.assertEqual(status(waiting.get("data-evidence-stamp")), 409)
        visible = original()
        self.assertIn("Please repeat the measurement.", visible.text_content())
        self.assertNotIn("Root question", visible.text_content())
        parent_href = visible.xpath('.//a[text()="回复的消息 · 查看当前原文"]/@href')[0]
        parent = html.fromstring(self.url_open(parent_href).content).get_element_by_id("original-message")
        self.assertIn("Please repeat the measurement.", parent.text_content())
        deliver(source, "om_parent", "Repeat this twice.", update_time=str(sent + 1))
        self.assertEqual(status(visible.get("data-evidence-stamp")), 409)
        corrected = original()
        self.assertIn("Repeat this twice.", corrected.text_content())
        deliver(source, "om_parent", "", deleted=True)
        self.assertEqual(status(corrected.get("data-evidence-stamp")), 409)
        self.assertEqual(self.url_open(parent_href).status_code, 404)
        self.assertNotIn("Repeat this twice.", original().text_content())
        source._stop("QA")
        self.assertEqual(self.url_open(href).status_code, 404)


@tagged("post_install", "-at_install")
class TestFeishuPortal(FeishuFixture, HttpCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.owner = new_test_user(cls.env, login="qa-fs", password="qa-local-only", groups="base.group_portal")
        reviewer = new_test_user(cls.env, login="qa-fs-review", groups="waveacross_governance.group_platform_reviewer")
        cls.org = cls.env["waveacross.organization"].with_user(cls.owner).create({"name": "QA", "proof": "test"})
        cls.org.with_user(reviewer)._transition("approve", "test")
        cls.org = cls.org.sudo()

    def test_owner_chooses_without_reading_or_receiving_credentials(self):
        self.authenticate(self.owner.login, "qa-local-only")
        path = "/my/waveacross/sources"
        org = self.org.external_key
        page = self.url_open(path + "?org=" + org)
        self.assertIn("连接飞书群", page.text)
        self.assertFalse(self.calls)
        with patch.dict(self.apps, clear=True):
            unbound = self.url_open(path + "?org=" + org)
            self.assertIn("--register-feishu-org " + org, unbound.text)
            self.assertNotIn("授权并开始同步", unbound.text)
        self.assertFalse(self.calls)
        token = html.fromstring(page.content).xpath('//input[@name="csrf_token"]/@value')[0]
        data = {"org": org, "csrf_token": token}
        picker = self.url_open(path, data=data)
        for sensitive in (self.app["secret"], self.app["id"], "qa-access-only", "oc_first001"):
            self.assertNotIn(sensitive, picker.text)
        choices = html.fromstring(picker.content).xpath('//select[@name="choice"]/option[@value!=""]')
        self.assertEqual(len(choices), 2)
        self.assertNotEqual(choices[0].text_content(), choices[1].text_content())
        response = self.url_open(path + "/change", data={
            **data, "action": "connect_feishu", "choice": choices[0].get("value"),
        })
        self.assertIn("已连接的群", response.text)
        self.assertIn("授权补收今后的话题回复", response.text)
        current = self.model._current(self.org)
        enabled = self.url_open(path + "/change", data={**data, "action": "feishu_threads", "source": current.id})
        self.assertIn("话题回复补收自", enabled.text)
        disabled = self.url_open(path + "/change", data={**data, "action": "feishu_threads_stop", "source": current.id})
        self.assertIn("授权补收今后的话题回复", disabled.text)
        self.assertNotIn("共享消息", response.text)
        self.assertEqual(self.model._current(self.org).channel, "oc_first001")
        self.assertNotIn("上次收到飞书事件", response.text)
        self.model.sudo()._push_feishu(org, self.app["id"], self.app["binding"], {
            "chat_id": "oc_first001", "message_id": "om_live", "msg_type": "text",
            "sender": {"sender_type": "user"}, "body": {"content": json.dumps({"text": "private content"})},
            "create_time": (feishu.epoch(fields.Datetime.now()) + 1) * 1000,
        })
        refreshed = self.url_open(path + "?org=" + org)
        self.assertIn("上次收到飞书事件", refreshed.text)
        self.assertNotIn("private content", refreshed.text)
        self.assertEqual(self.url_open(f"/my/waveacross/map/{org}/messages").status_code, 404)
        second = self.url_open(path + "/change", data={
            **data, "action": "connect_feishu", "choice": choices[1].get("value"), "threads": "yes",
        })
        self.assertIn("话题回复补收自", second.text)
        opted_in = (self.model._current(self.org) - current).ensure_one()
        self.assertEqual(opted_in.feishu_threads_since, opted_in.since)
