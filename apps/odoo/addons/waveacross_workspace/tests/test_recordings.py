"""Real Odoo memberships and portal. Replace only the external meeting provider."""

from datetime import datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import MagicMock, Mock, patch

from lxml import html
from odoo import fields
from odoo.exceptions import AccessError, UserError
from odoo.tests import HttpCase, tagged

from .. import meet, teams, tencent, zoom
from ..recordings import RateLimited
from .test_verification import TrustedMembers

KEY = "1" * 48
ROW = {"id": "file_a", "title": "研究组周会", "at": "2026-06-20T10:00:00+08:00", "pending": False}


class TestRecordings(TrustedMembers):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # A pending job in a different fixture must not consume the mocked response.
        cls.env["waveacross.source.message"].search([("card_state", "=", "pending")]).write({"card_state": False})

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

    def enable_recaps(self):
        settings = self.env["ir.config_parameter"].sudo()
        settings.set_str("waveacross.summary_model", "test")
        settings.set_bool("waveacross.call_recaps", True)

    def test_late_minutes_require_support_beside_the_named_topic(self):
        from ..topic_ranking import rank_evidence

        rows = [{"title": "AI"}, {"title": "维修站"}]
        minutes = "Explain the whole agenda. " * 30 + "ＡＩ: queues are shorter."
        with patch("waveacross_runtime.inference.related_topic", return_value=0) as rank:
            self.assertEqual(rank_evidence(self.org, minutes, rows, 0, recording=True), (0, []))
            query = rank.call_args.args[0]
            self.assertIn("queues are shorter", query)
            self.assertNotIn("ai:", query)
            self.assertLessEqual(len(query), 360)
            rank.return_value = 1
            self.assertIsNone(rank_evidence(self.org, minutes, rows, 0, recording=True)[0])
            rank.return_value = None
            self.assertIsNone(rank_evidence(self.org, minutes, rows, 0, recording=True)[0])
            rank.reset_mock()
            self.assertEqual(rank_evidence(self.org, "维修站 " + minutes, rows, 0, recording=True), (None, rows))
            rank.assert_not_called()
            rank_evidence(self.org, minutes, rows, 0)
            self.assertEqual(rank.call_args.args[0], minutes)

    def test_shared_minutes_enter_opted_in_topic_queue(self):
        settings = self.env["ir.config_parameter"].sudo()
        settings.set_bool("waveacross.topic_matching", True)
        ledger = self.env["waveacross.publication"].with_user(self.second)
        topic = ledger._first(self.peer, dict(ledger._new_form(), title="Repair hours", finding="Thirty minutes",
                                              conditions="Saturday", next="Check the queue", confirm_publish="yes"))
        self.source._set_matching(True, True)
        self.assertFalse(self.item.match_due)
        record = dict(ROW, id="second", title="Repair hours review", at=fields.Datetime.now().isoformat()+"+00:00")
        item = self.source._share_minutes(self.mine, record, "Fifteen minutes this Saturday.")
        self.assertTrue(item.match_due)
        messages = self.env["waveacross.source.message"]
        with patch("waveacross_runtime.inference.related_topic", return_value=0) as rank:
            item.recording_paused = True
            messages._match_incoming()
            self.assertTrue(item.match_due)
            rank.assert_not_called()
            item.recording_paused = False
            messages._match_incoming()
            self.assertEqual(rank.call_args.args[0], record["title"]+"\n"+item.body)
            duplicate = self.source._share_minutes(self.mine, record, item.body)
            self.assertEqual(duplicate, item)
            self.assertFalse(item.match_due)
            self.assertEqual(messages._suggestions(self.org)[item.id]["topic"], topic)
            item.recording_paused = True
            self.assertNotIn(item.id, messages._suggestions(self.org))
            item.recording_paused = False
            self.source._share_minutes(self.mine, record, "Repairs took twenty minutes.")
            self.assertNotIn(item.id, messages._suggestions(self.org))
            self.assertTrue(item.match_due)
        self.source._set_matching(False)
        self.assertFalse(item.match_due)
        self.assertFalse(item.suggested_edition_id)

    def test_group_ranking_only_uses_a_live_published_meeting_excerpt(self):
        from .. import sources
        self.enable_recaps()
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.source._share_minutes(self.mine, ROW, "Telescope at dawn.\nUnselected line.", recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1"]}'):
            self.item._generate_recording_cards()
        ledger = self.env["waveacross.publication"].with_user(self.second)
        form = ledger._proposal(self.peer, item=self.item)
        values = dict(form, **form["defaults"], confirm_publish="yes")
        values["finding"] = "Only eight hours."
        topic = ledger._first(self.peer, values)
        self.source._set_matching(True, True)
        with patch("waveacross_runtime.inference.related_topic", return_value=0):
            self.item._suggest_topic()
        self.assertFalse(self.item.suggested_edition_id)
        self.patch(sources, "configured_token", lambda: "81001:" + "x" * 28)
        group = self.env["waveacross.source"].create({
            "organization_id": self.org.id, "operator_id": self.owner.id, "account": "81001",
            "username": "qa_bot", "state": "active", "channel": "-201", "name": "Night shift",
        })
        group._set_matching(True, True)
        messages = self.env["waveacross.source.message"]
        now = fields.Datetime.now()
        msg = messages._append(group, "1", "We can take the next shift.", now, now)
        with patch("waveacross_runtime.inference._embedding_revision", return_value="recording-test"), patch(
            "waveacross_runtime.inference._ollama", return_value={"embeddings": [[1], [1]]}
        ) as model:
            msg._suggest_topic()
        ranking, *comparison = model.call_args_list
        self.assertEqual(ranking.args[1], "/api/embed")
        self.assertNotIn("Telescope at dawn.", str(comparison))
        passage = ranking.args[2]["input"][1]
        self.assertIn("Telescope at dawn.", passage)
        self.assertNotIn("Unselected", passage)
        self.assertEqual(msg.suggested_edition_id.topic, topic)
        self.assertNotIn("meeting_excerpt", messages._suggestions(self.org)[msg.id])
        with patch("waveacross_runtime.inference._embedding_revision", return_value="recording-test"), patch(
            "waveacross_runtime.inference._ollama", return_value={"embeddings": [[1]]}
        ) as warm:
            msg._suggest_topic()
        self.assertEqual(warm.call_args_list[0].args[2]["input"], ["We can take the next shift."])
        self.assertEqual(msg.suggested_edition_id.topic, topic)
        self.item.recording_paused = True
        self.assertFalse(messages._suggestions(self.org))
        with patch("waveacross_runtime.inference._ollama") as model:
            msg._suggest_topic()
        model.assert_not_called()
        self.assertFalse(msg.suggested_edition_id)

    def test_recording_correction_keeps_both_line_links_and_expires_with_source(self):
        self.enable_recaps()
        texts = ["Hawaii started at 11:00.", "Correction: Hawaii started at 10:30."]
        self.source._share_minutes(self.mine, ROW, "\n".join(texts), recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1","2"]}'):
            self.item._generate_recording_cards()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        form = reviewer._proposal(self.peer, item=self.item)
        self.assertTrue(form["correction"])
        values = dict(form, **form["defaults"], adopt_1="yes", confirm_publish="yes")
        topic = reviewer._first(self.peer, dict(values, finding=""))
        view = ledger._edition(self.org.sudo(), topic)
        self.assertEqual(view["finding"], texts[1])
        row = ledger.search([("topic", "=", topic)]).ensure_one()
        self.assertNotIn("11:00", str(row._match_card(for_ranking=True)))
        self.assertEqual([q["href"].split("#")[-1] for q in view["evidence"]], ["line-1", "line-2"])
        self.env["ir.config_parameter"].set_str("waveacross.summary_model", "")
        self.assertFalse(ledger._selection(self.org, None, self.item, self.peer))
        self.assertEqual(ledger._edition(self.org.sudo(), topic)["finding"], texts[1])
        self.item.recording_paused = True
        expired = ledger._edition(self.org.sudo(), topic)
        self.assertNotIn("Hawaii", str(expired))
        self.assertIn("待重新核对", expired["finding"])

    def test_independent_correction_uses_both_live_lines_and_rechecks_the_receipt(self):
        from .. import map_agent

        self.enable_recaps()
        texts = ["Camera A recorded 8 hours.", "Correction: Camera B recorded 4 hours."]
        self.source._share_minutes(self.mine, ROW, "\n".join(texts), recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1","2"]}'):
            self.item._generate_recording_cards()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        form = reviewer._proposal(self.peer, item=self.item)
        values = dict(form, **form["defaults"], adopt_0="yes", adopt_1="yes", confirm_publish="yes")
        with self.assertRaises(UserError):
            reviewer._first(self.peer, dict(values, stamp="expired"))
        self.item.recording_paused = True
        with self.assertRaises(UserError):
            reviewer._first(self.peer, values)
        self.item.recording_paused = False
        topic = reviewer._first(self.peer, dict(values, finding=""))
        org = self.org.sudo()
        view = ledger._edition(org, topic)
        self.assertEqual(view["finding"], "\n".join(texts))
        result = map_agent.tool_result(self.peer, view)
        self.assertEqual([q["label"] for q in result["excerpts"]], ["首版依据"] * 2)
        self.assertEqual([q["text"] for q in result["excerpts"]], texts)
        reviewer._remove_shared(self.peer, topic, 1, "withhold",
                                dict(slot=0, expected=ledger._stamp(view), confirm="yes"))
        changed = ledger._edition(org, topic)
        self.assertIn("待重新核对", changed["finding"])
        self.assertNotIn(texts[0], str(map_agent.tool_result(self.peer, changed)))

    def test_full_page_supplements_and_stale_review(self):
        self.enable_recaps()
        lines = [f"Station {i} reported success." for i in range(31)]
        self.source._share_minutes(self.mine, ROW, "\n".join(lines), recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1"]}'):
            self.item._generate_recording_cards()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        form = reviewer._proposal(self.peer, item=self.item)
        self.assertEqual([n["id"] for n in form["other"]], list(range(2, 31)))
        values = dict(form, **form["defaults"], choose_lines="yes", confirm_publish="yes")
        values["finding"] = ""
        with self.assertRaises(UserError):
            reviewer._first(self.peer, values)
        with self.assertRaises(UserError):
            reviewer._first(self.peer, dict(values, include_0="yes"))
        values.update({f"include_{i}": "yes" for i in range(2, 31)})
        values["adopt_0"] = "yes"
        with self.assertRaisesRegex(UserError, "不一致"):
            reviewer._first(self.peer, dict(values, finding="\n".join(lines[1::2])))
        with self.assertRaisesRegex(UserError, "变化"), self.env.cr.savepoint():
            self.item.body = "\n".join(lines[:-1] + ["Edited"])
            reviewer._first(self.peer, values)
        topic = reviewer._first(self.peer, values)
        view = ledger._edition(self.org.sudo(), topic)
        self.assertEqual(view["finding"], "\n".join(lines[1:]))
        self.assertEqual(len(view["evidence"]), 30)

    def test_supplement_uses_original_line_numbers_and_does_not_share_other_options(self):
        self.enable_recaps()
        lines = ["Chile started at 03:00.", "", "Image 22", "Hawaii started at 11:00.",
                 "Correction: Hawaii started at 10:30.", "Unrelated.", "Please confirm the time."]
        self.source._share_minutes(self.mine, ROW, "\n".join(lines), recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["4"],"action":"6"}'):
            self.item._generate_recording_cards()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        form = reviewer._proposal(self.peer, item=self.item)
        self.assertEqual(form["points"], [lines[4]])
        self.assertTrue(form["correction"])
        self.assertEqual([n["id"] for n in form["other"]], [0, 3, 5])
        values = dict(form, **form["defaults"], adopt_0="yes", include_0="yes", confirm_publish="yes")
        values["finding"] = ""
        for key in (1, 2, 6, 7):
            with self.assertRaises(UserError):
                reviewer._first(self.peer, {**values, f"include_{key}": "yes"})
        self.item.recording_paused = True
        with self.assertRaises(UserError):
            reviewer._first(self.peer, values)
        self.item.recording_paused = False
        topic = reviewer._first(self.peer, values)
        org = self.org.sudo()
        view = ledger._edition(org, topic)
        self.assertEqual(view["finding"], "\n".join([lines[0], lines[4]]))
        self.assertNotIn("Unrelated", str(view))
        self.assertEqual([e["href"].split("#")[-1] for e in view["evidence"]], ["line-1", "line-5"])
        reviewer._remove_shared(self.peer, topic, 1, "withhold",
                                dict(slot=0, expected=ledger._stamp(view), confirm="yes"))
        changed = ledger._edition(org, topic)
        self.assertNotIn("03:00", str(changed))
        self.assertIn("待重新核对", changed["finding"])
        self.assertIsNone(ledger.search([("topic", "=", topic)])._match_card(for_ranking=True))

    def test_third_line_corrects_one_observation_without_dropping_the_other(self):
        from .. import map_agent

        self.enable_recaps()
        lines = ["气温为 2 度。", "主镜温度为 20 度。", "更正：气温为 3 度。"]
        self.source._share_minutes(self.mine, ROW, "\n".join(lines), recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1","2"]}'):
            self.item._generate_recording_cards()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        form = reviewer._proposal(self.peer, item=self.item)
        self.assertEqual(form["points"], lines)
        self.assertTrue(form["correction"])
        values = dict(form, **form["defaults"], adopt_1="yes", adopt_2="yes", confirm_publish="yes")
        with self.assertRaisesRegex(UserError, "不一致"):
            reviewer._first(self.peer, dict(values, finding="\n".join(lines[:2])))
        topic = reviewer._first(self.peer, dict(values, finding=""))
        org = self.org.sudo()
        view = ledger._edition(org, topic)
        self.assertEqual(view["finding"], "\n".join(lines[1:]))
        self.assertEqual([q["excerpt"] for q in view["evidence"]], lines)
        result = map_agent.tool_result(self.peer, view)
        self.assertEqual([q["text"] for q in result["excerpts"]], [lines[1], lines[2], lines[0]])
        self.assertEqual([q["label"] for q in result["excerpts"]], ["首版依据", "首版依据", "首版背景"])
        reviewer._remove_shared(self.peer, topic, 1, "withhold",
                                dict(slot=0, expected=ledger._stamp(view), confirm="yes"))
        part = ledger._edition(org, topic)
        self.assertEqual(part["finding"], view["finding"])
        self.assertNotIn(lines[0], str(map_agent.tool_result(self.peer, part)))
        reviewer._remove_shared(self.peer, topic, 1, "withhold",
                                dict(slot=2, expected=ledger._stamp(part), confirm="yes"))
        changed = ledger._edition(org, topic)
        self.assertIn("待重新核对", changed["finding"])
        self.assertNotIn(lines[2], str(map_agent.tool_result(self.peer, changed)))

    def test_correction_rewrite_is_independent_of_quoted_fields(self):
        self.enable_recaps()
        self.source._share_minutes(self.mine, ROW, "主镜温度是 20 度。\n更正：交接时间为 10:30。", recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1","2"]}'):
            self.item._generate_recording_cards()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        form = reviewer._proposal(self.peer, item=self.item)
        values = dict(form, **form["defaults"], adopt_0="yes", adopt_1="yes", confirm_publish="yes")
        finding = "本次记录涉及两项不同指标。"
        topic = reviewer._first(self.peer, dict(values, finding=finding))
        self.item.recording_paused = True
        view = ledger._edition(self.org.sudo(), topic)
        self.assertEqual(view["finding"], finding)
        self.assertNotIn("10:30", str(view))

    def test_recording_and_two_challenges_preserve_live_lineage(self):
        from .. import map_agent, sources
        self.enable_recaps()
        self.source._share_minutes(self.mine, ROW, "Measured eight hours.\n\nOnly four hours at 5°C.\nPlease verify the cold start.", recap=True)
        result = '{"points":["1","2"],"action":"3"}'
        with patch("waveacross_runtime.inference.structured_local_chat", return_value=result):
            self.item._generate_recording_cards()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        org = self.org.sudo()
        form = reviewer._proposal(self.peer, item=self.item)
        values = dict(form, **form["defaults"], confirm_publish="yes")
        self.item.recording_paused = True
        with self.assertRaises(UserError):
            reviewer._first(self.peer, values)
        self.item.recording_paused = False
        topic = reviewer._first(self.peer, values)
        self.patch(sources, "configured_token", lambda: "81001:" + "x" * 28)
        reader = ledger.with_user(self.first)
        self.assertEqual(reader._published_from_meeting(self.mine, item=self.item)["version"], 1)
        self.env["waveacross.contact"].with_user(self.second)._respond(
            self.peer, ledger._edition(org, topic), "open")
        self.assertEqual(reader._published_from_meeting(self.mine, item=self.item)["available"], 1)
        self.assertEqual(reviewer._published_from_meeting(self.peer, item=self.item)["available"], 0)
        group = self.env["waveacross.source"].create({
            "organization_id": org.id, "operator_id": self.owner.id, "account": "81001",
            "username": "qa_bot", "state": "active", "channel": "-201", "name": "Bench",
        })
        checks = self.env["waveacross.verification"]
        reviews = checks.with_user(self.second)
        drafts = self.env["waveacross.revision.draft"].with_user(self.second)
        source_rows = []
        for version in (1, 2):
            stamp = fields.Datetime.now()
            msg = self.env["waveacross.source.message"].create({
                "source_id": group.id, "external_id": str(version), "sent_at": stamp,
                "revision": stamp, "body": f"Exception {version}",
            })
            source_rows.append(msg)
            rev = group._citation(msg.id)["revision"]
            checks.with_user(self.first)._decide(self.mine, topic, version, "cite", {
                "source": group.id, "kind": "challenge", "message": msg.id, "revision": rev})
            ref = reviews._to_review(self.peer).ensure_one()
            reviews._decide(self.peer, topic, version, "accept", dict(
                record_id=ref.id, category=ref.report, revision=rev, note=f"Limit {version}"))
            data = ledger._edition(org, topic)
            reports = reviews._for_version(self.peer, topic, version)
            draft = drafts._prepare(self.peer, data, reports)[ref.id]
            values = {key: text for key, _, _, text in draft["sections"]}
            self.assertIn(f"Limit {version}", values["finding"])
            values.update(expected=draft["token"], record_id=ref.id)
            drafts._save(self.peer, data, values)
            self.assertNotIn("Please verify", str(drafts.sudo().search([("citation_id", "=", ref.id)]).edits))
            values.update(expected=drafts._prepare(self.peer, data, reports)[ref.id]["token"], confirm_publish="yes")
            self.assertEqual(drafts._publish(self.peer, data, values), version + 1)
        latest = ledger._edition(org, topic)
        published = reader._published_from_meeting(self.mine, item=self.item)
        self.assertEqual((published["topic"], published["version"]), (topic, 3))
        self.assertEqual(published["finding"], latest["finding"])
        self.assertEqual(published["available"], 0)
        with self.assertRaises(AccessError):
            reviewer._published_from_meeting(self.mine, item=self.item)
        self.item.recording_paused = True
        self.assertFalse(reader._published_from_meeting(self.mine, item=self.item))
        self.item.recording_paused = False
        head = ledger.sudo().search([("organization_id", "=", org.id), ("topic", "=", topic), ("current", "=", True)])
        self.assertTrue(head._seed())
        self.assertNotIn("meeting_excerpt", head._match_card(for_ranking=True))
        self.assertEqual([e["excerpt"] for e in latest["evidence"]],
                         ["Exception 2", "Exception 1", "Measured eight hours.", "Only four hours at 5°C."])
        self.assertEqual([e.get("from_version") for e in latest["evidence"]], [None, 2, 1, 1])
        rows = ledger._directory(org, {})["items"]
        reviews._map_origins(self.peer, rows)
        self.assertEqual({e["source"] for e in rows[0]["origins"]}, {m.id for m in source_rows + [self.item]})
        key = map_agent.reference(self.peer, "test", latest)
        def evidence():
            row = map_agent.current_finding(self.peer, "test", key, evidence=True)
            return map_agent.tool_result(self.peer, row)
        result = evidence()
        self.assertEqual(len(result["excerpts"]), 3)
        self.assertFalse(result["needs_review"])
        self.assertNotIn("早期记录", result["excerpts"][0]["label"])
        self.assertIn("早期记录 · v2", result["excerpts"][1]["label"])
        self.assertIn("早期记录 · 首版依据", result["excerpts"][2]["label"])
        self.assertFalse(result["sources"])
        href = self.source._citation(self.item.id)["href"]
        self.assertEqual(result["excerpts"][-1]["href"], f"{href}&line=1#line-1")
        self.assertTrue(latest["evidence"][-1]["href"].endswith("#line-3"))
        self.assertEqual(len(map_agent.tool_result(self.peer, latest, limit=4)["excerpts"]), 4)
        self.assertIn("Limit 1", latest["versions"][1]["change"])
        comparison = ledger._previous_changes(org, latest)
        self.assertIn("Limit 1", str(comparison))
        self.assertIn("Limit 2", str(comparison))
        with self.assertRaises(UserError):
            reviewer._remove_shared(self.peer, topic, 3, "withhold",
                                    dict(slot=1, confirm="yes", expected=ledger._stamp(latest)))
        source_rows[0]._revise("Correction", stamp)
        self.assertNotIn("Exception 1", str(ledger._edition(org, topic)))
        self.assertNotIn("Exception 1", str(evidence()))
        second = ledger._edition(org, topic, 2)
        self.assertNotIn("Limit 1", str(second))
        comparison = ledger._previous_changes(org, ledger._edition(org, topic))
        self.assertNotIn("Limit 1", str(comparison))
        self.assertIn("待重新核对", str(comparison))
        self.assertIn("Limit 2", str(comparison))
        self.assertIn("待重新核对", second["finding"])
        self.assertNotIn("Limit 1", str(ledger._edition(org, topic)))
        self.assertIn("Exception 2", str(ledger._edition(org, topic)))
        self.item._revise(False, stamp)
        group.state = "stopped"
        self.assertFalse(map_agent.current_finding(self.peer, "test", key, evidence=True))
        hidden = str([ledger._edition(org, topic, i) for i in (1, 2, 3)] + [ledger._directory(org, {}),
            ledger._digest(org, topic, "2020-01-01", "2099-01-01")])
        for text in ("Limit 2", "Exception 2", "Measured eight hours", "Only four hours", "Please verify", ROW["title"]):
            self.assertNotIn(text, hidden)

    def test_old_review_does_not_silently_publish_the_second_point(self):
        self.enable_recaps()
        self.source._share_minutes(self.mine, ROW, "Indoor result\nCold result", recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1","2"]}'):
            self.item._generate_recording_cards()
        org = self.org.sudo()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        form = reviewer._proposal(self.peer, item=self.item)
        old = ledger._selection(org, None, self.item, slots=[True])
        values = dict(form, **form["defaults"], confirm_publish="yes")
        with self.assertRaises(UserError):
            reviewer._first(self.peer, dict(values, stamp=old["stamp"]))
        row = ledger.create(dict(organization_id=org.id, topic=form["topic"], version=1,
                                 current=True, withdrawn=False, published_at="2026-06-20T10:00:00Z",
                                 seed_recording_id=self.item.id, seed_revision=old["stamp"],
                                 payload=dict(title="", finding="", next="", conditions="")))
        data = ledger._edition(org, row.topic)
        self.assertEqual(data["finding"], "Indoor result")
        self.assertEqual(len(data["evidence"]), 1)
        self.assertNotIn("Cold result", str(data))

    def test_retaining_one_verbatim_point_does_not_copy_it_into_the_ledger(self):
        self.enable_recaps()
        self.source._share_minutes(self.mine, ROW, "Indoor result\nCold result", recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1","2"]}'):
            self.item._generate_recording_cards()
        ledger = self.env["waveacross.publication"]
        reviewer = ledger.with_user(self.second)
        form = reviewer._proposal(self.peer, item=self.item)
        values = dict(form, **form["defaults"], confirm_publish="yes")
        values["finding"] = "Cold result"
        topic = reviewer._first(self.peer, values)
        self.assertNotIn("Cold result", str(ledger.search([("topic", "=", topic)]).payload))
        org = self.org.sudo()
        data = ledger._edition(org, topic)
        self.assertEqual(data["finding"], "Cold result")
        self.item._revise("Different finding", fields.Datetime.now())
        self.assertNotIn("Cold result", str(ledger._edition(org, topic)))
        self.assertNotIn("Indoor result", str(ledger._digest(org, topic, "2020", "2099")))

    def test_confirmed_quotes_only_and_optional_actions(self):
        self.enable_recaps()
        self.assertFalse(self.item.card_state)
        body = "观察到低温启动失败。\n\n03:01  下一步需要复测十次。"
        self.source._share_minutes(self.mine, ROW, body, recap=True)
        self.assertEqual(self.item.card_state, "pending")
        generation = self.source._map_revision()
        output = '{"points":["1"],"action":"2"}'
        with patch("waveacross_runtime.inference.structured_local_chat", return_value=output) as model:
            self.item._generate_recording_cards()
            self.assertNotIn(ROW["title"], model.call_args.args[3])
        self.assertNotIn("复测", str(self.item.card_refs))
        self.assertNotEqual(generation, self.source._map_revision())
        delta = self.source._map_changes(generation)
        self.assertEqual(delta["items"][0]["card"], self.item._shared_card())
        self.assertEqual(delta["items"][0]["original"], self.source._citation(self.item.id)["href"])
        self.assertEqual(self.item._shared_card(), {"points": [0], "follow": 2})
        self.assertFalse(self.reminders._mine(self.peer))
        self.reminders._set(self.peer, False, "day", recording=self.item)
        self.item.recording_paused = True
        self.assertFalse(self.item._shared_card())
        self.assertFalse(self.reminders._mine(self.peer))
        self.item.recording_paused = False
        self.source._share_minutes(self.mine, ROW, "无需重试，已完成。")
        self.assertFalse(self.reminders._mine(self.peer))
        self.assertFalse(self.item.card_refs)
        self.assertFalse(self.item.card_state)

    def test_reader_departure_retires_only_their_reminders(self):
        self.reminders._set(self.peer, False, "day", recording=self.item)
        self.reminders.with_user(self.first)._set(self.mine, False, "hour", recording=self.item)
        self.peer.with_user(self.owner)._transition("revoke", reason="left the team")
        self.assertFalse(self.reminders.sudo().search_count([("membership_id", "=", self.peer.id)]))
        self.assertEqual(self.reminders.with_user(self.first)._mine(self.mine).recording_id, self.item)
        self.assertTrue(self.source._citation(self.item.id))

    def test_queued_edit_withdrawal_and_disconnect_cancel_inference(self):
        self.enable_recaps()
        self.source._share_minutes(self.mine, ROW, "请复测", recap=True)
        self.item._revise(False, fields.Datetime.now())
        with patch("waveacross_runtime.inference.structured_local_chat") as model:
            self.item._generate_recording_cards()
            self.source._share_minutes(self.mine, ROW, "请复测", recap=True)
            self.source._stop("test")
            self.item._generate_recording_cards()
            model.assert_not_called()
        self.assertFalse(self.item.card_refs)

    def test_no_finding_is_ready_without_an_empty_card(self):
        self.enable_recaps()
        self.source._share_minutes(self.mine, ROW, "Hello\nThanks", recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":[]}'):
            self.item._generate_recording_cards()
        self.assertEqual(self.item.card_state, "ready")
        self.assertFalse(self.item._shared_card())
        self.assertTrue(self.source._citation(self.item.id))
        self.assertFalse(self.env["waveacross.publication"].with_user(self.second)._proposal(self.peer, item=self.item))

    def test_fabrication_is_rejected_and_model_can_retry(self):
        self.enable_recaps()
        self.source._share_minutes(self.mine, ROW, "请复测", recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["新结论"]}'):
            self.item._generate_recording_cards()
        self.assertEqual(self.item.card_state, "failed")
        self.assertFalse(self.item._shared_card())
        self.item._set_card(True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"action":"1"}'):
            self.item._generate_recording_cards()
        self.assertEqual(self.item._shared_card(), {"points": [], "follow": 0})
        self.source._share_minutes(self.mine, ROW, "请复测")
        self.assertFalse(self.item._shared_card())

    def test_declining_an_action_does_not_point_to_recording_line_zero(self):
        self.enable_recaps()
        self.source._share_minutes(self.mine, ROW, "Please check the dome.\n\nThe roof closed.", recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"action":"0","points":["2"]}'):
            self.item._generate_recording_cards()
        self.assertEqual(self.item._shared_card(), {"points": [2], "follow": None})
        form = self.env["waveacross.publication"].with_user(self.second)._proposal(self.peer, item=self.item)
        self.assertEqual(form["defaults"]["finding"], "The roof closed.")
        self.assertNotIn("Please check", form["defaults"]["next"])

    def test_map_page_stops_before_large_utf8_body_and_preserves_cursor(self):
        later = self.source._share_minutes(self.mine, dict(ROW, id="large"), "测" * 180000)
        last = self.source._share_minutes(self.mine, dict(ROW, id="last"), "最后一条")
        batch = self.item | later | last
        first = batch._map_page("test", 1000)
        self.assertEqual(first["next"], self.item.id)
        self.assertEqual(len(first["items"]), 1)
        second = batch[1:]._map_page("test", 1000)
        self.assertEqual(second["next"], later.id)
        self.assertEqual(second["items"][0]["body"], later.body)
        self.assertIsNone(last._map_page("test", 1000)["next"])
        self.assertEqual((self.item | last)._map_page("test", 1)["next"], self.item.id)
        self.assertIsNone(self.item.browse()._map_page("test", 1000)["next"])

    def test_map_changes_combine_edits_and_appends_without_retaining_text(self):
        self.env["ir.config_parameter"].sudo().set_bool("waveacross.call_recaps", False)
        first = self.source._map_revision()
        self.item._revise("First edit", fields.Datetime.now())
        second = self.source._map_revision()
        self.item._revise("Final edit", fields.Datetime.now())
        last = self.source._share_minutes(self.mine, dict(ROW, id="new"), "Added")
        for version in (first, second):
            delta = self.source._map_changes(version)
            self.assertEqual(delta["revision"], self.source._map_revision())
            self.assertEqual([item["body"] for item in delta["items"]], ["Final edit", "Added"])
            self.assertFalse(delta["next"])
        self.assertNotIn("edit", str(self.source.map_edits))
        self.assertTrue(self.source._map_changes("missing:0")["reset"])
        self.assertTrue(self.source.browse()._map_changes(first)["reset"])
        self.enable_recaps()
        self.assertTrue(self.source._map_changes(first)["reset"])
        current = self.source._map_revision()
        last._revise(False, fields.Datetime.now())
        self.assertTrue(self.source._map_changes(current)["reset"])
        self.assertFalse(self.source.map_edits)

    def test_map_changes_are_bounded_and_require_a_continuous_chain(self):
        original = self.source._map_revision()
        for i in range(65):
            self.item._revise(str(i), fields.Datetime.now())
        self.assertEqual(len(self.source.map_edits), 64)
        self.assertTrue(self.source._map_changes(original)["reset"])
        current = self.source._map_revision()
        self.source._messages_changed()
        self.assertTrue(self.source._map_changes(current)["reset"])
        current = self.source._map_revision()
        self.item._revise("测" * 180000, fields.Datetime.now())
        self.source._share_minutes(self.mine, dict(ROW, id="another"), "New")
        self.assertTrue(self.source._map_changes(current)["reset"])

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

    def test_private_note_watch_reconciles_both_lists_before_withdrawal(self):
        now = fields.Datetime.now()
        self.source._watch(self.mine, True, tencent_notes=True)
        self.source.write({"watch_since": now - timedelta(hours=1), "tencent_notes_since": now - timedelta(minutes=10)})
        row = dict(ROW, at=(now - timedelta(minutes=5)).isoformat() + "Z")
        note = dict(row, id="yuanbao:file_a", title="独立元宝笔记")
        alerts = self.env["waveacross.recording.alert"].with_user(self.first)
        empty = {"items": [], "next": ""}
        pages = [
            {"items": [note, dict(note, id="yuanbao:no-time", at=""),
                       dict(note, id="yuanbao:older", at=(now - timedelta(minutes=11)).isoformat() + "Z")], "next": "n2"},
            {"items": [note], "next": ""},
            {"items": [dict(note, title="已修正标题")], "next": ""},
            empty,
        ]
        with patch.object(tencent.cli, "recordings", return_value={"items": [row], "next": ""}), \
             patch.object(tencent.cli, "notes", side_effect=pages) as notes, \
             patch.object(tencent.cli, "minutes") as body:
            self.source._scan_recordings(now)
            self.assertEqual(self.source.sync_cursor["stream"], "yuanbao")
            self.source._scan_recordings(now + timedelta(seconds=1))
            self.source._scan_recordings(now + timedelta(seconds=2))
            self.assertEqual(notes.call_args_list[0].args[1], notes.call_args_list[1].args[1])
            self.assertEqual(notes.call_args.args[-1], "n2")
            self.assertCountEqual(alerts._unread(self.mine).mapped("external_id"), [row["id"], note["id"]])
            self.assertFalse(alerts.with_user(self.second)._unread(self.peer))
            self.source._mark_opened(row)
            self.source._scan_recordings(now + timedelta(minutes=1))
            self.assertEqual(alerts._unread(self.mine).title, note["title"])
            self.source._scan_recordings(now + timedelta(minutes=1, seconds=1))
            self.assertEqual(alerts._unread(self.mine).title, "已修正标题")
            self.source._scan_recordings(now + timedelta(minutes=2))
            self.source._scan_recordings(now + timedelta(minutes=2, seconds=1))
            self.assertFalse(alerts._unread(self.mine))
            body.assert_not_called()
        with patch.object(tencent.cli, "recordings", return_value={"items": [row, dict(row, id="other")], "next": ""}), \
             patch.object(tencent.cli, "notes", return_value={"items": [note], "next": "more"}):
            self.source._scan_recordings(now + timedelta(minutes=3))
            self.source._scan_recordings(now + timedelta(minutes=3, seconds=1))
            self.assertCountEqual(alerts._unread(self.mine).mapped("external_id"), ["other", note["id"]])
            self.source._watch_notes(self.mine, False)
            self.assertFalse(self.source.sync_cursor)
            self.assertEqual(alerts._unread(self.mine).external_id, "other")
            self.assertTrue(self.source.watch_since)
        self.source._watch(self.mine, False)
        self.assertFalse(self.source.tencent_notes_since)
        self.source._watch(self.mine, True)
        self.source.watch_since = now - timedelta(hours=1)
        with patch.object(tencent.cli, "recordings", return_value=empty), patch.object(tencent.cli, "notes") as notes:
            self.source._scan_recordings(now)
            self.source._mark_opened(note)
            notes.assert_not_called()
            self.assertFalse(self.source.sync_cursor)
            self.assertFalse(alerts.sudo().search_count([("source_id", "=", self.source.id)]))

    def test_tencent_quota_preserves_history_cursor_and_delays_events(self):
        now = fields.Datetime.now()
        window = {"start": (now - timedelta(hours=1)).isoformat(), "end": now.isoformat(), "page": "page2"}
        self.source.write({"watch_since": now - timedelta(days=1), "watch_due": now,
                           "sync_cursor": window})
        with patch.object(tencent.cli, "recordings", side_effect=tencent.RateLimited(3600)) as read:
            self.model._poll_recordings()
            self.assertEqual(self.source.sync_cursor, window)
            self.assertGreater(self.source.read_after, now)
            self.assertEqual(self.source.watch_due, self.source.read_after)
            self.model._wake_recordings(self.source.id, self.source.account)
            self.assertEqual(self.source.recent_due, self.source.read_after)
            self.model._poll_recordings()
            read.assert_called_once()
            self.assertEqual(read.call_args.args[1], "page2")

    def test_recent_event_interrupts_history_without_reverting_or_reopening_alerts(self):
        alerts = self.env["waveacross.recording.alert"].with_user(self.first)
        now = fields.Datetime.now()
        before = now - timedelta(days=2)
        when = now - timedelta(hours=1)
        self.source.write({"watch_since": before, "watch_due": now})
        old = dict(ROW, id="old", at=before.isoformat() + "Z")
        current = dict(ROW, id="current", title="新标题", at=when.isoformat() + "Z")
        latest = dict(ROW, id="latest", at=now.isoformat() + "Z")
        with patch.object(
            tencent.cli,
            "recordings",
            side_effect=[
                {"items": [old], "next": "history-2"},
                {"items": [current, latest], "next": "recent-2"},
                {"items": [current], "next": ""},
                {"items": [dict(current, title="迟到的旧标题"), latest], "next": ""},
            ],
        ) as calls:
            self.source._scan_recordings(now - timedelta(minutes=1))
            history = self.source.sync_cursor
            self.model._wake_recordings(self.source.id, KEY)
            self.model._poll_recordings()
            self.assertEqual(self.source.sync_cursor, history)
            self.assertEqual(self.source.recent_cursor["page"], "recent-2")
            self.assertEqual(len(alerts._unread(self.mine)), 3)
            self.source._mark_opened(latest)
            self.model._wake_recordings(self.source.id, KEY)
            self.model._wake_recordings(self.source.id, KEY)
            self.assertTrue(self.source.recent_cursor["again"])
            self.model._poll_recordings()
            self.assertGreater(self.source.recent_due, now)
            self.assertFalse(self.source.recent_cursor)
            self.model._poll_recordings()
            self.assertFalse(self.source.sync_cursor)
            pages = calls.call_args_list
            self.assertEqual([c.args[1] for c in pages], ["", "", "recent-2", "history-2"])
            self.assertEqual(pages[0].kwargs, pages[3].kwargs)
            self.assertEqual(pages[1].kwargs, pages[2].kwargs)
            self.assertNotEqual(pages[0].kwargs, pages[1].kwargs)
            self.assertEqual(set(alerts._unread(self.mine).mapped("title")), {"新标题", old["title"]})

    def test_resume_original_page_size_backoff_and_restart_expired_cursor(self):
        now = fields.Datetime.now()
        since = now - timedelta(days=1)
        state = {"start": since.isoformat(), "end": now.isoformat(), "page": "before-upgrade"}
        self.source.write({"watch_since": since, "watch_due": now, "sync_cursor": state})
        with patch.object(
            tencent.cli,
            "recordings",
            side_effect=[OSError(), ValueError("expired token"), {"items": [], "next": ""}],
        ) as calls:
            self.model._poll_recordings()
            due = self.source.watch_due
            self.assertEqual(self.source.sync_cursor["page"], state["page"])
            self.model._wake_recordings(self.source.id, KEY)
            self.model._poll_recordings()
            self.assertEqual(calls.call_count, 1)
            self.assertEqual(self.source.watch_due, due)
            self.source.watch_due = now
            self.model._poll_recordings()
            self.assertFalse(self.source.sync_cursor)
            self.source.watch_due = now
            self.model._poll_recordings()
            self.assertFalse(self.source.problem)
            self.assertEqual([r.kwargs["page_size"] for r in calls.call_args_list], [20, 20, 30])
            self.assertEqual(
                [r.args[1] for r in calls.call_args_list], ["before-upgrade", "before-upgrade", ""]
            )

    def test_long_history_catches_up_with_the_listener_off(self):
        now = fields.Datetime.now()
        self.source.write({"watch_since": now - timedelta(days=10), "watch_due": now})
        alerts = self.env["waveacross.recording.alert"].with_user(self.first)
        pages = []

        def fetch(_, cursor, *, window, page_size):

            start, end = map(datetime.fromisoformat, window)
            if end - start <= timedelta(hours=6):
                pages.append("recent")
                return {
                    "items": [dict(ROW, id="arrived", at=(now + timedelta(seconds=15)).isoformat() + "Z")],
                    "next": "",
                }
            pages.append("history")
            offset = int(cursor or 0)
            entries = [
                dict(ROW, id=f"past-{i}", at=(now - timedelta(days=1, seconds=i)).isoformat() + "Z")
                for i in range(offset, min(1000, offset + page_size))
            ]
            return {"items": entries, "next": str(offset + page_size) if offset + page_size < 1000 else ""}

        with patch.object(tencent.cli, "recordings", side_effect=fetch):
            for minute in range(9):
                tick = now + timedelta(minutes=minute)
                with patch.object(fields.Datetime, "now", return_value=tick):
                    for _ in range(6):
                        self.model._poll_recordings()
                    if minute == 0:
                        self.assertEqual(pages, ["history"] * 4)
                        self.assertEqual(len(alerts._unread(self.mine)), 120)
                    if minute == 2:
                        self.assertEqual(pages.index("recent"), 8)
                        self.assertIn("arrived", alerts._unread(self.mine).mapped("external_id"))
            self.assertEqual(pages.count("history"), 34)
            self.assertFalse(self.source.sync_cursor)
            self.assertEqual(len(alerts._unread(self.mine)), 1001)
            self.assertFalse(alerts.with_user(self.second)._unread(self.peer))

    def test_cron_continues_across_pages_and_retires_superseded_queries(self):
        now = fields.Datetime.now()
        self.source.write({"watch_since": now - timedelta(days=5), "watch_due": now})
        reader = self.model.with_context(ir_cron_progress_id=1)
        alert = dict(ROW, id="soon-gone", at=(now - timedelta(minutes=10)).isoformat() + "Z")
        with (
            patch.object(
                tencent.cli,
                "recordings",
                side_effect=[
                    {"items": [alert], "next": "old-priority"},
                    {"items": [], "next": "full-page-2"},
                    {"items": [], "next": ""},
                ],
            ),
            patch.object(type(self.env["ir.cron"]), "_commit_progress", return_value=10) as progress,
        ):
            self.source._scan_recordings(now - timedelta(minutes=2), recent=True)
            self.source.recent_due = now + timedelta(minutes=2)
            reader._poll_recordings()
            progress.assert_called_once_with(1, remaining=1)
            self.assertTrue(self.source.sync_cursor)
            reader._poll_recordings()
            progress.assert_called_with(1, remaining=0)
            self.assertFalse(self.source.recent_cursor or self.source.sync_cursor)
            self.assertFalse(self.env["waveacross.recording.alert"].with_user(self.first)._unread(self.mine))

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

    def test_changed_recording_reopens_only_the_sharers_tracked_preview(self):
        now = fields.Datetime.now()
        alerts = self.env["waveacross.recording.alert"].with_user(self.first)
        self.source.watch_since = now - timedelta(hours=2)
        row = dict(ROW, at=(now - timedelta(hours=1)).isoformat() + "+00:00")
        self.source._share_minutes(self.mine, row, "Initial minutes")
        self.source._mark_opened(row)
        old = alerts.sudo().search([("source_id", "=", self.source.id), ("external_id", "=", row["id"])])
        self.assertTrue(old)
        self.assertFalse(alerts._unread(self.mine))
        self.item.verified_at = now - timedelta(minutes=20)
        with patch.object(tencent.cli, "minutes", return_value={"minute": "Private correction"}):
            self.item._recheck_recording()
            self.item._check_recordings()
        notice = alerts._unread(self.mine)
        self.assertTrue(notice.changed_minutes)
        self.assertEqual(notice.title, row["title"])
        self.assertEqual(notice._record()["id"], row["id"])
        self.assertFalse(old.exists() or self.source._citation(self.item.id))
        self.assertFalse(alerts.with_user(self.second)._unread(self.peer))
        self.assertFalse(self.item.body)
        self.source._mark_opened(row)
        self.assertFalse(alerts._unread(self.mine))
        self.assertFalse(self.source._citation(self.item.id))
        self.source._share_minutes(self.mine, row, "Private correction")
        self.assertEqual(self.source._citation(self.item.id)["text"], "Private correction")
        self.item.verified_at = now - timedelta(minutes=20)
        with patch.object(tencent.cli, "minutes", return_value={"minute": ""}):
            self.item._recheck_recording()
        self.assertFalse(self.source._citation(self.item.id) or alerts._unread(self.mine))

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
                self.item._recheck_recording()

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
    def test_provider_read_limits_use_server_retry_time(self):
        for reader, path in ((meet.MeetReader, "conferenceRecords"), (zoom.ZoomReader, "meetings"),
                             (teams.TeamsReader, "https://graph.microsoft.com/v1.0/me/calendarView")):
            for headers, seconds in (({"Retry-After": "90"}, 90), ({}, 60), ({"Retry-After": "bad"}, 60)):
                with self.subTest(provider=reader.__name__, headers=headers), patch(
                    "requests.get", return_value=Mock(status_code=429, headers=headers)
                ), self.assertRaises(RateLimited) as error:
                    reader("fixture").get(path)
                self.assertEqual(error.exception.delay, timedelta(seconds=seconds))

    def test_personal_directory_is_scoped_and_does_not_poll(self):
        model = self.env["waveacross.source"]
        org = self.org.sudo()
        self.first.password = "qa-only"
        self.authenticate(self.first.login, "qa-only")
        self.patch(tencent, "TOOL", Mock())
        self.patch(tencent, "profile", lambda _: MagicMock())
        self.patch(tencent.cli, "recordings", Mock(side_effect=AssertionError("Directory polled Tencent")))

        def directory(group):
            doc = html.fromstring(self.url_open("/my/waveacross/sources?org=" + group.external_key).content)
            [link] = doc.xpath("//a[div/strong='腾讯会议']")
            return link.text_content()

        model.with_user(self.second)._connect_meetings(self.members[self.second.id], "2" * 48)
        self.assertNotIn("管理连接", directory(org))
        member = self.members[self.first.id]
        model = model.with_user(self.first)
        model._connect_meetings(member, KEY)
        source = model._personal_meetings(member)
        self.assertIn("管理连接", directory(org))
        source._watch(member, True)
        self.assertIn("等待首次检查", directory(org))
        source.checked_at = fields.Datetime.now()
        self.assertIn("上次完整检查", directory(org))
        source._defer_reads(timedelta(hours=1))
        self.assertIn("下次可尝试读取", directory(org))
        other = self.env["waveacross.organization"].with_user(self.owner).create({"name": "Other", "proof": "QA"})
        other.with_user(self.reviewer)._transition("approve", "QA")
        self.trust(self.first, other)
        self.assertNotIn("管理连接", directory(other.sudo()))
        self.assertNotIn("下次可尝试读取", directory(other.sudo()))

    def test_yuanbao_without_recording(self):
        self.first.password = "qa-only"
        self.authenticate(self.first.login, "qa-only")
        model = self.env["waveacross.source"].with_user(self.first)
        self.patch(tencent, "TOOL", Mock())
        self.patch(tencent, "profile", lambda key: MagicMock())
        member = self.members[self.first.id]
        model._connect_meetings(member, KEY)
        source = model._personal_meetings(member)
        url = "/my/waveacross/sources/tencent"
        org = self.org.sudo().external_key
        now = fields.Datetime.now()
        note = {"minute_id": "file_a", "subject": "合成笔记", "minute_start_time": now.isoformat() + "Z"}
        content = {**note, "overview": "测试概览", "summary_points": "可核对的要点", "todos": ["私人的待办"]}
        windows = []

        def provider(_, path, args):
            if args[:2] == ["record", "search"]:
                return {"records": []}
            if args[:2] == ["meeting", "list-ended"]:
                return {"meeting_info_list": [{"subject": note["subject"], "start_time": ROW["at"], "minutes": [note]}]}
            if args[:2] == ["minutes", "search"]:
                windows.append(args[2:8])
                if "--page-token" in args:
                    self.assertEqual(args[-1], "opaque")
                    return {"minutes": [dict(note, minute_start_time="")]}
                return {"minutes": [note], "next_page_token": "opaque"}
            self.assertEqual(args, ["minutes", "get", "--minute-id", "file_a", "--todos=false"])
            return {"minutes": [content]}

        self.patch(tencent.cli, "run", provider)
        first = self.url_open(url + "?org=" + org)
        token, = html.fromstring(first.content).xpath('(//input[@name="csrf_token"])[1]/@value')

        def post(action, choice="", **options):
            return self.url_open(url, data={"org": org, "csrf_token": token, "action": action, "choice": choice, **options})

        def choice(response):
            value, = html.fromstring(response.content).xpath('//*[@name="choice"]/@value')
            return value

        self.assertIn("查看元宝笔记", first.text)
        self.assertIn('name="include_notes"', first.text)
        binding = {"binding_id": str(source.id)}
        self.assertIn('value="watch_notes"', post("watch", **binding).text)
        self.assertIn('value="unwatch_notes"', post("watch_notes", **binding).text)
        self.assertIn('value="watch_notes"', post("unwatch_notes", **binding).text)
        post("watch_notes", **binding)
        source.write({"watch_since": now - timedelta(minutes=2), "tencent_notes_since": now - timedelta(minutes=1)})
        for seconds in (1, 2, 3):
            source._scan_recordings(now + timedelta(seconds=seconds))
        alerts = self.env["waveacross.recording.alert"].with_user(self.first)
        alert, = alerts._unread(member)
        self.assertEqual(alert.external_id, "yuanbao:file_a")
        private = post("alert", str(alert.id))
        self.assertIn("可核对的要点", private.text)
        self.assertFalse(alerts._unread(member))
        messages = self.env["waveacross.source.message"].sudo()
        domain = [("source_id", "=", source.id), ("external_id", "=", "yuanbao:file_a")]
        self.assertFalse(messages.search(domain))
        self.assertIn("可核对的要点", post("share", choice(private)).text)
        windows.clear()
        post("notes")
        self.assertIn("重新打开", post("next").text)
        missing = post("preview", choice(post("notes_next")))
        self.assertEqual(windows[0], windows[1])
        self.assertNotIn("共享纪要到", missing.text)
        self.assertIn("仅可预览", missing.text)
        preview = post("history_preview", choice(post("history")))
        self.assertIn("可核对的要点", preview.text)
        self.assertNotIn("私人的待办", preview.text)
        content["overview"] = "修订概览"
        self.assertIn("有更新", post("share", choice(preview)).text)
        self.assertNotIn("修订概览", messages.search(domain).body)
        for _ in range(2):
            preview = post("preview", choice(post("notes")))
            self.assertIn("修订概览", post("share", choice(preview)).text)
        item, = messages.search(domain)
        self.assertEqual(item.body, "修订概览\n\n可核对的要点")
        content["minute_id"] = "unrelated"
        item.verified_at = fields.Datetime.now() - timedelta(hours=1)
        item._recheck_recording()
        self.assertTrue(item.recording_paused)

    def test_request_review_keeps_line_numbers_without_creating_reminders(self):
        self.second.password = "qa-review"
        self.authenticate(self.second.login, "qa-review")
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        sources = self.env["waveacross.source"].with_user(self.first)
        self.patch(tencent, "profile", lambda key: MagicMock())
        mine = self.members[self.first.id].sudo()
        sources._connect_meetings(mine, KEY)
        source = sources._personal_meetings(mine)
        item = source._share_minutes(mine, ROW, "Please check the log.\n\nPlease send the image.", recap=True)
        generation = source._map_revision()
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"action":"2"}'):
            item._generate_recording_cards()
        card = source._map_changes(generation)["items"][0]["card"]
        self.assertEqual(card, {"points": [], "follow": 2, "requestCount": 2})
        path = f"/my/waveacross/recordings/{item.id}?review=1"
        page = html.fromstring(self.url_open(path).content)
        review, = page.xpath('//details[@id="requests" and @open]')
        first, second = review.xpath('.//a/@href')
        self.assertTrue(first.endswith("&line=1#line-1"))
        self.assertTrue(second.endswith("&line=3#line-3"))
        self.assertEqual(review.text_content().count("建议跟进"), 1)
        self.assertFalse(self.env["waveacross.followup"].with_user(self.second)._mine(self.members[self.second.id]))
        token = review.xpath('.//input[@name="csrf_token"]/@value')[0]
        keys = review.xpath('.//input[@name="request_key"]/@value')
        self.assertEqual(len(set(keys)), 2)

        def remind(key, action):
            return self.url_open(path, data={"csrf_token": token, "request_key": key, "action": action})

        self.assertEqual(remind("unknown", "hour").status_code, 409)
        for key in keys:
            self.assertIn("我的提醒", remind(key, "day").text)
        reminders = self.env["waveacross.followup"].with_user(self.second)
        peer = self.members[self.second.id]
        self.assertFalse(reminders._mine(peer, recordings=True))
        self.assertEqual(set(reminders._mine(peer).mapped("request_key")), set(keys))
        feed = f"/my/waveacross/map/{peer.organization_id.external_key}/findings"
        first_page = self.url_open(feed)
        entries = first_page.json()["meetingReminders"]
        self.assertEqual({entry["href"] for entry in entries}, {path + "#request-" + key for key in keys})
        self.assertTrue(all(r["request"] and r["recordingId"] == item.id for r in entries))
        headers = {"If-None-Match": first_page.headers["ETag"]}
        self.assertEqual(self.url_open(feed, headers=headers).status_code, 304)
        page = html.fromstring(remind(keys[0], "clear").content)
        self.assertEqual(page.xpath('//li[.//button[@value="clear"]]/@id'), ["request-" + keys[1]])
        self.assertEqual(reminders._mine(peer).request_key, keys[1])
        refreshed = self.url_open(feed, headers=headers)
        survivor, = refreshed.json()["meetingReminders"]
        self.assertIn("Please send the image.", survivor["title"])
        self.assertNotIn("Please check the log.", refreshed.text)
        item._revise("New recording", fields.Datetime.now())
        self.assertFalse(reminders._mine(peer))
        self.assertEqual(remind(keys[1], "day").status_code, 409)
        self.assertFalse(self.url_open(feed, headers=headers).json()["meetingReminders"])
        self.assertNotIn('id="requests"', self.url_open(path).text)
        self.assertNotIn("<mark", self.url_open(second).text)

    def test_recording_links_open_the_individual_shared_lines(self):
        self.second.password = "qa-only"
        self.authenticate(self.second.login, "qa-only")
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        sources = self.env["waveacross.source"].with_user(self.first)
        self.patch(tencent, "profile", lambda key: MagicMock())
        mine = self.members[self.first.id].sudo()
        sources._connect_meetings(mine, KEY)
        source = sources._personal_meetings(mine)
        item = source._share_minutes(mine, ROW, "25°C eight hours\n\n5°C four hours", recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1","2"]}'):
            item._generate_recording_cards()
        path = f"/my/waveacross/recordings/{item.id}"
        page = html.fromstring(self.url_open(path).content)
        form = page.xpath('//*[@id="new-topic"]/form')[0]
        values = {field.get("name"): field.get("value") for field in form.xpath('.//input[@type="hidden"]')}
        values.update({field.get("name"): field.text for field in form.xpath(".//textarea")})
        values.update(action="first", confirm_publish="yes", title=form.xpath('.//input[@name="title"]/@value')[0])
        published = html.fromstring(self.url_open(form.get("action"), data=values).content)
        links = published.xpath('//*[@id="evidence"]//figcaption/a/@href')
        original = source._citation(item.id)["href"]
        self.assertEqual(links, [f"{original}&line={n}#line-{n}" for n in (1, 3)])
        for link, text in zip(links, values["finding"].splitlines()):
            page = html.fromstring(self.url_open(link).content)
            self.assertEqual(page.get_element_by_id(link.split("#")[1]).text, text)
            self.assertEqual(page.xpath("//blockquote")[0].text_content(), item.body)
            self.assertIn(path, page.xpath('//*[@id="original-message"]//a/@href'))

    def test_nonattendee_checks_cross_source_edition_then_claims(self):
        from odoo.tests.common import new_test_user
        from .. import sources

        author, reviewer = self.members[self.first.id], self.members[self.second.id]
        visitor = new_test_user(self.env, login="wa-absent-reader", groups="base.group_portal",
                                password="qa-reader", context={"no_reset_password": True})
        observer = self.trust(visitor)
        self.patch(tencent, "profile", lambda key: MagicMock())
        connections = self.env["waveacross.source"].with_user(self.first)
        connections._connect_meetings(author, KEY)
        meeting = connections._personal_meetings(author)
        params = self.env["ir.config_parameter"].sudo()
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        item = meeting._share_minutes(author, ROW, "Noon count: 8.\nRepeat at noon: 8.", recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1","2"]}'):
            item._generate_recording_cards()
        ledger = self.env["waveacross.publication"].with_user(self.second)
        proposal = ledger._proposal(reviewer, item=item)
        topic = ledger._first(reviewer, dict(proposal, **proposal["defaults"], confirm_publish="yes"))
        data = ledger.sudo()._edition(self.org.sudo(), topic)

        self.patch(sources, "configured_token", lambda: "81001:" + "x" * 28)
        group = self.env["waveacross.source"].create({
            "organization_id": self.org.id, "operator_id": self.owner.id, "account": "81001",
            "username": "qa_bot", "state": "active", "channel": "-201", "name": "Evening observers",
        })
        now = fields.Datetime.now()
        msg = self.env["waveacross.source.message"]._append(group, "1", "Evening count: 4.", now, now)
        checks = self.env["waveacross.verification"]
        rev = group._citation(msg.id)["revision"]
        checks.with_user(self.first)._decide(author, topic, 1, "cite", dict(
            source=group.id, message=msg.id, revision=rev, kind="conditions"))
        reviews = checks.with_user(self.second)
        report = reviews._to_review(reviewer).filtered(lambda r: r.topic == topic).ensure_one()
        reviews._decide(reviewer, topic, 1, "accept", dict(
            record_id=report.id, category=report.report, revision=rev, note="Repeat the count at dusk."))
        drafts = self.env["waveacross.revision.draft"].with_user(self.second)
        reports = reviews._for_version(reviewer, topic, 1)
        draft = drafts._prepare(reviewer, data, reports)[report.id]
        edits = dict(draft["suggestion"], record_id=report.id, expected=draft["token"])
        drafts._save(reviewer, data, edits)
        edits.update(expected=drafts._prepare(reviewer, data, reports)[report.id]["token"], confirm_publish="yes")
        self.assertEqual(drafts._publish(reviewer, data, edits), 2)

        self.authenticate(visitor.login, "qa-reader")
        org = self.org.sudo().external_key
        feed = f"/my/waveacross/map/{org}/findings"
        card, = [c for c in self.url_open(feed).json()["items"] if c["topic"] == topic]
        self.assertEqual(card["version"], 2)
        self.assertEqual({origin["source"] for origin in card["origins"]}, {item.id, msg.id})
        path = f"/my/waveacross/research/{org}/{topic}"
        page = html.fromstring(self.url_open(path).content)
        self.assertIn(data["finding"], page.get_element_by_id("next-test").getnext().text_content())
        panel = page.get_element_by_id("evidence")
        self.assertEqual(panel.xpath('.//blockquote/text()'), [msg.body, *item.body.splitlines()])
        retained = panel.xpath('.//figure[a]')
        self.assertEqual(len(retained), 2)
        for figure in panel.xpath('.//figure'):
            href, = figure.xpath('.//figcaption/a/@href')
            original = html.fromstring(self.url_open(href).content).get_element_by_id("original-message")
            self.assertIn(figure.xpath('./blockquote/text()')[0], original.text_content())
        for figure in retained:
            link = figure.xpath('./a/@href')[0]
            query, anchor = link.split("#")
            old = html.fromstring(self.url_open(path + query).content).get_element_by_id(anchor)
            self.assertEqual(old.xpath('./blockquote/text()'), figure.xpath('./blockquote/text()'))
            self.assertEqual(old.xpath('.//figcaption/a/@href'), figure.xpath('.//figcaption/a/@href'))
        claim, = page.xpath('//form[button[@value="claim"]]')
        payload = {i.get("name"): i.get("value") for i in claim.xpath('./input[@type="hidden"]')}
        self.assertEqual(self.url_open(claim.get("action"), data=dict(payload, action="claim"),
                                       allow_redirects=False).status_code, 303)
        self.assertEqual(checks.with_user(visitor)._open_claims(observer, [topic]).version, 2)
        msg._revise("", now)
        refreshed = self.url_open(path)
        self.assertNotIn("Evening count: 4.", refreshed.text)
        observer.with_user(visitor)._transition("leave")
        self.assertEqual(self.url_open(path).status_code, 404)

    def test_supplement_opens_full_source_and_never_marks_a_replacement_line(self):
        from .. import map_agent

        self.second.password = "qa-only"
        self.authenticate(self.second.login, "qa-only")
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "test")
        params.set_bool("waveacross.call_recaps", True)
        sources = self.env["waveacross.source"].with_user(self.first)
        self.patch(tencent, "profile", lambda key: MagicMock())
        mine = self.members[self.first.id].sudo()
        sources._connect_meetings(mine, KEY)
        source = sources._personal_meetings(mine)
        first = "Chile started at 03:00. " + "Exposure < 5s & clear. " * 14 + "End."
        item = source._share_minutes(mine, ROW, first + "\n\nHawaii started at 10:30.", recap=True)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["2"]}'):
            item._generate_recording_cards()
        reviewer = self.members[self.second.id].sudo()
        ledger = self.env["waveacross.publication"].with_user(self.second)
        form = ledger._proposal(reviewer, item=item)
        values = dict(form, **form["defaults"], adopt_0="yes", include_0="yes", confirm_publish="yes")
        topic = ledger._first(reviewer, dict(values, finding=""))
        view = ledger.sudo()._edition(self.org.sudo(), topic)
        link = map_agent.tool_result(reviewer, view)["excerpts"][0]["href"]
        self.assertEqual(link, view["evidence"][0]["href"])
        self.assertTrue(link.endswith("&line=1#line-1"))
        body = html.fromstring(self.url_open(link).content).get_element_by_id("original-message")
        self.assertEqual(body.xpath(".//mark/text()"), [first])
        for n in ("0", "2", "99", "unknown"):
            invalid = link.replace("&line=1", f"&line={n}")
            self.assertFalse(html.fromstring(self.url_open(invalid).content).xpath("//mark"))
        headers = {"X-WaveAcross-Evidence": body.get("data-evidence-stamp")}
        self.assertEqual(self.url_open(link, headers=headers).status_code, 204)
        source._share_minutes(mine, ROW, "Replacement")
        self.assertEqual(self.url_open(link, headers=headers).status_code, 409)
        page = html.fromstring(self.url_open(link).content)
        self.assertFalse(page.xpath("//mark"))
        self.assertNotIn("03:00", page.text_content())
        self.assertIn("原文已更正", page.text_content())
        item.recording_paused = True
        self.assertEqual(self.url_open(link).status_code, 404)

    def test_pending_authorization_belongs_to_the_attempt_that_started_it(self):
        self.first.password = "qa-only"
        self.authenticate(self.first.login, "qa-only")
        org = self.org.sudo().external_key
        path = "/my/waveacross/sources/tencent"
        self.patch(tencent, "TOOL", Mock())
        with TemporaryDirectory() as directory:
            home = Path(directory)
            attempts = [KEY, "2" * 48]
            for key in attempts:
                (home / key).mkdir()
            self.patch(tencent, "profile", lambda key: home / key)
            begin = Mock(side_effect=[(key, "https://meeting.tencent.com/authorize") for key in attempts])
            self.patch(tencent, "begin_login", begin)
            page = self.url_open(path + "?org=" + org)
            token = html.fromstring(page.content).xpath('//input[@name="csrf_token"]/@value')[0]

            def post(action, attempt=""):
                result = self.url_open(path, data={"org": org, "csrf_token": token,
                                                   "action": action, "attempt": attempt})
                return html.fromstring(result.content).xpath('//input[@name="attempt"]/@value')

            initial, = post("connect")
            self.assertEqual(post("connect"), [initial])
            self.assertEqual(begin.call_count, 1)
            self.assertEqual(post("cancel", initial), [])
            self.assertTrue((home / KEY / "cancelled").exists())
            latest, = post("connect")
            self.assertNotEqual(initial, latest)
            self.assertEqual(post("cancel", initial), [latest])
            self.assertFalse((home / attempts[1] / "cancelled").exists())
            (home / attempts[1] / "connected").touch()
            self.assertEqual(post("finish", initial), [latest])
            self.assertEqual(post("cancel", latest), [])
            self.assertFalse(self.env["waveacross.source"].with_user(self.first)._personal_meetings(
                self.members[self.first.id].sudo()))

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
        attempt, = html.fromstring(login.content).xpath('//input[@name="attempt"]/@value')
        profile = Mock()
        profile.__truediv__ = lambda self, name: Mock(exists=lambda: name == "connected", is_file=lambda: True)
        with patch.object(tencent, "profile", return_value=profile):
            page = post("finish", attempt=attempt)
        self.assertIn(ROW["title"], page.text)
        self.assertNotIn(ROW["id"], page.text)
        history_row = {"subject": "没有录制的周会", "start_time": "1767200400", "description": "私人备注"}
        recording = {"subject": "第二段录制", "record_file_id": "history_file",
                     "permission_status": "can_view", "state": "转码完成，可根据录制文件权限进行下一步",
                     "media_start_time": "1767200500"}
        history_recorded = dict(history_row, subject="有录制的周会", records=[
            recording, dict(recording, permission_status="can_apply", subject="尚未授权的录制"),
            dict(recording, state="转码中，不可查看或申请", subject="处理中的录制"),
            dict(recording, record_file_id=None, subject="缺少文件标识的录制"),
        ])
        with patch.object(tencent.cli, "run", side_effect=[
            {"meeting_info_list": [history_row, history_recorded], "next_page_token": "private-cursor"},
            {"meeting_info_list": [], "has_more": False},
            {"meeting_info_list": [history_recorded]},
        ]) as history_calls:
            history = post("history")
            self.assertIn("没有录制的周会", history.text)
            self.assertNotIn("私人备注", history.text)
            self.assertNotIn("private-cursor", history.text)
            self.assertIn("第二段录制", history.text)
            for hidden in ("history_file", "尚未授权的录制", "处理中的录制", "缺少文件标识的录制"):
                self.assertNotIn(hidden, history.text)
            selected, = html.fromstring(history.content).xpath('//*[@name="choice"]/@value')
            self.assertIn("重新选择", post("history_preview", choice="history_file").text)
            self.assertIn("暂无已结束的会议", post("history_next").text)
            self.assertEqual(history_calls.call_args.args[2][-2:], ["--page-token", "private-cursor"])
            self.assertIn("重新选择", post("history_preview", choice=selected).text)
            post("history")
            with patch.object(tencent.cli, "preview", wraps=tencent.cli.preview) as read:
                from_history = post("history_preview", choice=selected)
                self.assertEqual(read.call_args.args[-1], "history_file")
            self.assertIn("公开摘要", from_history.text)
            self.assertIn("共享纪要到", from_history.text)
            self.assertFalse(self.env["waveacross.source.message"].search([("recording_title", "=", "第二段录制")]))

        self.url_open(path + "?org=" + org)
        self.assertIn("未提供录制时间", page.text)
        self.assertIn("暂无智能纪要", page.text)
        doc = html.fromstring(page.content)
        binding = doc.xpath('//input[@name="binding_id"]/@value')[0]
        self.env["ir.config_parameter"].sudo().set_bool("waveacross.topic_matching", True)
        settings_url = "/my/waveacross/recordings/matching"
        form = dict(csrf_token=token, org=org, provider="tencent", binding_id=binding, enabled="yes")
        self.assertEqual(self.url_open(settings_url, data=dict(form, binding_id="0")).status_code, 404)
        self.assertIn("关闭匹配", self.url_open(settings_url, data=form).text)
        self.assertIn("开启匹配", self.url_open(settings_url, data=dict(form, enabled="no")).text)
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
        for limit in ("0", "-1", "1001", "many"):
            self.assertEqual(self.url_open(endpoint + "?limit=" + limit).status_code, 400)
        page = self.url_open(endpoint + "?limit=1000").json()
        changes = endpoint.removesuffix("messages") + "changes"
        self.assertEqual(self.url_open(changes).status_code, 400)
        self.assertEqual(self.url_open(changes + "?previous=" + page["revision"]).json()["items"], [])
        self.assertTrue(self.url_open(changes + "?previous=unknown:0").json()["reset"])
        messages = page["items"]
        self.assertEqual(len(messages), 1)
        self.assertTrue(messages[0]["recording"])
        self.assertNotIn("私人待办", str(messages))
        item = self.env["waveacross.source.message"].sudo().browse(messages[0]["id"])
        form = {"action": "day", "response": "json", "org": org, "edit": str(messages[0]["edit"]),
                "csrf_token": html.fromstring(detail.content).xpath('//input[@name="csrf_token"]/@value')[0]}
        view = "/my/waveacross/recordings/" + str(item.id)
        self.assertEqual(self.url_open(view, data=dict(form, org="wrong")).status_code, 400)
        self.assertEqual(self.url_open(view, data=dict(form, edit="999")).status_code, 409)
        self.assertEqual(self.url_open(view, data=form).json(), {"saved": True})
        self.assertEqual(self.url_open(view, data=dict(form, action="clear")).json(), {"saved": True})
        self.assertEqual(self.url_open(view + "?section=card&edit=999").status_code, 409)
        self.assertEqual(self.url_open(view + "?section=card&edit=0").status_code, 200)
        config = self.env["ir.config_parameter"]
        config.set_bool("waveacross.call_recaps", True)
        config.set_str("waveacross.summary_model", "test")
        item._set_card(True)
        doc = html.fromstring(self.url_open(view).content)
        pending = {"X-WaveAcross-Evidence": doc.xpath("//@data-evidence-stamp")[0]}
        self.assertEqual(self.url_open(view, headers=pending).status_code, 204)
        with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1"]}'):
            item._generate_recording_cards()
        partial = self.url_open(view, headers=pending)
        self.assertIn("公开摘要", partial.text)
        self.assertNotIn("私人待办", partial.text)
        self.assertNotIn('id="followup"', partial.text)
        stamp = html.fromstring(partial.content).xpath("//@data-recap-stamp")[0]
        live = {"X-WaveAcross-Evidence": stamp}
        self.assertEqual(self.url_open(view, headers=live).status_code, 204)
        config.set_bool("waveacross.call_recaps", False)
        self.assertEqual(self.url_open(view, headers=live).status_code, 409)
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
        with patch.object(tencent.cli, "ended_meetings", side_effect=tencent.RateLimited(3600)) as limited:
            paused = html.fromstring(post("history").content)
            self.assertIn("今日 CLI 使用次数已达上限", paused.text_content())
            self.assertFalse(paused.xpath("//button[@value='history' or @value='notes'] | //a[.='重新读取']"))
            self.assertTrue(paused.xpath("//button[@value='disconnect']"))
            self.assertIn("下次尝试时间", post("history").text)
            limited.assert_called_once()
        self.assertIn("连接已变更", post("disconnect", binding_id="0").text)
        self.assertTrue(self.url_open(endpoint).json()["items"])
        post("disconnect", binding_id=binding)
        self.assertFalse(self.url_open(endpoint).json()["items"])
        self.assertEqual(self.url_open(detail.url).status_code, 404)
        self.assertEqual(self.url_open(view, headers=live).status_code, 404)
