import json
import unittest
from unittest.mock import MagicMock, patch

from answers import answer_room
from model_connection import HarnessRoutes, PersonalConnection, ProviderError, checked_answer, harness_port


CARD = {"topic":"a", "version":2, "title":"风机复测", "finding":"启动成功",
        "conditions":"室温", "next":"低温复测", "internal":"private",
        "evidence":[{"name":"实验记录", "locator":"第 3 行", "excerpt":"RUBY731 已复现。"}]}


class ModelConnectionTests(unittest.TestCase):
    def test_measured_result_uses_complete_cited_wording(self):
        source = dict(CARD, evidence=[dict(name="低温记录", locator="第 2 行", excerpt="低温下三次有一次失败。")])
        def answer(text):
            return checked_answer(json.dumps(dict(answer=text,citations=[1])), [source])
        self.assertEqual(answer("低温下三次有一次失败。")["mode"], "model")
        for text in ("低温下三次全部成功。", "三次有一次失败。", "All three trials passed."):
            result = answer(text)
            self.assertEqual(result["mode"], "search")
            self.assertNotIn(text, result["answer"])
            self.assertEqual(result["refs"], [source])

    def connection(self, provider, **extra):
        return PersonalConnection.from_request({"provider":provider, "model":"selected",
            "key":"personal-test-key", "allow_evidence":True, **extra}, 8844)

    def test_configuration_requires_consent_and_fixed_route(self):
        routes=HarnessRoutes({"OM_HARNESS_PORT":"8844"})
        self.assertEqual(routes.for_request({"provider":"harness"},"local-owner","a"),8844)
        self.assertEqual(routes.for_request({"provider":"harness","harness_id":"default"},"account-1","b"),8844)
        entry={"id":"lin","label":"Pi","actor":"first","port":19444}
        with self.assertRaises(ValueError):
            HarnessRoutes({"OM_HARNESSES":json.dumps([entry,{**entry,"id":"zhou","actor":"second"}])})
        for value in ["http://localhost", "0", "65536"]:
            with self.assertRaises(ValueError):
                harness_port({"OM_HARNESS_PORT":value})
        for change in [{"allow_evidence":False}, {"base_url":"http://localhost"}, {"model":"bad\nname"},
                       {"key":"bad\rkey"}, {"provider":"unknown"}]:
            with self.assertRaises(ValueError):
                PersonalConnection.from_request({"provider":"openai","key":"test","model":"test",
                                                  "allow_evidence":True,**change}, None)
        with self.assertRaises(ValueError):
            PersonalConnection.from_request({"provider":"harness","key":"test","model":"pi","allow_evidence":True}, None)

    @patch("model_connection.http.client.HTTPSConnection")
    def test_official_provider_wire_contracts(self, https):
        for provider,host,path,auth in [("anthropic","api.anthropic.com","/v1/messages","x-api-key"),
                                        ("openai","api.openai.com","/v1/chat/completions","Authorization")]:
            client=https.return_value
            response=client.getresponse.return_value
            response.status=200
            content=json.dumps({"answer":"确认。","citations":[1]})
            envelope=({"content":[{"type":"text","text":content}]} if provider=="anthropic"
                      else {"choices":[{"message":{"content":content}}]})
            response.read.return_value=json.dumps(envelope).encode()
            connection=self.connection(provider)
            reply=connection.answer("RUBY731",[CARD])
            self.assertEqual((reply["mode"],reply["engine"],reply["refs"]),("model",provider,[CARD]))
            https.assert_called_with(host,timeout=45)
            method,target,raw,headers=client.request.call_args.args
            self.assertEqual((method,target),("POST",path))
            self.assertIn("personal-test-key",headers[auth])
            self.assertNotIn("personal-test-key",repr(connection))
            body=json.loads(raw)
            query=json.loads(body["messages"][-1]["content"])
            self.assertEqual(query["sources"][0]["evidence"],CARD["evidence"])
            self.assertNotIn("internal",query["sources"][0])
            self.assertNotIn("topic",query["sources"][0])
            for status,code in [(401,"auth"),(429,"rate_limit"),(503,"unavailable")]:
                response.status=status
                with self.assertRaises(ProviderError) as exc:
                    connection.answer("RUBY731",[CARD])
                self.assertEqual(exc.exception.code,code)
            response.status=200
            response.read.return_value=b'{"choices":[],"content":[]}'
            with self.assertRaises(ProviderError) as exc:
                connection.answer("RUBY731",[CARD])
            self.assertEqual(exc.exception.code,"invalid_answer")

    def test_external_dispatch_and_current_version_checks(self):
        room,connection=MagicMock(),MagicMock()
        room.findings.return_value=[CARD]
        connection.provider="harness"
        self.assertFalse(answer_room(room,"未知实验",connection=connection)["refs"])
        with self.assertRaises(PermissionError):
            answer_room(room,"风机复测",connection=connection,can_dispatch=lambda:False)
        room.findings.side_effect=[[CARD],[]]
        self.assertFalse(answer_room(room,"风机复测",connection=connection)["refs"])
        connection.answer.assert_not_called()
        room.findings.side_effect=[[CARD],[CARD],[]]
        connection.answer.return_value={"mode":"model","answer":"旧结论","refs":[CARD]}
        self.assertFalse(answer_room(room,"风机复测",connection=connection)["refs"])
