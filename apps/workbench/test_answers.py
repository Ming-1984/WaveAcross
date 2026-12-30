import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch
from answers import answer_room
from shared import related_topic
from room import Room

CARD = {"topic":"t1","version":1,"title":"复测条件","finding":"同一输入时一致","conditions":"相同输入","next":"复测另一台设备"}

class SharedAnswers(unittest.TestCase):
    def setUp(self):
        self.room=MagicMock()
        self.room.findings.return_value=[CARD]

    @patch("waveacross_runtime.inference.http.client.HTTPConnection")
    def test_busy_model_is_distinct_from_invalid_requests(self, connection):
        from shared import structured_local_chat

        response = connection.return_value.getresponse.return_value
        for status, error in ((429, ConnectionError), (503, ConnectionError), (400, ValueError), (404, ValueError)):
            response.status = status
            with self.assertRaises(error):
                structured_local_chat("summary", "test", "", "", {})
        response.read.assert_not_called()

    @patch("waveacross_runtime.inference._ollama")
    def test_worker_reuses_only_current_edition_vectors(self, model):
        cache, inputs = {}, []
        digest = "a" * 64

        def local(host, path, body, **kw):
            if path == "/api/tags":
                return {"models": [{"model": "bge-m3:latest", "digest": digest}]}
            query, *texts = body["input"]
            inputs.append(body["input"])
            return {"embeddings": [[1, 0] if query == "private" else [0, 1]] +
                    [[1, 0] if t.startswith("Alpha") else [0, 1] for t in texts]}

        model.side_effect = local
        a = dict(CARD, title="Alpha", meeting_excerpt="Dawn")
        b = dict(CARD, topic="t2", title="Beta")

        def match(rows, query="private", scope=("db", 1)):
            return related_topic(query, rows, cache=(cache, scope))

        self.assertEqual(match([a, b]), 0)
        self.assertEqual(match([b, a]), 1)
        self.assertEqual(match([a, b], "other"), 1)
        self.assertIsNone(match([b]))  # the winner was withdrawn
        self.assertEqual(match([dict(a, version=2), b]), 0)
        self.assertEqual(match([dict(a, meeting_excerpt="Dusk"), b]), 0)
        self.assertEqual([len(batch) for batch in inputs], [3, 1, 1, 1, 2, 2])
        for text in ("private", "Alpha", "Dawn", "Dusk"):
            self.assertNotIn(text, str(cache))
        match([a, b], scope=("db", 2))
        match([a, b], scope=("other", 1))
        digest = "b" * 64
        match([a, b])
        with patch("waveacross_runtime.inference.monotonic", return_value=10**12):
            match([a, b])
        self.assertEqual([len(batch) for batch in inputs[-4:]], [3, 3, 3, 3])

    @patch("waveacross_runtime.inference._embedding_revision")
    @patch("waveacross_runtime.inference._ollama")
    def test_warm_ranking_never_picks_a_partial_or_mixed_model_result(self, model, revision):
        cache = ({}, ("db", 1))
        rows = [dict(CARD, topic=str(i), title=str(i)) for i in range(31)]
        revision.return_value = "one"
        first = {"embeddings": [[1], [0.8]] + [[0.2]] * 29}
        model.side_effect = [first, TimeoutError()]
        with self.assertRaises(TimeoutError):
            related_topic("query", rows, cache=cache)
        model.side_effect = [{"embeddings": [[1], [0.95]]}]
        self.assertEqual(related_topic("query", rows, cache=cache), 30)
        self.assertEqual(len(model.call_args.args[2]["input"]), 2)
        revision.side_effect = ["one", "two"]
        model.side_effect = [{"embeddings": [[1]]}]
        with self.assertRaises(ValueError):
            related_topic("query", rows, cache=cache)
        revision.side_effect = None
        revision.return_value = "two"
        model.side_effect = [{"embeddings": [[1], [float("nan")]]}]
        with self.assertRaises(ValueError):
            related_topic("query", rows[:1], cache=cache)
        model.side_effect = [{"embeddings": [[1], [1]]}]
        self.assertEqual(related_topic("query", rows[:1], cache=cache), 0)
        self.assertEqual(len(model.call_args.args[2]["input"]), 2)
        with self.assertRaises(TimeoutError):
            related_topic("query", rows, cache=cache, deadline=0)

    @patch("waveacross_runtime.inference._ollama")
    def test_evidence_match_needs_context_near_the_cutoff(self, model):
        rows = [dict(CARD, title="B07 runtime", meeting_excerpt="B07", contact="private"),
                dict(CARD, title="Other", topic="other")]
        weak = {"embeddings": [[1], [.62], [.54]]}
        model.side_effect = [weak, {"embeddings": [[1], [.51]]}]
        self.assertIsNone(related_topic("B07 bus", rows, evidence=True))
        self.assertEqual(model.call_args.args[2]["input"], ["B07 bus", "同一输入时一致 · 相同输入"])
        self.assertNotIn("private", str(model.call_args_list))

        model.side_effect = [weak, {"embeddings": [[1], [.58]]}]
        self.assertEqual(related_topic("B07 battery", rows, evidence=True), 0)
        model.side_effect = [weak]
        self.assertEqual(related_topic("B07 bus", rows), 0)  # plain map query
        model.side_effect = [{"embeddings": [[1], [.65], [.55]]}]
        self.assertEqual(related_topic("B07 battery", rows, evidence=True), 0)
        model.side_effect = [{"embeddings": [[1], [.62], [.61]]}]
        self.assertIsNone(related_topic("two options", rows, evidence=True))
        model.side_effect = [weak, TimeoutError]
        with self.assertRaises(TimeoutError):
            related_topic("B07", rows, evidence=True)

    @patch("waveacross_runtime.inference._ollama")
    def test_uncertain_evidence_can_sort_manual_choices_without_selecting_one(self, model):
        cards = [dict(CARD, title=str(i)) for i in range(32)]
        for scores, expected in (([.64, .62], [31, 30]), ([.57, .48], [31]), ([.54, .51], [])):
            nearby = []
            model.side_effect = [{"embeddings": [[1]] + [[.2]] * 30},
                                 {"embeddings": [[1], [scores[1]], [scores[0]]]}]
            self.assertIsNone(related_topic("search", cards, evidence=True, nearby=nearby))
            self.assertEqual(nearby, [cards[i] for i in expected])
        nearby = []
        model.side_effect = [{"embeddings": [[1], [.62], [.52]]}, {"embeddings": [[1], [.40]]}]
        self.assertIsNone(related_topic("bus", cards[:2], evidence=True, nearby=nearby))
        self.assertEqual(nearby, [])

    @patch("waveacross_runtime.inference._ollama")
    def test_local_topic_match_abstains_and_sends_only_visible_fields(self, model):
        cards = [dict(CARD, title="会议", evidence="hidden"), dict(CARD, title="复测")]
        model.return_value = {"embeddings": [[1, 0], [0, 1], [1, 0]]}
        self.assertEqual(related_topic("复测结果", cards), 1)
        self.assertEqual(model.call_args.args[:2], ("summary", "/api/embed"))
        self.assertNotIn("hidden", str(model.call_args))
        for scores in ([0.4, 0.35], [0.8, 0.79]):
            model.return_value = {"embeddings": [[1], [scores[0]], [scores[1]]]}
            self.assertIsNone(related_topic("复测结果", cards))
        model.return_value = {"embeddings": [[1]]}
        with self.assertRaises(ValueError):
            related_topic("复测结果", cards)

    @patch("waveacross_runtime.inference._ollama")
    def test_meeting_context_keeps_the_previous_passage_budget(self, model):
        quote = "星" * 48 + "not sent"
        rows = [dict(CARD, title="甲" * 72, finding="乙" * 160, conditions="丙" * 64, meeting_excerpt=quote),
                dict(CARD, meeting_excerpt=quote)]
        model.return_value = {"embeddings": [[1], [0.8], [0.1]]}
        self.assertEqual(related_topic("观测", rows), 0)
        _, long, short = model.call_args.args[2]["input"]
        self.assertEqual(long, " · ".join([rows[0]["title"], rows[0]["finding"], rows[0]["conditions"]]))
        self.assertTrue(short.endswith("星" * 48))
        self.assertEqual(related_topic("观测", rows, introduction=True), 0)
        self.assertNotIn("星", str(model.call_args))

    @patch("waveacross_runtime.inference._ollama")
    def test_introductions_compare_all_pages_without_participant_data(self, model):
        rows = [dict(CARD, title=str(i), contact={"name":"private-volunteer"}) for i in range(31)]
        first = {"embeddings": [[1]] + [[0.20]] * 29 + [[0.70]]}
        last = {"embeddings": [[1], [0.84]]}
        model.side_effect = [first, last]
        self.assertEqual(related_topic("找人聊", rows, introduction=True), 30)
        self.assertNotIn("private-volunteer", str(model.call_args_list))
        model.side_effect = [first, {"embeddings": [[1], [0.73]]}]
        self.assertIsNone(related_topic("找人聊", rows, introduction=True))
        model.side_effect = [first, TimeoutError()]
        with self.assertRaises(TimeoutError):
            related_topic("找人聊", rows, introduction=True)
        with self.assertRaises(TimeoutError):
            related_topic("找人聊", rows, introduction=True, deadline=0)

    @patch("waveacross_runtime.inference._ollama")
    def test_introductions_leave_uncertain_choices_to_the_member(self, model):
        rows = [dict(CARD,title="电池续航", finding="低温下放电"), dict(CARD,title="创业研究")]
        self.assertIsNone(related_topic("谁愿意聊低温？", rows[:1], introduction=True))
        self.assertIsNone(related_topic("聊电池还是创业？", rows, introduction=True))
        model.assert_not_called()
        model.return_value = {"embeddings": [[1], [0.63], [0.17]]}
        self.assertIsNone(related_topic("谁愿意一起复测低温开机失败？", rows, introduction=True))
        self.assertEqual(related_topic("低温下的电池放电", rows, introduction=True), 0)
        rows[1]["title"] = rows[0]["title"]
        self.assertIsNone(related_topic("低温下的电池放电", rows, introduction=True))

    @patch("waveacross_runtime.inference._ollama")
    def test_cross_script_topic_needs_agreement_on_titles(self, model):
        rows = [dict(CARD,title="海水淡化"), dict(CARD,title="雨水回收")]
        full = {"embeddings":[[1], [0.34], [0.55]]}
        for winner, competitor, expected in [(0.68, 0.39, 1), (0.42, 0.83, None), (0.66, 0.65, None)]:
            model.side_effect = [full, {"embeddings":[[1], [winner], [competitor]]}]
            self.assertEqual(related_topic("Who can discuss water harvesting?", rows, introduction=True), expected)
            self.assertEqual(model.call_args.args[2]["input"][1:], ["雨水回收", "海水淡化"])
        model.side_effect = [full, {"embeddings":[[1], [0.70], [0.38]]}]
        self.assertEqual(related_topic("Who can help with urban rainwater harvesting?", rows, introduction=True), 1)
        self.assertEqual(model.call_args.args[2]["input"][0], "urban rainwater harvesting")
        model.side_effect = [full]
        self.assertIsNone(related_topic("Who can discuss water harvesting?", rows))

    def test_empty_and_ranked_search(self):
        self.assertFalse(answer_room(self.room,"海洋天气")["refs"])
        self.assertEqual(answer_room(self.room,"复测条件")["refs"],[CARD])

    def test_model_rechecks_source_withdrawal_even_when_topic_version_stays_the_same(self):
        source = dict(name="测量记录", locator="第 3 行", excerpt="原始观察", source_status="observed")
        visible = dict(CARD, evidence=[source])
        withdrawn = dict(CARD, evidence=[dict(source, source_status="withdrawn")])
        connection = MagicMock()
        self.room.findings.return_value = [withdrawn]
        first = answer_room(self.room, "原始观察", connection=connection)
        self.assertIn("撤回", first["answer"])
        self.assertEqual(first["refs"][0]["evidence"][0]["source_status"], "withdrawn")
        connection.answer.assert_not_called()
        self.room.findings.side_effect = [[visible], [visible], [withdrawn]]
        raced = answer_room(self.room, "原始观察", connection=connection)
        self.assertEqual((raced["mode"], raced["refs"]), ("search", []))
        connection.answer.assert_called_once()

    @patch("answers.local_model")
    def test_natural_ticket_query_uses_shared_evidence_and_exact_identifiers(self, model):
        excerpt={"name":"实验摘录","locator":"第 8 行","excerpt":"工单 QX47"}
        other={"name":"检查","locator":"第 9 行","excerpt":"工单 QX471"}
        card=dict(CARD,title="白屏复查",finding="低温条件复现两次",conditions="低于八度",next="复核供电",evidence=[other,excerpt])
        self.room.findings.return_value=[card]
        for q in ("QX47","QX47 这张工单在低温条件下实际复现了几次？","我们的 QX47 工单最后查出什么原因了？"):
            result=answer_room(self.room,q)
            self.assertEqual([r["topic"] for r in result["refs"]],[card["topic"]])
            self.assertEqual(result["refs"][0]["evidence"],[excerpt])
            self.assertEqual(result["refs"][0]["evidence_indexes"],[1])
        self.assertEqual(answer_room(self.room,"白屏复查这次我们要核对哪些问题？")["refs"][0]["topic"],"t1")
        for q in ("白屏复查工单 QX470 呢？","对比 QX47 和 QX117，两个工单怎么样了？"):
            result=answer_room(self.room,q,"local-model")
            self.assertEqual(result["refs"],[])
            self.assertTrue(result["map_query"])
        model.assert_not_called()

    @patch("answers.local_model")
    def test_named_subject_is_not_an_overview(self,model):
        unrelated=dict(CARD,next="下一步复测另一台设备")
        self.room.findings.return_value=[unrelated]
        for question in ["下一步火山喷发怎么预测", "请列出火山喷发最近有哪些进展？"]:
            self.assertEqual(answer_room(self.room,question,"local-model")["refs"],[])
        model.assert_not_called()
        self.assertEqual(answer_room(self.room,"请列出最近的议题进展？")["refs"],[unrelated])
        self.assertEqual(answer_room(self.room,"复测条件的下一步是什么？")["refs"],[unrelated])

    @patch("waveacross_runtime.inference.http.client.HTTPConnection")
    def test_model_receives_shared_record_and_returns_valid_citation(self, connect):
        response=connect.return_value.getresponse.return_value
        response.status=200
        response.read.return_value=json.dumps({"message":{"content":json.dumps(
            {"answer":"相同输入时一致。","citations":[1]})}}).encode()
        result=answer_room(self.room,"复测条件","local-model")
        self.assertEqual(result["mode"],"model")
        self.assertEqual(result["refs"],[CARD])
        connect.assert_called_with("127.0.0.1",11434,timeout=35)
        posted=json.loads(connect.return_value.request.call_args.args[2])
        self.assertEqual(posted["model"],"local-model")
        response.read.return_value=b'{"message":{"content":"{\\"answer\\":\\"unknown\\",\\"citations\\":[99]}"}}'
        self.assertEqual(answer_room(self.room,"复测条件","local-model")["mode"],"search")

    @patch("answers.local_model")
    def test_revoked_while_model_runs(self, model):
        self.room.findings.side_effect=[[CARD],[]]
        model.return_value={"mode":"model","answer":"answer","refs":[CARD]}
        self.assertFalse(answer_room(self.room,"复测条件","local-model")["refs"])

    def test_shared_excerpts_scope_versions_and_followups(self):
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/"qa.sqlite"
            west,east=Room(path,"west"),Room(path,"east")
            public={"name":"现场记录","locator":"6 月 13 日 · B-03","excerpt":"错误码 RUBY731。"}
            other={"name":"基线","locator":"A-02","excerpt":"风机常温正常。"}
            card=dict(CARD,title="风机记录",conditions="室内温度稳定",evidence=[public,other])
            west.save_finding(card)
            east.save_finding(dict(card,evidence=[other]))
            west.save_finding(dict(CARD,topic="telescope",title="天文望远镜",conditions="室内温度恒定"))
            for query in ("RUBY731","Ｂ－０３","错误码 RUBY731 的原句"):
                result=answer_room(west,query)
                self.assertEqual(result["refs"][0]["evidence"],[public])
                self.assertFalse(answer_room(east,query)["refs"])
            self.assertEqual(answer_room(west,"风机常温正常")["refs"][0]["evidence"],[other])
            context=[{"topic":CARD["topic"],"version":1}]
            follow=answer_room(west,"那是在哪一天？",context=context)
            self.assertIn(public,follow["refs"][0]["evidence"])
            focused=answer_room(west,"那是在哪一天？",context=[{**context[0],"evidence_indexes":[0]}])
            self.assertEqual(focused["refs"][0]["evidence"],[public])
            self.assertIn("6 月 13 日",focused["answer"])
            undated=answer_room(west,"那是在哪一天？",context=[{**context[0],"evidence_indexes":[1]}])
            self.assertIn("没有标明发生日期",undated["answer"])
            for query in ("RUBY73","RUBY7310","月球车在室内的温度？"):
                self.assertFalse(answer_room(west,query,context=context)["refs"])
            with self.assertRaises(ValueError):
                answer_room(west,"它的原句是什么？",context=[{**context[0],"excerpt":"伪造文字"}])
            west.save_finding(dict(card,version=2,evidence=[other]))
            self.assertFalse(answer_room(west,"RUBY731")["refs"])
            self.assertFalse(answer_room(west,"它的原句是什么？",context=context)["refs"])
            west.save_finding({"topic":CARD["topic"],"version":2,"withdraw":True})
            self.assertFalse(answer_room(west,"A-02")["refs"])

