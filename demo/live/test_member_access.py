from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock
from types import SimpleNamespace
import unittest

from member_access import coverage_state, snapshot
from room import Room


class MemberProjectionTests(unittest.TestCase):
    def test_coverage_shares_only_org_provider_state_and_time(self):
        feed = SimpleNamespace(lock=Lock(), configured=lambda name: name == "feishu", coverage={
            "feishu": {"state": "ready", "through": "2026-06-14T00:00:00Z",
                       "unavailable": {"private-message-id": "denied"}, "recordings": ["private-media-id"]}})
        self.assertEqual(coverage_state(feed, {}, "a", "b"), {"bound": False, "items": []})
        items = coverage_state(feed, {}, "a", "a")["items"]
        self.assertEqual(items, [{"provider": "tencent", "state": "unconfigured"},
                                 {"provider": "feishu", "state": "ready", "through": "2026-06-14T00:00:00Z", "partial": True},
                                 {"provider": "wecom", "state": "unconfigured"}])

    def test_snapshot_only_current_approved_excerpts_in_one_room(self):
        with TemporaryDirectory() as temp:
            path = Path(temp)/"rooms.sqlite3"
            org, other = Room(path, "a"), Room(path, "b")
            card = dict(topic="t", title="复测", version=1, finding="第一版", next="复查", conditions="室温")
            source = {"name": "获准选摘", "locator": "第2行", "excerpt": "摘录一"}
            org.save_finding({**card, "evidence": [source]})
            org.save_finding({**card, "version": 2, "finding": "第二版", "evidence": [source, {**source, "excerpt": "撤下摘录"}]})
            org.save_finding({"topic": "t", "version": 2, "withhold_excerpt": 1})
            other.save_finding({**card, "finding": "其他组织判断"})
            actor = {"id": "member-id", "name": "陈"}
            data = snapshot(org, actor, "甲", "http://127.0.0.1:8842")
            self.assertEqual([t["finding"] for t in data["topics"]], ["第二版"])
            self.assertEqual([e["body"] for e in data["evidence"]], ["摘录一"])
            self.assertEqual(data["topics"][0]["evidence_ids"], [data["evidence"][0]["id"]])
            self.assertIn("org=a&topic=t&version=2", data["topics"][0]["link"])
            self.assertNotEqual(data["scope_id"], snapshot(other, actor, "乙", "http://127.0.0.1:8842")["scope_id"])
