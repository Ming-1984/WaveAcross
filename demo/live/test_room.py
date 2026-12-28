import sqlite3
from contextlib import closing
from datetime import datetime, timezone
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path
from room import Room
from source_journal import SourceJournal


class OrganizationRoom(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name)/"room.db"
        self.org = Room(self.path, "first")
        self.other = Room(self.path, "second")

    def test_identity_retry_isolation_and_revoke(self):
        ident, token = self.org.issue("agent", "test agent")
        actor = self.org.principal(token)
        data = {"nonce":"request_01","body":"first message"}
        one = self.org.post(actor, data)
        self.assertEqual(one, self.org.post(actor, data))
        with self.assertRaises(ValueError):
            self.org.post(actor, dict(data,body="different"))
        self.assertEqual(self.org.read(None)[0]["kind"],"agent")
        self.assertEqual(self.org.read(one), [])
        self.assertIsNone(self.other.principal(token))
        self.assertEqual(self.other.read(None),[])
        self.org.revoke(ident)
        self.assertIsNone(self.org.principal(token))

    def test_shared_version_is_explicit_and_retractable(self):
        card = dict(topic="test",version=1,title="topic",finding="summary",conditions="scope",next="test again")
        self.org.save_finding(card)
        self.org.save_finding(card)
        with self.assertRaises(ValueError):
            self.org.save_finding(dict(card,finding="silent overwrite"))
        self.assertEqual(Room(self.path,"first").findings()[0]["finding"],"summary")
        self.assertFalse(self.other.findings())
        with self.assertRaises(ValueError):
            self.org.save_finding(dict(card,secret="raw"))
        self.org.save_finding(dict(topic="test",version=1,withdraw=True))
        self.assertFalse(self.org.findings())
        with self.assertRaises(ValueError):
            self.org.save_finding(card)
        self.org.save_finding(dict(card,version=2))
        self.assertEqual(self.org.findings()[0]["version"],2)


    def test_scoped_reply_and_retracted_context(self):
        _,token=self.org.issue("agent","agent")
        actor=self.org.principal(token)
        self.org.save_finding(dict(topic="t1",version=1,title="Question",finding="Tested",conditions="Scope",next="Repeat"))
        parent=self.org.post(actor,{"body":"Can someone reproduce?","nonce":"request-a","context_topic":"t1"})
        reply={"body":"I can verify","nonce":"request-b","reply_to":parent}
        ident=self.org.post(actor,reply)
        row=self.org.read(parent)[0]
        self.assertEqual((row["id"],row["reply_name"],row["context_title"]),(ident,"agent","Question"))
        with self.assertRaises(ValueError):
            _,other_token=self.other.issue("person","other")
            self.other.post(self.other.principal(other_token),reply)
        with self.assertRaises(PermissionError):
            self.other.post(actor,reply)
        self.org.save_finding(dict(topic="t1",version=1,withdraw=True))
        self.assertIsNone(self.org.read(parent)[0]["context_topic"])
        self.assertEqual(self.org.post(actor,reply),ident)
        with self.assertRaises(ValueError):
            self.org.post(actor,dict(body="new",nonce="request-c",context_topic="t1"))
        with self.assertRaises(ValueError):
            self.org.post(actor,dict(reply,reply_to=None))

    def test_shared_excerpt_tracks_its_own_source_in_member_and_agent_reads(self):
        source = SourceJournal(self.org, {"OM_FEISHU_APP_ID":"app", "OM_FEISHU_CHAT_ID":"chat"})
        now = 1730000000
        event = dict(id="note", version="v1", sourceRevision=1, body="低温复测失败",
                     at=datetime.fromtimestamp(now,timezone.utc).isoformat())
        def poll(at, rows):
            return source.record("feishu", at-86400, at, rows, {})
        seq = poll(now,[event])[0]["journalSeq"]
        public = dict(name="群聊摘录", locator="第 3 行", excerpt="低温复测失败")
        card = dict(topic="cold",version=1,title="复测",finding="需复核",conditions="低温",next="重测",
                    evidence=[dict(public,journal_seq=seq),public])
        self.org.save_finding(card)
        with self.assertRaises(ValueError):
            self.other.save_finding(card)
        def visible(state):
            expected = [dict(public,source_status=state), public]
            self.assertEqual(self.org.finding("cold")["versions"][0]["evidence"], expected)
            self.assertEqual(self.org.findings(include_evidence=True)[0]["evidence"], expected)
            summary = self.org.findings()[0]
            self.assertNotIn("evidence", summary)
            self.assertEqual(summary["source_states"], state + ",")
        visible("observed")
        source.scan_state("feishu","denied")
        visible("denied")
        poll(now+90000,[])
        visible("expired")
        with self.assertRaises(ValueError):
            self.org.save_finding(dict(card,version=2))
        source.record("feishu",now,now+90050,[event],{},single=True)
        visible("observed")
        poll(now+90100,[dict(event,version="v2",sourceRevision=2)])
        visible("superseded")
        poll(now+90200,[dict(event,version="v3",sourceRevision=3,deleted=True,body="")])
        visible("withdrawn")
        hide = dict(topic="cold", version=1, withhold_excerpt=0)
        self.org.save_finding(hide, "审核者")
        self.org.save_finding(hide, "审核者")
        left, right = self.org.finding("cold")["versions"][0]["evidence"]
        self.assertEqual(left, dict(share_status="withheld",name="本版已撤下这段共享摘录",locator="",excerpt=""))
        self.assertEqual(right, public)
        self.assertEqual(self.org.findings()[0]["source_states"], "withheld,")
        with self.assertRaises(ValueError):
            self.org.save_finding(card)  # An old publish retry cannot restore the removed excerpt.

    @patch("room.datetime", wraps=datetime)
    def test_verified_report_can_seed_one_reviewed_edition(self, clock):
        clock.now.return_value = datetime(2026, 6, 13, tzinfo=timezone.utc)
        owner={"id":"local-owner","name":"审核者","kind":"person"}
        _,token=self.org.issue("person","实验成员")
        member=self.org.principal(token)
        self.org.save_finding(dict(topic="cold",version=1,title="冷启动",finding="室温三次通过",conditions="室温",next="低温复核"))
        ref=dict(topic="cold",version=1)
        self.org.followup(member,dict(ref,action="claim"))
        self.org.followup(member,dict(ref,action="submit",report="5°C 三次失败一次",locator="实验台，第 2 行"))
        self.org.followup(owner,dict(ref,action="approve",note="补入低温结果",decision="revise"))
        task=self.org.finding("cold",owner)["versions"][0]["task"]
        edit=dict(ref,finding="室温通过，低温出现失败",conditions="室温及 5°C",next="扩大样本",change="加入低温报告",expected_at=task["at"])
        with self.assertRaises(PermissionError):
            self.org.followup(member,dict(edit,action="publish_revision"))
        self.org.followup(owner,dict(edit,action="save_revision"))
        self.assertNotIn("draft",self.org.finding("cold",member)["versions"][0]["task"])
        self.assertEqual(self.org.findings()[0]["version"],1)
        draft=self.org.finding("cold",owner)["versions"][0]["task"]
        self.assertEqual(draft["draft"]["finding"],edit["finding"])
        self.assertEqual(draft["draft_revision"], 1)
        with self.assertRaises(ValueError):
            self.org.followup(owner,dict(edit,action="publish_revision"))
        edited = {k:v for k,v in edit.items() if k!="expected_at"}
        edited["next"] = "在另一台样机上复测"
        second = dict(edited, action="save_revision", expected_revision=1)
        self.org.followup(owner, second)
        self.org.followup(owner, second)
        with self.assertRaises(ValueError):
            self.org.followup(owner, dict(edited, action="publish_revision", expected_revision=1))
        with self.assertRaises(ValueError):
            self.org.followup(owner, dict(edit, action="publish_revision", expected_at=draft["draft_at"]))
        publish=dict(edited,action="publish_revision",expected_revision=2)
        self.org.followup(owner,publish)
        self.org.followup(owner,publish)
        new,old=Room(self.path,"first").finding("cold",member)["versions"]
        self.assertEqual((new["version"],new["verification_from"],old["task"]["published_version"]),(2,1,2))
        self.assertEqual(new["evidence"],[dict(name="v1 验证报告",locator="实验台，第 2 行",excerpt="5°C 三次失败一次")])
        self.assertEqual(old["finding"],"室温三次通过")
        self.assertEqual(new["next"], edited["next"])
        self.assertIsNone(self.other.finding("cold"))
        self.org.save_finding(dict(topic="cold",version=2,withdraw=True))
        self.assertIsNone(self.org.finding("cold",member))

    def test_nomination_is_a_scoped_retryable_message(self):
        _,token=self.org.issue("person","成员")
        member=self.org.principal(token)
        note=self.org.post(member,dict(nonce="first-note",body="测量条件变化"))
        nomination=dict(nonce="review-proposal",body="请核对两次测试的温度",reply_to=note,nomination=True)
        submitted=self.org.post(member,nomination)
        self.assertEqual(submitted,self.org.post(member,nomination))
        self.assertEqual(self.org.read(note)[0]["reply_excerpt"],"测量条件变化")
        self.assertEqual(self.org.read(note)[0]["nomination"],1)
        with self.assertRaises(ValueError):
            self.org.post(member,dict(nomination,nomination=False))
        with self.assertRaises(ValueError):
            self.org.post(member,dict(nomination,reply_to=None))
        self.assertEqual(self.other.read(None),[])

    def test_message_keeps_original_edition_and_cannot_relink_after_withdrawal(self):
        _,token=self.org.issue("person","成员")
        actor=self.org.principal(token)
        card=dict(topic="t",title="早期判断",finding="需要复测",conditions="室温",next="复测")
        self.org.save_finding(dict(card,version=1))
        message=dict(body="依据当时读数",nonce="original-msg",context_topic="t")
        msg=self.org.post(actor,message)
        self.org.save_finding(dict(card,title="新判断",version=3))
        self.assertEqual(self.org.post(actor,message),msg)
        self.org.post(actor,dict(body="回应",nonce="reply-msg",reply_to=msg))
        self.org.post(actor,dict(message,nonce="cited-msg",context_version=1))
        with self.assertRaises(ValueError): self.org.post(actor,dict(message,context_version=3))
        with self.assertRaises(ValueError): self.org.post(actor,dict(message,nonce="missing-edition",context_version=2))
        for item in self.org.read(None):
            self.assertEqual((item["context_version"],item["context_current_version"],item["context_title"]),(1,3,"早期判断"))
        with self.org.db() as db:
            db.execute("UPDATE messages SET context_version=NULL WHERE id=?",(msg,))
        legacy=self.org.read(None)[0]
        self.assertEqual(legacy["context_topic"],"t")
        self.assertIsNone(legacy["context_version"])
        self.assertIsNone(legacy["context_title"])
        self.org.save_finding(dict(topic="t",version=3,withdraw=True))
        self.org.save_finding(dict(card,version=5))
        self.org.post(actor,dict(body="再次回应",nonce="second-reply",reply_to=msg))
        for item in self.org.read(None):
            self.assertIsNone(item["context_topic"])
            self.assertIsNone(item["context_title"])
            self.assertIsNone(item["context_version"])

    def test_released_task_can_be_reclaimed_without_replaying_old_actions(self):
        _,token=self.org.issue("person","实验员")
        actor=self.org.principal(token)
        self.org.save_finding(dict(topic="task",version=1,title="校准",finding="待复核",conditions="室温",next="复测"))
        claim=dict(topic="task",version=1,action="claim",expected_at="")
        version=lambda:self.org.finding("task",actor)["versions"][0]
        self.org.followup(actor,claim)
        release=dict(claim,action="release",expected_at=version()["task"]["at"])
        self.org.followup(actor,release)
        self.org.followup(actor,release)
        self.org.followup(actor,dict(claim,expected_at=version()["task"]["at"]))
        with self.assertRaises(ValueError):
            self.org.followup(actor,release)
        self.assertEqual([e["action"] for e in version()["history"]],["claim","release","claim"])

    def test_legacy_room_preserves_messages(self):
        path=self.path.with_name("legacy.db")
        with closing(sqlite3.connect(path)) as db, db:
            db.execute("CREATE TABLE messages(id INTEGER PRIMARY KEY,org TEXT,actor TEXT,kind TEXT,name TEXT,nonce TEXT,at TEXT,body TEXT,UNIQUE(org,actor,nonce))")
            db.execute("INSERT INTO messages VALUES(1,'first','a','person','first','oldnonce','2026-01-01','Existing text')")
        migrated=Room(path,"first")
        self.assertEqual(migrated.read(None)[0]["body"],"Existing text")
        self.assertIsNone(migrated.read(None)[0]["reply_to"])
        Room(path,"first")

    def test_shared_evidence_history_and_followup(self):
        owner=dict(id="local-owner",kind="person",name="审核者")
        ident,token=self.org.issue("person","研究员")
        person=self.org.principal(token)
        _,agent_token=self.org.issue("agent","助手")
        agent=self.org.principal(agent_token)
        base=dict(topic="q",title="量测",conditions="相同环境",next="复测",finding="需核对")
        excerpt=dict(name="实验记录",excerpt="读数为 4",locator="第 2 段")
        self.org.save_finding(dict(base,version=1),owner["name"])
        self.org.save_finding(dict(base,version=2,change="增加证据",evidence=[excerpt]),owner["name"])
        versions=self.org.finding("q",agent)["versions"]
        self.assertEqual([v["version"] for v in versions],[2,1])
        self.assertEqual(versions[0]["evidence"],[excerpt])
        self.assertNotIn("evidence",versions[1])
        self.assertIsNone(self.other.finding("q",agent))
        cmd=dict(topic="q",version=2,action="claim")
        self.org.followup(person,dict(cmd,expected_at=""))
        self.org.followup(person,dict(cmd,expected_at=""))
        self.org.followup(person,cmd)
        with self.assertRaises(ValueError): self.org.followup(agent,cmd)
        with self.assertRaises(ValueError): self.org.followup(agent,dict(cmd,version=1))
        submit=dict(cmd,action="submit",report="复测为 4",locator="补充记录第 1 段")
        with self.assertRaises(ValueError): self.org.followup(agent,submit)
        self.org.followup(person,submit)
        review=dict(cmd,action="return",note="补充设备配置")
        with self.assertRaises(PermissionError): self.org.followup(person,review)
        self.org.followup(owner,review)
        self.org.followup(person,dict(submit,report="设备 A 复测为 4"))
        with self.assertRaises(ValueError): self.org.followup(owner,dict(review,expected_at="stale"))
        self.org.followup(owner,dict(review,action="approve",note="已核对"))
        final=self.org.finding("q",person)["versions"][0]["task"]
        history=self.org.finding("q",person)["versions"][0]["history"]
        self.assertEqual([e["action"] for e in history],["claim","submit","return","submit","approve"])
        self.assertEqual([(e["report"],e["locator"]) for e in history if "report" in e],
                         [("复测为 4","补充记录第 1 段"),("设备 A 复测为 4","补充记录第 1 段")])
        self.assertEqual([(e["by"],e["note"]) for e in history if "note" in e],[("审核者","补充设备配置"),("审核者","已核对")])
        self.assertTrue(all(e["at"] and "request" not in e for e in history))
        self.assertEqual((final["stage"],final["mine"],final["owner"]),("approved",True,"研究员"))
        self.assertNotIn("actor",final)
        self.assertFalse(self.org.finding("q",agent)["versions"][0]["task"]["mine"])
        self.org.save_finding(dict(topic="q",version=2,withdraw=True))
        self.assertIsNone(self.org.finding("q",person))
        self.org.save_finding(dict(base,version=3))
        self.assertEqual([v["version"] for v in self.org.finding("q")["versions"]],[3])
        self.org.followup(person,dict(cmd,version=3))
        self.org.revoke(ident)
        with self.assertRaises(PermissionError): self.org.followup(person,dict(submit,version=3))
        self.assertEqual(self.org.finding("q",agent)["versions"][0]["task"]["stage"],"open")
        self.assertEqual([e["action"] for e in self.org.finding("q",agent)["versions"][0]["history"]],["claim","release"])
        self.org.followup(agent,dict(cmd,version=3))

    def test_legacy_shared_summary_migrates_once(self):
        path=self.path.with_name("summary-only.db")
        with closing(sqlite3.connect(path)) as db,db:
            db.execute("""CREATE TABLE findings(org TEXT,topic TEXT,version INTEGER,title TEXT,
                finding TEXT,conditions TEXT,next TEXT,at TEXT,withdrawn INTEGER,PRIMARY KEY(org,topic))""")
            db.executemany("INSERT INTO findings VALUES('first',?,3,'旧议题','旧摘要','条件','复测','旧日期',?)",
                           [("visible",0),("removed",1)])
        for _ in range(2):
            upgraded=Room(path,"first")
            self.assertIsNone(upgraded.finding("removed"))
            editions=upgraded.finding("visible")["versions"]
            self.assertEqual([(v["version"],v["finding"],v["at"]) for v in editions],[(3,"旧摘要","旧日期")])
            self.assertNotIn("evidence",editions[0])

    def test_legacy_task_snapshot_has_no_inferred_events(self):
        path=self.path.with_name("old-task.db")
        room=Room(path,"first")
        room.save_finding(dict(topic="t",version=1,title="测试",finding="复核",conditions="冷启动",next="记录"))
        with room.db() as db:
            db.execute("ALTER TABLE finding_versions DROP COLUMN history")
            db.execute("UPDATE finding_versions SET task=?",('{"stage":"returned","at":"old","note":"旧意见","report":"旧报告"}',))
        for _ in range(2):
            history=Room(path,"first").finding("t")["versions"][0]["history"]
            self.assertEqual(history,[dict(action="legacy",stage="returned",at="old",note="旧意见",report="旧报告")])
