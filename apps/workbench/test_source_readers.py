"""Contract fixtures for the two readers. No provider credentials or network."""
import json
import unittest
from unittest.mock import patch
from shared import source_readers
from source_feed import Feed, required


class Readers(unittest.TestCase):
    def test_malformed_application_token_stops_before_reading_messages(self):
        config = {"OM_FEISHU_APP_ID": "app", "OM_FEISHU_APP_SECRET": "test", "OM_FEISHU_CHAT_ID": "group"}
        for invalid in (None, {}, {"tenant_access_token": "  "}, {"tenant_access_token": 12}):
            with patch.object(source_readers, "api", return_value=invalid) as api:
                with self.assertRaises(source_readers.SourceError):
                    source_readers.feishu(config, {})
                api.assert_called_once()

    def test_large_feishu_group_and_nonadjacent_cursor_loop(self):
        from tempfile import TemporaryDirectory
        from pathlib import Path
        from room import Room
        from source_journal import SourceJournal
        conf = dict(OM_FEISHU_APP_ID="app", OM_FEISHU_APP_SECRET="test", OM_FEISHU_CHAT_ID="group")
        def upstream(host,path,*,params,headers):
            page=int(params.get("page_token","0"))
            items=[{"chat_id":"group","message_id":str(page*50+i),"msg_type":"text",
                    "body":{"content":'{"text":"hello"}'},"create_time":"1760000000000"} for i in range(50)]
            return {"data":{"items":items,"has_more":page<100,"page_token":str(page+1)}}
        with TemporaryDirectory() as tmp:
            journal=SourceJournal(Room(Path(tmp)/"room.db","org"),conf)
            feed=Feed(conf,journal=journal)
            feed.token={"token":"test","expires":float("inf")}
            with patch.object(source_readers,"api",side_effect=upstream) as calls,patch("waveacross_runtime.source_readers.time.time",return_value=1760000100):
                feed.refresh("feishu")
            self.assertEqual(calls.call_count,101)
            self.assertEqual(len({event["id"] for event in feed.events["feishu"]}),5050)
            self.assertEqual(journal.summary("feishu")["objects"],5050)
            pages=[{"data":{"has_more":True,"page_token":t,"items":[]}} for t in ("A","B","A")]
            with patch.object(source_readers,"api",side_effect=pages),patch("waveacross_runtime.source_readers.time.time",return_value=1760000200):
                feed.refresh("feishu")
            self.assertEqual(feed.coverage["feishu"]["state"],"retry")
            self.assertEqual(journal.summary("feishu")["through"],1760000100)

    def test_unconfigured_never_calls_upstream(self):
        feed = Feed({})
        with patch.object(source_readers, "api", side_effect=AssertionError):
            for provider in required:
                feed.refresh(provider)
        self.assertEqual(feed.snapshot()["events"], [])
        self.assertTrue(all("未配置" in value for value in feed.status.values()))

    def test_tencent_pagination_and_pending(self):
        conf = dict(OM_TENCENT_OPEN_ID="o", OM_TENCENT_ACCESS_TOKEN="test", OM_TENCENT_MEETING_ID="m")
        rows = [{"total_page":2,"record_meetings":[{"meeting_id":"m","subject":"研究讨论","record_files":[{"record_file_id":"f","record_end_time":1798092000000}]}]},
                {"meeting_minute":{"minute":"测试样例会议"}},
                {"total_page":2,"record_meetings":[{"meeting_id":"m","record_files":[]}]}]
        with patch.object(source_readers,"api",side_effect=rows) as api:
            events, state = source_readers.tencent(conf)
        self.assertEqual([e["body"] for e in events],["测试样例会议"])
        self.assertEqual(events[0]["timeSource"],"录制文件结束时间")
        self.assertEqual(api.call_args_list[0].kwargs["params"]["meeting_id"],"m")
        self.assertEqual(api.call_args_list[-1].kwargs["params"]["page"],2)
        self.assertIn("1 项待生成",state)

    def test_feishu_filters_scope_and_handles_pagination(self):
        conf = dict(OM_FEISHU_APP_ID="app", OM_FEISHU_APP_SECRET="test", OM_FEISHU_CHAT_ID="chat1")
        item = {"chat_id":"chat1","message_id":"msg","create_time":"1798092000000","msg_type":"text","body":{"content":'{"text":"测试样例反例"}'}}
        pages = [{"tenant_access_token":"TEST","expire":3600},
                 {"data":{"items":[dict(item,chat_id="other"),dict(item,msg_type="image")],"has_more":True,"page_token":"next"}},
                 {"data":{"items":[item,dict(item,message_id="withdrawn",deleted=True)],"has_more":False}}]
        with patch.object(source_readers,"api",side_effect=pages) as api:
            events,_=source_readers.feishu(conf,{})
        self.assertEqual([e["id"] for e in events],["msg","withdrawn"])
        self.assertEqual(events[1]["body"],"")
        self.assertEqual(api.call_args_list[-1].kwargs["params"]["container_id"],"chat1")

    def test_error_exposes_no_body_or_credentials(self):
        conf=dict.fromkeys(required["tencent"],"private")
        conf["OM_TENCENT_MEETING_ID"] = "m"
        feed=Feed(conf)
        with patch.object(source_readers,"api",side_effect=source_readers.SourceError("原厂返回 HTTP 403")):
            feed.refresh("tencent")
        self.assertIn("HTTP 403",feed.status["tencent"])
        self.assertNotIn("private",str(feed.snapshot()))

    def test_tencent_discovery_needs_explicit_scope(self):
        conf = {"OM_TENCENT_ACCESS_TOKEN": "test", "OM_TENCENT_OPEN_ID": "owner"}
        for mode in ("", "typo"):
            feed = Feed({**conf, "OM_TENCENT_DISCOVERY": mode})
            with patch.object(source_readers, "api", side_effect=AssertionError):
                feed.refresh("tencent")
            self.assertEqual(feed.coverage["tencent"], {"state": "unconfigured"})
        pinned = dict(conf, OM_TENCENT_DISCOVERY="user-recordings", OM_TENCENT_MEETING_ID="selected")
        with patch.object(source_readers, "api", return_value={"record_meetings": [
                {"meeting_id": "outside", "record_files": [{"record_file_id": "outside"}]}]}) as api:
            self.assertEqual(source_readers.tencent(pinned)[0], [])
            self.assertEqual(api.call_count, 1)
            self.assertEqual(api.call_args.kwargs["params"]["meeting_id"], "selected")

    def test_tencent_user_recordings_discovery_and_denial(self):
        conf = dict(OM_TENCENT_OPEN_ID="authorized", OM_TENCENT_ACCESS_TOKEN="secret", OM_TENCENT_DISCOVERY="user-recordings")
        feed = Feed(conf)
        started = 1798091200000
        base = {"meeting_id": "meeting", "media_start_time": started, "subject": "讨论",
                "meeting_record_id": "occurrence-1", "sharing_url": "PRIVATE",
                "record_files": [{"record_file_id": "f", "record_end_time": started+60000, "download_address": "PRIVATE"}]}
        other = dict(base, meeting_record_id="occurrence-2", record_files=[])
        invalid = dict(base, meeting_id="", meeting_record_id="ignored")
        listing1 = {"current_page": 1, "total_page": 2, "record_meetings": [base, other]}
        listing2 = {"current_page": 2, "total_page": 2, "record_meetings": [base, invalid, dict(base, record_type=2)]}
        with patch.object(source_readers, "api", side_effect=[listing1, {"meeting_minute":{"minute":"已就绪"}}, listing2]) as api:
            feed.refresh("tencent")
            first, minute, second = api.call_args_list
            for page, call in enumerate((first, second), 1):
                params = call.kwargs["params"]
                self.assertEqual(call.args[1], "/v1/records")
                self.assertNotIn("meeting_id", params)
                self.assertEqual((params["page"], params["query_record_type"], params["operator_id"], params["operator_id_type"]),
                                 (page, 1, "authorized", 2))
            self.assertEqual(minute.args[1], "/v1/smart/minutes/f")
        snap = feed.snapshot()
        self.assertEqual(len(snap["events"]), 1)
        discovered = snap["coverage"]["tencent"]["recordings"]
        self.assertEqual(len(discovered), 2)
        self.assertEqual(snap["events"][0]["meetingId"], discovered[0]["id"])
        self.assertEqual(set(discovered[1]), {"id", "title", "at"})
        self.assertEqual(discovered[1]["at"], source_readers.iso(started/1000))
        self.assertNotIn("PRIVATE", str(snap))
        with patch.object(source_readers.http.client, "HTTPSConnection") as connection:
            response = connection.return_value.getresponse.return_value
            response.status = 400
            response.read.return_value = b'{"error_info":{"error_code":500014,"message":"PRIVATE"}}'
            feed.refresh("tencent")
        self.assertEqual(feed.coverage["tencent"], {"state": "denied"})
        self.assertEqual(feed.events["tencent"], [])
        self.assertNotIn("PRIVATE", str(feed.snapshot()))

    def test_tencent_incomplete_discovery_is_not_published(self):
        feed = Feed(dict(OM_TENCENT_OPEN_ID="authorized", OM_TENCENT_ACCESS_TOKEN="token",
                                OM_TENCENT_DISCOVERY="user-recordings"))
        first = {"current_page": 1, "total_page": 2, "record_meetings": [
            {"meeting_id":"m","media_start_time":1700000000000,"subject":"partial","record_files":[]}]}
        for invalid in ({**first, "current_page":1}, {"current_page":2,"current_size":1}):
            with patch.object(source_readers, "api", side_effect=[first, invalid]):
                feed.refresh("tencent")
            self.assertEqual(feed.coverage["tencent"], {"state":"retry"})
            self.assertNotIn("partial", str(feed.snapshot()))

    def test_feishu_revisions_and_legacy_identity(self):
        conf = {"OM_FEISHU_CHAT_ID": "chat"}
        mid, created = "msg", "1700000000000"
        item = {"chat_id": "chat", "message_id": mid, "msg_type": "text", "create_time": created}
        versions = [{**item, "update_time": str(int(created)+i), "body": {"content": json.dumps({"text": text})}}
                    for i, text in enumerate(["A", "B", "A"])]
        with patch.object(source_readers, "api", return_value={"data": {"items": versions}}):
            rows, _ = source_readers.feishu(conf, {"token": "TEST", "expires": 100}, now=50)
        self.assertEqual(len(set(e["version"] for e in rows)), 3)
        legacy = source_readers.receipt("feishu", mid, created, "A", name="研究群消息 · msg", locator="飞书原消息 · msg", deleted=False)
        self.assertEqual(rows[0]["legacyVersion"], legacy["version"])
        self.assertEqual(rows[2]["legacyVersion"], legacy["version"])
        self.assertEqual(rows[2]["sourceRevision"], int(created)+2)
        self.assertEqual(rows[0]["at"], rows[2]["at"])

    def test_feishu_post_sender_and_coverage(self):
        conf = {"OM_FEISHU_CHAT_ID": "chat"}
        post = {"title": "研究进度", "content": [
            [{"tag": "at", "user_name": "伙伴"}, {"tag": "text", "text": "请核对"}, {"tag": "a", "text": "记录", "href": "private"}],
            [{"tag": "img", "image_key": "private"}, {"tag": "text", "text": "仍无画面"}]]}
        sender = {"sender_type": "user", "id_type": "open_id", "id": "ou_sender", "tenant_key": "private"}
        item = {"message_id": "rich", "create_time": "1700000000000", "msg_type": "post",
                "chat_id": "chat", "sender": sender, "parent_id": "original", "body": {"content": json.dumps(post)}}
        items = [item, dict(item, message_id="localized", body={"content": json.dumps({"en_us": {"content": []}, "zh_cn": post})}),
                 dict(item, message_id="attach", msg_type="file"), dict(item, message_id="broken", body={"content": "{"}),
                 dict(item, message_id="outside", chat_id="other"), dict(item, message_id="gone", msg_type="file", deleted=True)]
        unavailable = {}
        with patch.object(source_readers, "api", return_value={"data": {"items": items}}) as api:
            rows, detail = source_readers.feishu(conf, {"token": "TEST", "expires": 100}, now=50, unavailable=unavailable)
        self.assertEqual(api.call_count, 1)
        self.assertEqual([r["id"] for r in rows], ["rich", "localized", "gone"])
        self.assertEqual(rows[0]["body"], "研究进度\n@伙伴请核对记录\n仍无画面")
        self.assertEqual(rows[1]["body"], rows[0]["body"])
        self.assertEqual(rows[0]["sender"], {"sender_type": "user", "id_type": "open_id", "id": "ou_sender"})
        self.assertEqual(rows[0]["omittedTypes"], ["img"])
        self.assertEqual(rows[0]["thread"], {"parent_id": "original"})
        self.assertTrue(rows[2]["deleted"])
        self.assertNotIn("private", str(rows))
        self.assertEqual(unavailable, {"attach": "unsupported", "broken": "retry"})
        self.assertIn("file 1 条", detail)
        self.assertIn("img 2 条", detail)

    def test_feishu_business_permission_failure(self):
        feed = Feed(dict.fromkeys(required["feishu"], "isolated"))
        feed.token = {"token": "TEST", "expires": float("inf")}
        with patch.object(source_readers.http.client, "HTTPSConnection") as connection:
            response = connection.return_value.getresponse.return_value
            response.status = 400
            response.read.return_value = b'{"code":230027,"msg":"private diagnostics"}'
            feed.refresh("feishu")
        self.assertEqual(feed.coverage["feishu"], {"state": "denied"})
        self.assertIn("230027", feed.status["feishu"])
        self.assertNotIn("private", str(feed.snapshot()))

    def test_partial_recordings_have_independent_states(self):
        conf = dict(OM_TENCENT_OPEN_ID="o", OM_TENCENT_ACCESS_TOKEN="a", OM_TENCENT_MEETING_ID="m")
        files = [{"record_file_id":key,"record_end_time":1798092000000} for key in ("good","pending","temporarily-broken","private")]
        listing = {"record_meetings":[{"meeting_id":"m","record_files":files}]}
        feed = Feed(conf)
        with patch.object(source_readers, "api", side_effect=[listing, {"meeting_minute":{"minute":"ready"}}, {},
                                                     source_readers.SourceError("暂时失败"), source_readers.SourceError("访问受限",403)]):
            feed.refresh("tencent")
        snap = feed.snapshot()
        self.assertEqual([row["id"] for row in snap["events"]], ["good"])
        window = snap["coverage"]["tencent"]
        self.assertEqual(window["state"], "ready")
        self.assertEqual(window["unavailable"], {"pending":"pending","temporarily-broken":"retry","private":"denied"})
        self.assertLess(window["from"], window["through"])
        with patch.object(source_readers, "api", side_effect=source_readers.SourceError("权限不足",403)):
            feed.refresh("tencent")
        self.assertEqual(feed.snapshot()["coverage"]["tencent"], {"state":"denied"})
        self.assertEqual(feed.snapshot()["events"], [])
        with patch.object(source_readers, "api", side_effect=TimeoutError()):
            feed.refresh("tencent")
        self.assertEqual(feed.snapshot()["coverage"]["tencent"], {"state":"retry"})


if __name__ == "__main__":
    unittest.main()

