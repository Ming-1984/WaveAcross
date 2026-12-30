"""Background collection, process restart and rolling permissions with isolated upstreams."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from room import Room
from source_feed import Feed, required
from shared import SourceError, iso
from source_journal import SourceJournal, exception_signal


class SourceJournalTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.path = Path(self.directory.name) / "isolated.db"
        self.conf = {key: key for keys in required.values() for key in keys}
        self.conf["OM_TENCENT_MEETING_ID"] = "pinned"
        self.now = 1760000000

    def start(self, org="research", conf=None):
        conf = self.conf if conf is None else conf
        return Feed(conf, journal=SourceJournal(Room(self.path, org), conf))

    def event(self, key, version, **kwargs):
        return dict(provider="feishu", origin="live", id=key, at=iso(self.now-10),
                    version=str(version), sourceRevision=version, body="PRIVATE FIXTURE BODY", **kwargs)

    def poll(self, feed, at, rows):
        with patch("waveacross_runtime.source_readers.time.time", return_value=at), patch("waveacross_runtime.source_readers.feishu", return_value=(rows, "ok")):
            feed.refresh("feishu")

    def test_closed_browser_restart_revisions_and_withdrawal(self):
        feed = self.start()
        first = self.event("a", 10)
        # No snapshot consumer is running while the source is first ingested and updated.
        self.poll(feed, self.now, [first])
        self.poll(feed, self.now+60, [first, self.event("b", 10)])
        restored = self.start()
        self.assertEqual(restored.snapshot()["events"], [])
        self.assertEqual(restored.history["feishu"]["versions"], 2)
        self.poll(restored, self.now+200, [self.event("b", 10), self.event("a", 11), first])
        self.assertEqual({r["id"]: r["receivedAt"] for r in restored.snapshot()["events"]},
                         {"a": self.now+200, "b": self.now+60})
        self.poll(restored, self.now+220, [first, self.event("a", 12, deleted=True)])
        self.poll(restored, self.now+300, [self.event("a", 12, deleted=True)])
        self.assertTrue(restored.snapshot()["events"][0]["deleted"])
        self.poll(restored, self.now+500, [self.event("a", 11)])
        self.assertEqual(restored.snapshot()["events"], [])
        self.assertEqual(restored.coverage["feishu"]["unavailable"]["a"], "deleted")
        ledger = restored.journal.history("feishu", "receipts")
        self.assertEqual([r["state"] for r in ledger["items"]], ["withdrawn", "superseded", "observed", "superseded"])
        self.assertEqual(ledger["items"][-1]["seen"], self.now)
        self.assertEqual(restored.history["feishu"]["gaps"], 0)
        self.assertNotIn(b"PRIVATE FIXTURE BODY", self.path.read_bytes())

    def test_gaps_partial_read_denial_and_scope(self):
        feed = self.start()
        self.poll(feed, self.now, [self.event("a", 10)])
        restart = self.start()
        with patch("waveacross_runtime.source_readers.time.time", return_value=self.now+100), patch("waveacross_runtime.source_readers.feishu", side_effect=SourceError("denied",403)):
            restart.refresh("feishu")
        self.assertEqual(restart.events["feishu"], [])
        self.assertEqual(restart.coverage["feishu"]["state"], "denied")
        self.assertEqual(restart.history["feishu"]["through"], self.now)
        self.poll(restart, self.now+86400*3, [])
        self.assertEqual(restart.events["feishu"], [])
        self.assertEqual(restart.journal.history("feishu","gaps")["items"][0]["after"], self.now)
        self.assertEqual(restart.journal.history("feishu","gaps")["items"][0]["until"], self.now+86400*2)
        self.assertEqual(len(restart.journal.history("feishu","receipts")["items"]), 1)
        self.assertIsNone(self.start("another-org").history["feishu"])
        self.assertIsNone(self.start(conf={**self.conf, "OM_FEISHU_CHAT_ID": "another"}).history["feishu"])
        self.assertIsNotNone(self.start(conf={**self.conf, "OM_FEISHU_APP_SECRET": "rotated"}).history["feishu"])
        # Malformed page data rolls back the watermark and any preceding insert.
        with self.assertRaises(KeyError):
            restart.journal.record("feishu", self.now+86400*4, self.now+86400*5,
                                   [self.event("new", 20), {"id":"invalid"}], {})
        self.assertEqual(restart.journal.summary("feishu")["through"], self.now+86400*3)
        self.assertEqual(restart.journal.summary("feishu")["objects"], 1)

    def test_completed_read_time_is_distinct_from_requested_time_window(self):
        journal=self.start().journal
        rows=journal.record("feishu", self.now-86400, self.now, [self.event("slow",10)], {},
                            received=self.now+120)
        self.assertEqual(rows[0]["receivedAt"], self.now+120)
        self.assertEqual(journal.summary("feishu")["through"], self.now)

    def test_tencent_initial_observation_and_stable_paging(self):
        feed = self.start()
        rows = [dict(id=str(i), version="v1", at=iso(self.now-30), body="PRIVATE FIXTURE BODY",
                     origin="live", provider="tencent") for i in range(90)]
        with patch("waveacross_runtime.source_readers.time.time", return_value=self.now), patch("waveacross_runtime.source_readers.tencent", return_value=(rows,"ok")):
            feed.refresh("tencent")
        first = feed.journal.history("tencent","receipts")
        with patch("waveacross_runtime.source_readers.time.time", return_value=self.now+100), patch("waveacross_runtime.source_readers.tencent", return_value=(rows,"ok")):
            feed.refresh("tencent")
        second = feed.journal.history("tencent","receipts",first["next"])
        third = feed.journal.history("tencent","receipts",second["next"])
        ids = [r["id"] for page in (first,second,third) for r in page["items"]]
        self.assertEqual((len(ids), len(set(ids)), third["next"]), (90,90,None))
        self.assertEqual(feed.journal.summary("tencent")["versions"], 90)

    def test_discovery_journal_isolated_from_pinned_scope_and_other_organizations(self):
        auto = dict(self.conf, OM_TENCENT_DISCOVERY="user-recordings")
        del auto["OM_TENCENT_MEETING_ID"]
        discovered = self.start(conf=auto)
        discovered.journal.record("tencent", self.now-86400, self.now,
                                  [dict(id="recording", version="v1", at=iso(self.now-50))], {})
        self.assertEqual(self.start(conf=auto).history["tencent"]["objects"], 1)
        self.assertIsNone(self.start().history["tencent"])
        self.assertIsNone(self.start(conf={**auto, "OM_TENCENT_OPEN_ID": "other"}).history["tencent"])
        self.assertIsNone(self.start("other-org", conf=auto).history["tencent"])
        self.assertEqual(self.start(conf={**auto, "OM_TENCENT_ACCESS_TOKEN": "rotated"}).history["tencent"]["objects"], 1)

    def test_signal_contract(self):
        for value in ("本轮失败次数为零", "暂时假设会失败", "without any failures", "显卡在正常运行"):
            self.assertFalse(exception_signal(value), value)
        for value in ("两队列效应方向相反", "三家里两家只接受免费试用", "A 型机启动失败", "从 80% 降至 30%"):
            self.assertTrue(exception_signal(value), value)

    def test_tencent_restore_gets_a_new_receipt_and_does_not_reactivate_old_citations(self):
        feed = self.start()
        snapshots = []
        for i, text in enumerate(("A","B","A","A","B","A")):
            item = dict(id="file",version=text,body=text,at=iso(self.now),provider="tencent",origin="live")
            with patch("waveacross_runtime.source_readers.tencent", return_value=([item],"ok")), patch("waveacross_runtime.source_readers.time.time",return_value=self.now+i):
                feed.refresh("tencent")
            row, = feed.snapshot()["events"]
            snapshots.append((row["version"],row["journalSeq"]))
        self.assertEqual(snapshots[2],snapshots[3])
        self.assertEqual(len(set(snapshots)),5)
        self.assertEqual([p[0] for p in snapshots[:2]],["A","B"])
        self.assertEqual(feed.history["tencent"]["versions"],5)

    def test_offline_candidate_restart_scope_recheck_recall_and_handling(self):
        conf = dict(self.conf,OM_KEYWORDS="冷启动")
        feed = self.start(conf=conf)
        row = dict(self.event("note", 10), body="冷启动失败，PRIVATE_CHAT")
        meeting = dict(self.event("file","1"), provider="tencent",body="冷启动成功，PRIVATE_MEETING")
        with patch("waveacross_runtime.source_readers.tencent", return_value=([meeting],"ok")),patch("waveacross_runtime.source_readers.time.time",return_value=self.now):
            feed.refresh("tencent")
        self.poll(feed,self.now,[row])
        queue = feed.snapshot()["candidateQueue"]
        item, = queue["items"]
        self.assertIsNotNone(item["meetingSeq"])
        seq = item["seq"]
        self.assertNotIn("PRIVATE",str(queue))
        self.assertNotIn(b"PRIVATE_CHAT",self.path.read_bytes())
        self.assertNotIn(b"PRIVATE_MEETING",self.path.read_bytes())
        self.assertEqual(self.start("elsewhere",conf=conf).candidate_page()["items"],[])
        restarted=self.start(conf=conf)
        self.assertEqual(restarted.candidate_page()["items"],[])
        later=self.now+30*3600
        self.poll(restarted,later,[])
        self.assertEqual(restarted.candidate_page()["items"],[dict(item,meetingSeq=None)])
        self.assertFalse(restarted.snapshot()["events"])
        denied = SourceError("forbidden",403)
        with patch("waveacross_runtime.source_readers.feishu", side_effect=denied):
            restarted.refresh("feishu")
        self.assertEqual(restarted.candidate_page()["items"],[])
        with self.assertRaises(PermissionError):
            restarted.candidate_action(seq,"check")
        self.poll(restarted,later+10,[])
        def deny_item(mid,unavailable):
            unavailable[mid]="denied"
        with patch.object(restarted,"single_message",side_effect=deny_item):
            self.assertEqual(restarted.candidate_action(seq,"check"),"denied")
        with restarted.journal.room.db() as db:
            self.assertEqual(db.execute("SELECT access_state,rechecked_at FROM source_receipt WHERE seq=?",(seq,)).fetchone()[:],
                             ("denied",None))
        with patch.object(restarted,"single_message",return_value=row),patch("waveacross_runtime.source_readers.time.time",return_value=later+20):
            self.assertEqual(restarted.candidate_action(seq,"check"),"ready")
        self.assertEqual(restarted.events["feishu"][0]["body"],row["body"])
        with restarted.journal.room.db() as db:
            self.assertEqual(db.execute("SELECT access_state,rechecked_at FROM source_receipt WHERE seq=?",(seq,)).fetchone()[:],
                             ("ready",later+20))
        self.assertEqual(restarted.history["feishu"]["through"],later+10)
        with patch.object(restarted,"single_message",return_value=self.event("note",11,deleted=True)):
            self.assertEqual(restarted.candidate_action(seq,"check"),"deleted")
        self.assertEqual(restarted.candidate_page()["items"],[])
        with self.assertRaises(PermissionError):
            restarted.candidate_action(seq,"dismiss")
        self.poll(restarted,later+30,[dict(self.event("new",12),body="两队列效应方向相反")])
        fresh, = restarted.candidate_page()["items"]
        self.assertEqual(restarted.candidate_action(fresh["seq"],"dismiss"),"dismissed")
        self.assertEqual(restarted.candidate_action(fresh["seq"],"dismiss"),"dismissed")
        self.poll(restarted,later+40,[dict(self.event("new",12),body="两队列效应方向相反")])
        self.assertEqual(restarted.candidate_page()["items"],[])
        self.assertTrue(restarted.events["feishu"][0]["candidateHandled"])

    def test_single_message_requires_matching_group_and_id(self):
        feed=self.start()
        feed.token["token"]="fixture"
        data={"chat_id":"outside", "message_id":"note", "msg_type":"text", "create_time":str(self.now*1000),
              "body":{"content":'{"text":"PRIVATE"}'}}
        for record in (data,dict(data,chat_id=self.conf["OM_FEISHU_CHAT_ID"],message_id="other")):
            unavailable={}
            with patch("waveacross_runtime.source_readers.api",return_value={"data":{"items":[record]}}):
                self.assertIsNone(feed.single_message("note",unavailable))
            self.assertEqual(unavailable,{"note":"missing"})
