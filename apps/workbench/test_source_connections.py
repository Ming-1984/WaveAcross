import os
import tempfile
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from unittest.mock import Mock, patch

from room import Room
from source_feed import Feed
from source_journal import SourceJournal
from source_connections import ConnectionProblem, SourceConnections

try:
    from cryptography.fernet import Fernet
except ImportError:
    Fernet=None


@unittest.skipUnless(Fernet, "optional source vault uses cryptography")
class SourceAuthorization(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path=Path(folder.name)/"org.db"
        self.now=1780000000
        self.room=Room(self.path,"lab")
        self.conf=dict(OM_SOURCE_VAULT_KEY=Fernet.generate_key().decode(),OM_TENCENT_SDK_ID="sdk",
                       OM_TENCENT_SDK_SECRET="SECRET_fixture",OM_TENCENT_CORP_ID="corp",
                       OM_TENCENT_REDIRECT_URI="https://authorized.example/oauth/tencent/callback",
                       OM_TENCENT_DISCOVERY="user-recordings",OM_FEISHU_APP_ID="app",OM_FEISHU_APP_SECRET="FEISHU_secret")
        self.subject="test-account"
        self.mode="group"
        self.upstream=Mock(side_effect=self.api)
        self.manager=self.connect()

    def connect(self, **overrides):
        return SourceConnections({**self.conf,**overrides},self.room,self.upstream,lambda:self.now)

    def api(self, host,path,**kwargs):
        if host=="meeting.tencent.com":
            refresh=path.endswith("/refresh_token")
            return {"data":{"open_id":self.subject,"access_token":"ACCESS_new" if refresh else "ACCESS_fixture",
                            "refresh_token":"REFRESH_new" if refresh else "REFRESH_fixture",
                            "expires":self.now+600,"scopes":["VIEW_VIDEO"]}}
        if path.endswith("/internal"):
            return {"tenant_access_token":"APP_fixture"}
        if "/chats/" in path:
            return {"data":{"chat_mode":self.mode}}
        if path.endswith("/messages"):
            return {"data":{"has_more":False,"items":[]}}
        raise AssertionError(path)

    def consent(self, manager=None):
        manager=manager or self.manager
        params=parse_qs(urlsplit(manager.start()).query)
        self.assertEqual(set(params),{"corp_id","sdk_id","redirect_uri","state"})
        manager.callback(params["state"][0],"CODE_fixture")
        return params["state"][0]

    def test_deployment_checklist_detects_only_missing_settings_and_accepts_fixed_sources(self):
        empty=SourceConnections({},self.room,self.upstream).state()
        self.assertEqual(len(empty["tencent"]["missing"]),6)
        self.assertEqual(len(empty["feishu"]["missing"]),3)
        partial=self.connect(OM_FEISHU_APP_SECRET="",OM_TENCENT_REDIRECT_URI="http://private.example/invalid")
        state=partial.state()
        self.assertEqual(len(state["tencent"]["missing"]),1)
        self.assertIn("OM_TENCENT_REDIRECT_URI",state["tencent"]["missing"][0])
        self.assertIn("OM_FEISHU_APP_SECRET",state["feishu"]["missing"][0])
        self.assertNotIn("private.example",str(state))
        self.assertNotIn("SECRET_fixture",str(state))
        fixed=SourceConnections({"OM_TENCENT_ACCESS_TOKEN":"test-private","OM_TENCENT_OPEN_ID":"me",
            "OM_TENCENT_MEETING_ID":"one","OM_FEISHU_APP_ID":"app","OM_FEISHU_APP_SECRET":"secret",
            "OM_FEISHU_CHAT_ID":"oc_one"},self.room,self.upstream).state()
        self.assertEqual([fixed[key]["missing"] for key in ("feishu","tencent")],[[],[]])
        self.assertTrue(fixed["feishu"]["canVerify"])
        self.assertFalse(fixed["tencent"]["enabled"])

    def test_tencent_confirmation_rotation_and_isolation(self):
        nonce=self.consent()
        self.assertFalse(self.manager.state()["tencent"]["connected"])
        self.assertEqual(self.manager.runtime("tencent"),{})
        with self.assertRaises(ConnectionProblem):
            self.manager.callback(nonce,"CODE_fixture")
        self.manager.confirm()
        restarted=self.connect()
        self.assertEqual(restarted.runtime("tencent")["OM_TENCENT_OPEN_ID"],self.subject)
        self.now+=500
        self.assertEqual(restarted.runtime("tencent",renew=True)["OM_TENCENT_ACCESS_TOKEN"],"ACCESS_new")
        self.upstream.assert_called_with("meeting.tencent.com","/wemeet-webapi/v2/oauth2/oauth/refresh_token",
            body={"sdk_id":"sdk","open_id":"test-account","refresh_token":"REFRESH_fixture"})
        self.assertEqual(self.connect().runtime("tencent")["OM_TENCENT_ACCESS_TOKEN"],"ACCESS_new")
        self.assertNotIn(b"REFRESH_fixture",self.path.read_bytes())
        self.assertNotIn(b"ACCESS_new",self.path.read_bytes())
        other=SourceConnections(self.conf,Room(self.path,"another"),self.upstream,lambda:self.now)
        self.assertFalse(other.state()["tencent"]["connected"])
        restarted.disconnect("tencent")
        self.assertEqual(self.connect().runtime("tencent"),{})
        self.subject="other-account"
        self.consent()
        with self.assertRaises(ConnectionProblem):
            self.manager.confirm()
        fresh=self.connect(OM_SOURCE_BINDING_ID="next")
        self.consent(fresh);fresh.confirm()
        self.assertEqual(fresh.runtime("tencent")["OM_TENCENT_OPEN_ID"],"other-account")

    def check_saved_application(self,conf):
        def open_manager(room=None):
            return SourceConnections(conf,room or self.room,self.upstream,lambda:self.now)
        manager=open_manager()
        stale=open_manager()
        fields={"id":"app-fixture","secret":"saved-application-secret"}
        manager.register("feishu",fields)
        with self.assertRaises(ConnectionProblem):
            stale.register("feishu",fields)
        manager.feishu_verify("oc_research")
        restarted=open_manager()
        self.assertTrue(restarted.state()["feishu"]["connected"])
        self.assertEqual(restarted.runtime("feishu")["OM_FEISHU_CHAT_ID"],"oc_research")
        self.assertNotIn(fields["secret"],str(restarted.state()))
        self.assertNotIn(fields["secret"].encode(),self.path.read_bytes())
        self.assertNotIn("OM_FEISHU_APP_SECRET",conf)
        self.assertFalse(open_manager(Room(self.path,"another")).state()["feishu"]["connected"])
        with self.assertRaises(ConnectionProblem):
            restarted.register("feishu",dict(fields,id="different-app"))

    def test_saved_application_and_grant_survive_restart(self):
        self.check_saved_application({"OM_SOURCE_VAULT_KEY":self.conf["OM_SOURCE_VAULT_KEY"]})
        wrong=SourceConnections({"OM_SOURCE_VAULT_KEY":Fernet.generate_key().decode()},self.room,self.upstream)
        self.assertFalse(wrong.can_register("feishu"))

    @unittest.skipUnless(os.name=="nt","Windows account credential protection")
    def test_saved_application_with_windows_account(self):
        self.check_saved_application({})

    def test_invalid_callback_expiry_insufficient_scope_and_legacy_precedence(self):
        def current():
            return parse_qs(urlsplit(self.manager.start()).query)["state"][0]
        key=current()
        with self.assertRaises(ConnectionProblem):
            self.manager.callback("wrong", "CODE_fixture")
        self.now+=301
        with self.assertRaises(ConnectionProblem):
            self.manager.callback(key, "CODE_fixture")
        self.upstream.side_effect=None
        self.upstream.return_value={"data":{"scopes":["VIEW_USER_INFO"],"expires":self.now+600,
            "access_token":"A","open_id":"U","refresh_token":"R"}}
        with self.assertRaises(ConnectionProblem):
            self.manager.callback(current(),"CODE_fixture")
        self.assertFalse(self.connect(OM_TENCENT_ACCESS_TOKEN="legacy").managed("tencent"))
        self.assertFalse(self.connect(OM_TENCENT_REDIRECT_URI="http://127.0.0.1:8842/oauth/tencent/callback").managed("tencent"))
        self.assertFalse(self.manager.state()["tencent"]["connected"])

    def test_feishu_group_and_reader_permissions_before_binding(self):
        with self.assertRaises(ConnectionProblem):
            self.manager.feishu_verify("other")
        self.mode="p2p"
        with self.assertRaises(ConnectionProblem):
            self.manager.feishu_verify("oc_trial")
        self.assertFalse(self.manager.state()["feishu"]["connected"])
        self.mode="group"
        self.manager.feishu_verify("oc_trial")
        self.assertEqual(self.connect().runtime("feishu"),{"OM_FEISHU_CHAT_ID":"oc_trial"})
        self.assertEqual(self.upstream.call_args.kwargs["params"]["page_size"],1)
        with self.assertRaises(ConnectionProblem):
            self.manager.feishu_verify("oc_other")
        with patch.object(self.manager,"upstream",side_effect=OSError("PRIVATE_PROVIDER_TEXT")):
            with self.assertRaises(ConnectionProblem) as failure:
                self.manager.feishu_verify("oc_trial")
            self.assertNotIn("PRIVATE_PROVIDER_TEXT",str(failure.exception))
        legacy=self.connect(OM_FEISHU_CHAT_ID="oc_pinned")
        self.assertTrue(legacy.state()["feishu"]["canVerify"])
        self.assertFalse(legacy.managed("feishu"))
        with self.assertRaises(ConnectionProblem):
            legacy.feishu_verify("oc_other")

    def test_feishu_group_directory_continuation_without_binding_or_reading_messages(self):
        first={"data":{"has_more":True,"page_token":"cursor+1","items":[{"chat_id":"oc_a","name":"研究群","owner_id":"private-person","tenant_key":"private-tenant"}]}}
        last={"data":{"has_more":False,"items":[]}}
        def page(host,path,**req):
            if path.endswith("/internal"):
                return {"tenant_access_token":"token"}
            self.assertEqual(path,"/open-apis/im/v1/chats")
            self.assertEqual(req["headers"]["Authorization"],"Bearer token")
            return last if req["params"].get("page_token")=="cursor+1" else first
        with patch.object(self.manager,"upstream",side_effect=page):
            self.assertEqual(self.manager.feishu_chats(),{"groups":[{"id":"oc_a","name":"研究群"}],"next":"cursor+1"})
            self.assertEqual(self.manager.feishu_chats("cursor+1"),{"groups":[],"next":None})
            self.assertFalse(self.manager.state()["feishu"]["connected"])
        with patch.object(self.manager,"upstream",side_effect=OSError("provider detail")):
            with self.assertRaisesRegex(ConnectionProblem,"输入群 ID"):
                self.manager.feishu_chats()
        with self.assertRaises(ConnectionProblem):
            self.connect(OM_FEISHU_CHAT_ID="oc_fixed").feishu_chats()

    def test_disconnecting_removes_rows_and_old_journal_scope(self):
        conf=dict(self.conf)
        self.manager.feishu_verify("oc_trial")
        feed=Feed(conf,journal=SourceJournal(self.room,conf),connections=self.manager)
        feed.apply_grant("feishu")
        old_scope=feed.journal.scopes["feishu"]
        feed.events["feishu"]=[{"body":"PRIVATE_THREAD"}]
        self.manager.disconnect("feishu");feed.apply_grant("feishu")
        self.assertNotIn("PRIVATE_THREAD",str(feed.snapshot()))
        self.assertFalse(feed.configured("feishu"))
        self.assertNotIn("feishu",feed.journal.scopes)
        with self.room.db() as db:
            self.assertEqual(db.execute("SELECT last_scan_state FROM source_scope WHERE scope=?",(old_scope,)).fetchone()[0],"unconfigured")
