import http.client
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest
from uuid import uuid4
import importlib.util
from http.server import ThreadingHTTPServer

from tests.browser.legacy.membership import Memberships
from catalog import MeetingCatalog
from room import Room

spec = importlib.util.spec_from_file_location("wa_publications", Path(__file__).resolve().parents[1] / "odoo" / "publications.py")
publications = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publications)


class GovernedWorkspace(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "rooms.sqlite3"
        self.room = Room(self.path, str(uuid4()))
        self.other = Room(self.path, str(uuid4()))
        self.members = Memberships(self.room, "A")
        self.others = Memberships(self.other, "B")

    def test_governance_applies_to_existing_invites_members_and_agents_only_in_selected_org(self):
        person = self.others.issue("测试成员")
        code = self.members.invite()["invite"]
        self.members.join(person["account_id"], code)
        outstanding = self.members.invite()["invite"]
        _, grant = self.room.issue("agent", "验证 Agent")
        old_actor = self.room.principal(grant)
        self.room.enable_governance()
        self.assertIsNone(self.room.principal(grant))
        self.assertIsNone(self.members.principal(person["token"], self.room.org))
        self.assertEqual(self.others.groups(person["account_id"]), [{"id": self.other.org, "name": "B"}])
        self.assertIsNotNone(self.others.principal(person["token"], self.other.org))
        with self.assertRaises(PermissionError):
            self.others.join(person["account_id"], outstanding)
        with self.assertRaises(PermissionError):
            self.members.invite()
        with self.assertRaises(PermissionError):
            self.members.issue("新成员")
        with self.assertRaises(PermissionError):
            self.room.issue("agent", "新授权")
        with self.assertRaises(PermissionError):
            self.room.post(old_actor, {"nonce": "test-post-001", "body": "旧授权"})
        with Room(self.path, self.room.org).db() as db:
            self.assertTrue(self.room.governed(db, self.room.org))

    def test_legacy_publication_owner(self):
        room = self.room
        room.enable_governance()
        reader = publications.PublishedRoom(self.path, room.org, initialize=False)
        self.assertTrue(reader.publication("findings", None, {})["empty_library"])
        with room.db() as db:
            self.assertFalse(room.local_editions(db))
            self.assertTrue(self.other.local_editions(db))
        room.save_finding(dict(topic="test", title="Legacy", version=1, finding="One", conditions="Two", next="Three"))
        with room.db() as db:
            self.assertTrue(room.local_editions(db))
            db.execute("CREATE TABLE odoo_edition_owners (org TEXT PRIMARY KEY)")
            db.execute("INSERT INTO odoo_edition_owners VALUES(?)", (room.org,))
            self.assertFalse(room.local_editions(db))
        self.assertFalse(room.findings())
        self.assertFalse(room.finding("test"))

    def test_published_excerpt_requires_current_receipt(self):
        from datetime import datetime, timezone
        from source_journal import SourceJournal

        self.room.enable_governance()
        reader = publications.PublishedRoom(self.path, self.room.org, initialize=False)
        journal = SourceJournal(self.room, {"OM_FEISHU_APP_ID": "app", "OM_FEISHU_CHAT_ID": "chat"})
        now = 1730000000
        event = dict(id="note", version="v1", sourceRevision=1, body="旧摘录",
                     at=datetime.fromtimestamp(now, timezone.utc).isoformat())
        receipt = journal.record("feishu", now-100, now, [event], {})[0]["journalSeq"]
        original = dict(name="消息来源", locator="第三行", excerpt="旧摘录")
        manual = dict(name="访谈", locator="第六行", excerpt="手工摘录")
        for version in (1, 2):
            self.room.save_finding(dict(topic="heat", version=version, title="温度", finding="需复核",
                                        conditions="相同批次", next="复测",
                                        evidence=[dict(original, journal_seq=receipt), manual]))

        def verify(state):
            expected = original if state == "observed" else dict(name="", locator="", excerpt="")
            for params in ({}, {"version": 1}):
                view = reader.publication("findings", "heat", params)
                self.assertEqual(view["evidence"], [dict(expected, source_status=state), manual])

        verify("observed")
        journal.scan_state("feishu", "denied")
        verify("denied")
        journal.scan_state("feishu", "waiting")
        verify("unknown")
        journal.record("feishu", now+3600, now+90000, [], {})
        verify("expired")
        journal.record("feishu", now, now+90050, [event], {}, single=True)
        verify("observed")
        journal.record("feishu", now+3700, now+90100, [dict(event, version="v2", sourceRevision=2)], {})
        verify("superseded")
        journal.record("feishu", now+3800, now+90200, [dict(event, version="v3", sourceRevision=3, deleted=True, body="")], {})
        verify("withdrawn")
        self.assertEqual(self.room.finding("heat")["versions"][0]["evidence"][0]["excerpt"], "旧摘录")

    def test_publication_reader_pagination_isolation_and_retraction(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), publications.handler(self.path, "test-service"))
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)

        def read(room, suffix="", token="test-service", resource="findings"):
            connection = http.client.HTTPConnection("127.0.0.1", server.server_port)
            try:
                connection.request("GET", "/v1/organizations/" + room.org + "/" + resource + suffix,
                                   headers={"Authorization": "Bearer " + token})
                res = connection.getresponse()
                data = res.read()
                return res.status, json.loads(data) if res.status == 200 else None
            finally:
                connection.close()

        card = dict(version=1, title="研究判断", finding="已发布摘要", conditions="适用范围", next="复核",
                    evidence=[dict(name="原材料", locator="原始位置", excerpt="明确授权公开的选摘")])
        self.room.enable_governance()
        for i in range(31):
            self.room.save_finding(dict(card, topic=f"topic-{i:02}"))
        self.other.save_finding(dict(card, topic="separate", finding="独立组织资料"))
        self.assertEqual(read(self.room, token="wrong")[0], 403)
        self.assertEqual(read(self.other), (200, {"bound": False, "items": [], "next": None}))
        status, page = read(self.room)
        self.assertEqual((status, len(page["items"]), page["next"]), (200, 30, "topic-29"))
        self.assertNotIn("evidence", page["items"][0])
        self.room.save_finding(dict(card, topic="topic-00", version=2, change="复核新观察"))
        detail = read(self.room, "/topic-00?version=1")[1]
        self.assertEqual((detail["version"], detail["current_version"]), (1, 2))
        self.assertEqual(detail["evidence"][0]["locator"], "原始位置")
        self.assertNotIn("task", detail)
        self.assertEqual(read(self.room, "/separate")[0], 404)
        self.assertEqual(read(self.other, "/separate")[0], 404)
        self.assertEqual(read(self.room, "?after=topic-29")[1]["items"][0]["topic"], "topic-30")
        select = "?topics=topic-30,separate,topic-00"
        self.assertEqual(read(self.room, select)[1]["items"], [
            {"topic": "topic-00", "version": 2, "title": "研究判断"},
            {"topic": "topic-30", "version": 1, "title": "研究判断"},
        ])
        self.assertEqual(read(self.other, select)[1]["items"], [])
        for invalid in ("?topics=bad%20key", "?topics=one,,two", "?topics=x&after=a", "?topics=" + ",".join(["x"]*31)):
            self.assertEqual(read(self.room, invalid)[0], 400)
        self.room.save_finding(dict(topic="topic-30", version=1, withdraw=True))
        self.assertEqual(read(self.room, "?topics=topic-30")[1]["items"], [])
        self.assertEqual(read(self.room, "?after=topic-29")[1]["items"], [])
        self.assertEqual(read(self.room, "/topic-30?version=1")[0], 404)

        window = "/topic-00?start=2026-01-01T00:00:00Z&until=2026-01-07T00:00:00Z"
        self.assertEqual(read(self.room, window, resource="digests")[0], 200)
        with self.room.db() as db:
            db.execute("CREATE TABLE odoo_edition_owners (org TEXT PRIMARY KEY)")
            db.execute("INSERT INTO odoo_edition_owners VALUES(?)", (self.room.org,))
        for suffix in ("", select, "/topic-00", "/topic-00?version=1"):
            self.assertEqual(read(self.room, suffix)[0], 503)
        self.assertEqual(read(self.room, window, resource="digests")[0], 503)
        self.assertEqual(read(self.room, window, resource="meetings")[0], 200)
        self.assertEqual(read(self.room, resource="meetings")[0], 200)
        self.other.enable_governance()
        self.assertEqual(read(self.other, "/separate")[1]["finding"], "独立组织资料")

    def test_approved_meeting_directory_is_read_only_and_scoped(self):
        catalog = MeetingCatalog(self.room)
        card = dict(title="组织会议", start=110, end=120, kind="discussion", cities=["berlin","shenzhen"],
                    join="", topic=None)
        catalog.write({"id":"local-owner"}, {"key":"private-source-key","revision":0,"card":card})
        room = publications.PublishedRoom(self.path, self.room.org, initialize=False)
        self.assertFalse(room.publication("meetings", None, {})["bound"])
        self.room.enable_governance()
        page = room.publication("meetings", None, {})
        self.assertEqual([r["card"]["title"] for r in page["items"]], ["组织会议"])
        self.assertNotIn("key", page["items"][0])
        self.other.enable_governance()
        other = publications.PublishedRoom(self.path, self.other.org, initialize=False)
        self.assertEqual(other.publication("meetings", None, {})["items"], [])
