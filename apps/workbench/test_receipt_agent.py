from http.client import HTTPConnection
from http.cookiejar import CookieJar
import json
import os
import re
import select
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPCookieProcessor, Request, build_opener

from pi_profile import PiProfileBridge, PiProfileError
from receipt_agent import ReceiptAgent
from room import Room
from source_feed import Feed, required
from shared import SourceError, iso
from source_journal import SourceJournal


class AutomaticReceiptTest(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path=Path(folder.name)/"room.db"
        self.now=1780000000
        self.conf={key:key for values in required.values() for key in values}
        self.conf["OM_TENCENT_MEETING_ID"]="one-meeting"
        self.bridge=Mock(spec=PiProfileBridge)
        self.bridge.binding.return_value="test-provider/test-model"
        self.bridge.process.return_value={"summary":"摘要","quote":"原句","next":"验证一次"}
        self.room,self.feed,self.agent=self.start()

    def start(self, org="research", binding="slot"):
        room=Room(self.path,org)
        feed=Feed(self.conf.copy(),journal=SourceJournal(room,self.conf))
        agent=ReceiptAgent(feed,room,binding,self.bridge,lambda:self.now)
        feed.receipt_agent=agent
        return room,feed,agent

    def source(self, events, name="feishu", failure=None, feed=None):
        with patch("waveacross_runtime.source_readers.time.time",return_value=self.now),patch("waveacross_runtime.source_readers."+name,return_value=(events,"同步"),side_effect=failure):
            (feed or self.feed).refresh(name)

    def event(self, key, version="1", at=None, **extra):
        return dict(id=str(key),version=version,sourceRevision=int(version),at=iso(at or self.now),body="原句……PRIVATE_FULL_SOURCE",
                    name="测试记录",locator="原厂定位 "+str(key),**extra)

    def enable(self, provider="feishu", agent=None):
        return (agent or self.agent).action({"action":"enable","provider":provider,"model":self.bridge.binding.return_value})

    def official(self, agent=None):
        from official_sources import VendorCLI
        from official_review import OfficialReview
        agent = agent or self.agent
        return VendorCLI(agent.room), OfficialReview(agent)

    def deliver(self, cli, source, body, provider="feishu"):
        with cli.room.db() as db:
            cli.receive(db,(cli.room.org,"local-owner",provider),source,"研究记录",body,"2026-12-20T08:00:00Z")

    def test_personal_copy_grant_is_distinct_future_only_and_retryable(self):
        cli, review = self.official()
        self.deliver(cli,"old","历史原句")
        self.assertFalse(review.process_one())
        review.action("research",{"action":"review-enable","provider":"feishu","model":self.bridge.binding()})
        self.deliver(cli,"new","研究原句")
        self.deliver(cli,"new","研究原句")
        self.deliver(cli,"other","其他来源","tencent")
        self.bridge.process.side_effect=PiProfileError("模型暂不可用")
        self.assertTrue(review.process_one())
        self.assertFalse(review.process_one())
        items=review.annotate("research",cli.inbox("research",{}))["items"]
        self.assertEqual([r.get("reviewState") for r in items],[None,"failed",None])
        seq=items[1]["seq"]
        review.action("research",{"action":"review-retry","provider":"feishu","seq":seq})
        self.bridge.process.side_effect=None
        _,_,restarted=self.start()
        _,review=self.official(restarted)
        self.assertTrue(review.process_one())
        item=review.annotate("research",cli.inbox("research",{"seq":seq}))
        self.assertEqual(item["draft"]["quote"],"原句")
        self.assertEqual(item["body"],"研究原句")
        self.deliver(cli,"new","更正版原句")
        self.assertNotIn("draft",review.annotate("research",cli.inbox("research",{"seq":seq})))
        with self.assertRaises(PermissionError):
            review.action("second",{"action":"review-disable","provider":"feishu"})
        review.action("research",{"action":"review-disable","provider":"feishu"})
        self.assertFalse(review.process_one())
        self.assertNotIn("reviewState",review.annotate("research",cli.inbox("research",{"seq":seq})))

    def test_personal_copy_disable_during_processing_and_key_disconnect(self):
        cli,review=self.official()
        self.agent.inline={"model":"qa","key":"test-only","binding":"byok:test:qa"}
        review.action("research",{"action":"review-enable","provider":"tencent","model":"byok:test:qa"})
        self.deliver(cli,"meeting","记录原句","tencent")
        def revoke(*args,**kwargs):
            self.assertEqual(kwargs["inline"],("qa","test-only"))
            self.agent.disconnect_key("byok:test:qa")
            return {"summary":"摘要","next":"复核","quote":"原句"}
        self.bridge.process.side_effect=revoke
        self.assertTrue(review.process_one())
        self.assertIsNone(review.action("research",{"action":"review-state","provider":"tencent"})["model"])
        self.assertNotIn("reviewState",review.annotate("research",cli.inbox("research",{}))["items"][0])

    def test_closed_browser_no_history_or_implicit_sharing(self):
        old=self.event("old")
        self.source([old])
        self.assertFalse(self.agent.process_one())
        self.assertFalse(self.agent.page()["sources"]["feishu"]["enabled"])
        self.assertEqual(self.agent.action({"action":"probe"}),{"model":"test-provider/test-model"})
        with self.assertRaises(PiProfileError):
            self.agent.action({"action":"enable","provider":"feishu","model":"different"})
        self.enable()
        self.now+=2
        recent=self.event("new")
        self.source([old,recent,self.event("late-history",at=self.now-600)])
        self.assertTrue(self.agent.process_one())
        self.assertFalse(self.agent.process_one())
        self.bridge.process.assert_called_once_with(recent["body"],recent["name"],recent["locator"],"test-provider/test-model")
        item=self.agent.page()["items"][0]
        self.assertEqual((item["state"],item["quote"],item["locator"]),("ready","原句","原厂定位 new"))
        self.assertFalse(self.room.findings())
        self.assertNotIn(b"PRIVATE_FULL_SOURCE",self.path.read_bytes())
        _,restart,agent=self.start()
        self.assertEqual(agent.page()["items"],[])
        self.source([old,recent],feed=restart)
        self.assertEqual(agent.page()["items"][0]["seq"],item["seq"])
        self.assertFalse(agent.process_one())
        self.now+=86401
        self.assertEqual(agent.page()["items"],[])
        _,_,other=self.start("another")
        self.assertFalse(other.page()["sources"]["feishu"]["enabled"])
        _,_,fresh=self.start(binding="new-slot")
        self.assertFalse(fresh.page()["sources"]["feishu"]["enabled"])

    def test_inline_key_is_scoped_and_never_reused_by_an_old_grant(self):
        self.source([])
        def connect(agent):
            return agent.action({"action":"connect-key","model":"gpt-4.1-mini","key":"private-receipt-key"})["model"]
        binding=connect(self.agent)
        self.agent.action({"action":"enable","provider":"feishu","model":binding})
        self.now+=1
        e=self.event("new")
        self.source([e])
        self.assertTrue(self.agent.process_one())
        self.bridge.process.assert_called_once_with(e["body"],e["name"],e["locator"],binding,inline=("gpt-4.1-mini","private-receipt-key"))
        self.assertNotIn("private-receipt-key",json.dumps(self.agent.page()))
        self.assertNotIn(b"private-receipt-key",self.path.read_bytes())
        _,_,other=self.start("separate")
        self.assertIsNone(other.page()["inlineBinding"])
        _,feed,again=self.start()
        self.now+=1
        self.source([e,self.event("after")],feed=feed)
        changed=connect(again)
        self.assertNotEqual(changed,binding)
        self.assertFalse(again.process_one())
        with self.assertRaises(PiProfileError):
            again.action({"action":"disconnect-key","binding":binding})
        with self.assertRaises(PiProfileError):
            again.action({"action":"rebind","provider":"feishu","model":changed,"previous":"wrong"})
        again.action({"action":"rebind","provider":"feishu","model":changed,"previous":binding})
        self.assertEqual(again.page()["items"],[])
        again.action({"action":"disconnect-key","binding":changed})
        self.assertFalse(again.page()["sources"]["feishu"]["enabled"])
        self.assertIsNone(again.page()["inlineBinding"])

    def test_real_bridge_rejects_unsupported_quote_and_owner_can_retry(self):
        self.source([])
        self.enable()
        self.now+=1
        self.source([self.event("one")])
        self.agent.bridge=PiProfileBridge({})
        with patch.object(self.agent.bridge,"_run",return_value={"draft":{"summary":"摘要","quote":"捏造的引文","next":"复核"}}):
            self.assertTrue(self.agent.process_one())
        page=self.agent.page()
        item=page["items"][0]
        self.assertEqual((item["state"],item["quote"]),("failed",""))
        self.assertTrue(page["sources"]["feishu"]["lastError"])
        self.agent.action({"provider":"feishu","action":"retry","seq":item["seq"]})
        with patch.object(self.agent.bridge,"_run",return_value={"draft":{"summary":"摘要","quote":"原句","next":"复核"}}):
            self.assertTrue(self.agent.process_one())
        self.assertEqual(self.agent.page()["items"][0]["state"],"ready")
        self.assertIsNone(self.agent.page()["sources"]["feishu"]["lastError"])

    def test_withdrawn_replaced_and_source_disabled_during_model_call(self):
        self.source([])
        self.enable()
        self.now+=2
        one=self.event("one")
        self.source([one])
        self.agent.process_one()
        self.source([self.event("one","2")])
        self.assertEqual([r["version"] for r in self.agent.page()["items"]],["2"])
        self.bridge.process.side_effect=lambda *args:(self.source([self.event("one","3",deleted=True)]) or self.bridge.process.return_value)
        self.agent.process_one()
        self.assertFalse(self.agent.page()["items"])
        with self.room.db() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM receipt_agent_job").fetchone()[0],0)
        self.source([self.event("two")])
        self.bridge.process.side_effect=lambda *args:(self.agent.action({"provider":"feishu","action":"disable"}) and self.bridge.process.return_value)
        self.agent.process_one()
        self.assertFalse(self.agent.page()["items"])
        self.assertFalse(self.agent.page()["sources"]["feishu"]["enabled"])

    def test_source_revocation_one_scope_and_paging(self):
        self.source([])
        self.source([],"tencent")
        self.enable()
        self.enable("tencent")
        self.now+=1
        self.source([self.event(i) for i in range(42)])
        self.source([self.event("meeting")],"tencent")
        page=self.agent.page()
        self.assertEqual(len(page["items"]),40)
        self.assertEqual(len(self.agent.page(page["next"])["items"]),3)
        self.assertEqual(len(self.agent.page(selected="tencent")["items"]),1)
        filtered=self.agent.page(selected="feishu")
        self.assertEqual(len(filtered["items"]),40)
        self.assertEqual(len(self.agent.page(filtered["next"],"feishu")["items"]),2)
        self.source([],failure=SourceError("权限撤回",403))
        page=self.agent.page()
        self.assertEqual([x["provider"] for x in page["items"]],["tencent"])
        self.assertFalse(page["sources"]["feishu"]["enabled"])
        self.assertTrue(page["sources"]["tencent"]["enabled"])
        self.feed.conf.pop("OM_TENCENT_ACCESS_TOKEN")
        self.source([],"tencent")
        self.assertFalse(self.agent.page()["sources"]["tencent"]["enabled"])

    def test_unfinished_worker_recovers_after_lease(self):
        self.source([])
        self.enable()
        self.now+=2
        self.source([self.event("one")])
        first=self.agent.claim()
        self.assertIsNotNone(first)
        _,feed,agent=self.start()
        self.source([self.event("one")],feed=feed)
        self.assertFalse(agent.process_one())
        self.now+=ReceiptAgent.lease+1
        self.assertTrue(agent.process_one())
        self.assertEqual(agent.page()["items"][0]["state"],"ready")

    def test_running_http_service_continues_after_owner_leaves(self):
        # Use the real poller, worker, SQLite, HTTP and Pi output validator. Only the external services are fixtures.
        cwd=Path(__file__).resolve().parent
        trigger=self.path.with_suffix(".incoming")
        fixture="""
import os,time
from pathlib import Path
import server
from shared import source_readers
class Bridge(server.PiProfileBridge):
    def _run(self, mode, payload=None):
        if mode=='probe':
            return {'model':'test/pilot'}
        assert payload['expected']=='test/pilot'
        return {'draft':{'summary':'需复核实验','quote':'原始读数','next':'核对一次'}}
server.PiProfileBridge=Bridge
def source(*args,**kwargs):
    trigger=Path(os.environ['TEST_SOURCE_FILE'])
    if not trigger.exists():
        return [],'通畅'
    return [source_readers.receipt('feishu','message',int(trigger.read_text()),'原始读数 2.6，待复核。',name='一次读数',locator='群消息 1')],'通畅'
source_readers.feishu=source
def loop(self,name):
    while True:
        self.refresh(name)
        time.sleep(.15)
server.Feed.loop=loop
server.main()
"""
        env={k:v for k,v in os.environ.items() if not k.startswith(("OM_","WA_"))}
        env.update(OM_ORG_ID="pilot",OM_ROOM_DB=str(self.path.with_suffix(".http.db")),TEST_SOURCE_FILE=str(trigger),
                   OM_FEISHU_CHAT_ID="oc_fixture",OM_FEISHU_APP_SECRET="fixture",OM_FEISHU_APP_ID="app",PYTHONUTF8="1")
        service=subprocess.Popen([sys.executable,"-B","-u","-c",fixture,"--port","0"],cwd=cwd,env=env,text=True,
            encoding="utf8",stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        self.addCleanup(service.stdout.close)
        def stop():
            service.terminate()
            service.wait(timeout=10)
        self.addCleanup(stop)
        url=service.stdout.readline().strip().split()[-1]
        origin,ticket=url.split("/unlock#")
        browser=build_opener(HTTPCookieProcessor(CookieJar()))
        def request(path,data=None,headers=None):
            q=Request(origin+path,data=json.dumps(data).encode() if data is not None else None,
                      headers={"Origin":origin,"Content-Type":"application/json",**(headers or {})})
            with browser.open(q,timeout=6) as response:
                return response.read().decode()
        with self.assertRaises(HTTPError) as no_owner:
            request("/api/receipt-agent",{"action":"probe"})
        self.assertEqual(no_owner.exception.code,403)
        # urllib may send the JSON after the server has rejected the headers.
        # Wait for the response to start, then finish the upload before reading it.
        body = b'{"action":"probe"}'
        client = HTTPConnection(urlsplit(origin).netloc, timeout=6)
        try:
            client.putrequest("POST", "/api/receipt-agent")
            client.putheader("Origin", origin)
            client.putheader("Content-Type", "application/json")
            client.putheader("Content-Length", str(len(body)))
            client.endheaders()
            self.assertTrue(select.select([client.sock], [], [], 3)[0])
            client.send(body)
            with client.getresponse() as response:
                self.assertEqual(response.status, 403)
                self.assertEqual(len(response.read()), int(response.getheader("Content-Length")))
        finally:
            client.close()
        request("/api/owner",{"ticket":ticket})
        meta=json.loads(re.search(r"window\.OPENMINUTES_INSTANCE=(\{[^<]+?\});?</script>",request("/"))[1])
        headers={"X-WaveAcross-Source-Scope":meta["scope"]}
        endpoint="/api/receipt-agent"
        with self.assertRaises(HTTPError) as invalid:
            request(endpoint+"?provider=unknown",headers=headers)
        self.assertEqual(invalid.exception.code,400)
        with self.assertRaises(HTTPError) as stale:
            request(endpoint,headers={"X-WaveAcross-Source-Scope":"different"})
        self.assertEqual(stale.exception.code,409)
        model=json.loads(request(endpoint,{"action":"probe"},headers))["model"]
        deadline=time.monotonic()+5
        while not json.loads(request(endpoint,headers=headers))["sources"]["feishu"]["available"]:
            self.assertLess(time.monotonic(),deadline)
            time.sleep(.1)
        request(endpoint,{"action":"enable","provider":"feishu","model":model},headers)
        trigger.write_text(str(int(time.time()*1000)),encoding="ascii")
        # No HTTP request drives ingestion or completion.
        deadline=time.monotonic()+10
        while True:
            with sqlite3.connect(self.path.with_suffix(".http.db")) as check:
                finished=check.execute("SELECT 1 FROM receipt_agent_job WHERE state='ready'").fetchone()
            check.close()
            if finished:
                break
            self.assertLess(time.monotonic(),deadline)
            time.sleep(.1)
        result=json.loads(request(endpoint,headers=headers))
        self.assertEqual([(r["title"],r["quote"],r["state"]) for r in result["items"]],[("一次读数","原始读数","ready")])
        with self.assertRaises(HTTPError) as other_org:
            request(endpoint,headers={**headers,"X-WaveAcross-Org":"other"})
        self.assertEqual(other_org.exception.code,403)
