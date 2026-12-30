"""QA fixture for the same source store used by the isolated Odoo portal acceptance."""
import json
import time
from unittest.mock import patch

from source_feed import Feed
from source_journal import SourceJournal


def publish_following_day(room, card):
    """Replay provider responses, then publish the review through the normal room domain API."""
    now = int(time.time())
    note_at = now - 30 * 3600
    meeting_at = note_at - 25 * 3600
    conf = {"OM_TENCENT_ACCESS_TOKEN":"qa", "OM_TENCENT_OPEN_ID":"owner", "OM_TENCENT_MEETING_ID":"meeting",
            "OM_FEISHU_APP_ID":"qa", "OM_FEISHU_APP_SECRET":"qa", "OM_FEISHU_CHAT_ID":"group", "OM_KEYWORDS":"样机"}
    original = "获准摘录：室温三次成功。"
    correction = "获准摘录：低温出现一次失败。"
    message = {"message_id":"qa-field-note", "chat_id":"group", "msg_type":"text", "create_time":str(note_at*1000),
               "body":{"content":json.dumps({"text":"样机复测日志第 7 行。"+correction}, ensure_ascii=False)}}

    def provider(host, path, *, params=None, **kwargs):
        if host == "api.meeting.qq.com":
            if path == "/v1/records":
                return {"total_page":1, "record_meetings":[{"meeting_id":"meeting", "subject":"样机复测",
                        "media_start_time":meeting_at*1000, "record_files":[{"record_file_id":"qa-minutes"}]}]}
            if path == "/v1/smart/minutes/qa-minutes":
                return {"meeting_minute":{"minute":"样机研究。"+original}}
        if host == "open.feishu.cn":
            if path.endswith("/tenant_access_token/internal"):
                return {"tenant_access_token":"qa", "expire":3600}
            if path.endswith("/messages"):
                visible = params["start_time"] <= note_at <= params["end_time"]
                return {"data":{"items":[message] if visible else [], "has_more":False}}
            if path.endswith("/messages/qa-field-note"):
                return {"data":{"items":[message]}}
        raise AssertionError(f"Unexpected fixture request: {host}{path}")

    def start():
        return Feed(conf, journal=SourceJournal(room, conf))

    with patch("waveacross_runtime.source_readers.api", side_effect=provider):
        feed = start()
        for at in [meeting_at, *range(note_at, now+1, 3600)]:
            with patch("waveacross_runtime.source_readers.time.time", return_value=at):
                if at == note_at + 26*3600:
                    feed = start()  # No browser has visited; the old chat is now outside the list API window.
                feed.refresh("tencent")
                feed.refresh("feishu")
        assert feed.events["feishu"] == []
        candidate, = feed.candidate_page()["items"]
        meeting, = feed.events["tencent"]
        assert candidate["meetingSeq"] == meeting["journalSeq"]
        assert feed.candidate_action(candidate["seq"], "check") == "ready"
        note, = feed.events["feishu"]
    assert correction in note["body"] and original in meeting["body"]
    room.save_finding({**card,"version":2,"change":"已纳入低温反例","finding":"低温结果仍需复测","evidence":[
        {"name":"复测日志","locator":"第 7 行","excerpt":correction,"journal_seq":note["journalSeq"]},
        {"name":meeting["name"],"locator":meeting["locator"],"excerpt":original,"journal_seq":meeting["journalSeq"]},
    ]}, reviewer="隔离验收审核人")
    latest = room.finding(card["topic"])["versions"][0]
    assert [item["source_status"] for item in latest["evidence"]] == ["observed", "observed"]
    return feed.journal
