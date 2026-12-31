"""Contract tests using vendor-shaped responses and a temporary organization."""
import json
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from install_official_tools import check_version
from official_sources import VendorCLI, SCOPES, TOOLS, auth_url
from room import Room


class AuthorizationProcessTests(unittest.TestCase):
    def test_tencent_daily_limit_is_recognized_on_either_stream(self):
        from waveacross_runtime.vendor_cli import ProviderCLI, TencentDailyLimit

        cli = ProviderCLI()
        with tempfile.TemporaryDirectory() as directory, patch.object(
            cli, "executable", return_value=Path(sys.executable), create=True
        ):
            for stream, status in [("stdout", 0), ("stdout", 1), ("stderr", 1)]:
                script = f"""import sys; print('{{"code":500246}}',file=sys.{stream});sys.exit({status})"""
                with self.subTest(stream=stream, status=status), self.assertRaises(TencentDailyLimit):
                    cli.run("tencent", Path(directory), ["-c", script])

    def test_cancel_stops_a_silent_consent_process(self):
        with tempfile.TemporaryDirectory() as directory:
            home = Path(directory)
            from waveacross_runtime.vendor_cli import ProviderCLI
            cli = ProviderCLI()
            cancelled = threading.Event()
            lines = []

            def observe(line):
                lines.append(line)
                cancelled.set()

            with patch.object(cli, "executable", return_value=Path(sys.executable), create=True):
                with self.assertRaises(ValueError):
                    cli.run("tencent", home, ["-c", "import time; print('waiting', flush=True); time.sleep(6)"],
                            observe, cancelled=cancelled.is_set)
                self.assertEqual(lines, ["waiting"])
                self.assertEqual(cli.run("tencent", home, ["-c", """print('{"ok": true}')"""]), {"ok": True})


class InstallerTests(unittest.TestCase):
    def test_version_output_must_match_executable_and_exact_release(self):
        for provider, (name, version) in TOOLS.items():
            tag = "v" + version if provider == "tencent" else version
            check_version(provider, f"{name} version {tag}\n")
            with self.assertRaises(RuntimeError):
                check_version(provider, f"{name} version {tag}0")
            with self.assertRaises(RuntimeError):
                check_version(provider, f"another-tool version {tag}")


class FixtureCLI(VendorCLI):
    body = "低温复测需再采样"
    def run(self, provider, path, args, observe=None):
        if observe:
            if provider=="feishu" and args[0]=="auth" and args[1]=="login":
                assert args==["auth","login","--scope",SCOPES,"--json"]
            observe("authorize url: https://meeting.tencent.com/authorize")
            return {}
        if args[:2]==["record","search"]:
            return {"records":[{"record_file_id":"file-123","subject":"研究例会","record_start_time":"1735000000"}]}
        if args[:2]==["record","content"]:
            return {"meeting_minute":{"minute":self.body}}
        assert args[:2]==["api","GET"] and args[3:5]==["--as","user"]
        if args[2].endswith("/chats"):
            return {"items":[{"chat_id":"oc_research","name":"研究群","chat_mode":"group"}]}
        params=json.loads(args[-1])
        row={"message_id":"om_1","chat_id":"oc_research","create_time":"1735000000000","msg_type":"text",
             "body":{"content":json.dumps({"text":self.body})}}
        if "start_time" in params:
            assert params["container_id"]=="oc_research"
            if not params.get("page_token"):
                return {"items":[row],"has_more":True,"page_token":"p2"}
            row={**row,"message_id":"om_2"}
        return {"items":[row]}


class OfficialSources(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.room=Room(Path(temp.name)/"test.db","alpha")
        self.cli=FixtureCLI(self.room,Path(temp.name)/"tools")
        self.actor=self.room.issue("person","测试成员")[0]

    def test_chat_scope_for_preview_and_import(self):
        row = {"msg_type": "text", "body": {"content": json.dumps({"text": "verified"})}}
        read = self.cli.message_text
        self.assertEqual(read(row, "chat", preview=True), "verified")
        self.assertEqual(read(row, "chat"), "")
        for invalid in ({"chat_id": "other"}, {"deleted": True}, {"msg_type": "file"}, {"body": {}}):
            event = {**row, "chat_id": "chat", **invalid}
            self.assertEqual(read(event, "chat"), "")
            self.assertEqual(read(event, "chat", preview=True), "")

    def test_paging_requires_an_advancing_token(self):
        self.assertEqual(self.cli.next_cursor({"has_more": False}, "prev"), "")
        self.assertEqual(self.cli.next_cursor({"next_page_token": "new"}, "prev"), "new")
        for token in ("", "prev", "a" * 2049, 42):
            with self.assertRaises(ValueError):
                self.cli.next_cursor({"has_more": True, "page_token": token}, "prev")

    def connect(self,provider):
        key=("alpha",self.actor,provider)
        exe=self.cli.executable(provider)
        exe.parent.mkdir(parents=True,exist_ok=True)
        exe.touch()
        self.cli.action(key,{"action":"connect"},lambda: True)
        for _ in range(100):
            if not self.cli.status(key).get("busy"):break
            time.sleep(.01)
        self.assertTrue(self.cli.status(key)["linked"])
        return key

    def act(self,key,action,**fields):
        return self.cli.action(key,{"action":action,**fields},lambda:True)

    def test_tencent_preview_and_share(self):
        key=self.connect("tencent")
        row=self.act(key,"list")["items"][0]
        first=self.act(key,"preview",id=row["id"])
        self.assertEqual(self.cli.inbox("alpha",{})["items"],[])
        for _ in range(2):self.act(key,"share",ticket=first["ticket"])
        inbox=self.cli.inbox("alpha",{})["items"]
        self.assertEqual(len(inbox),1)
        self.assertTrue(inbox[0]["at"].startswith("2024"))
        self.assertEqual(self.cli.inbox("beta",{})["items"],[])
        self.cli.body="已更正"
        with self.assertRaises(ValueError):self.act(key,"share",ticket=first["ticket"])
        second=self.act(key,"preview",id=row["id"])
        self.room.revoke(self.actor)
        with self.assertRaises(PermissionError):self.act(key,"share",ticket=second["ticket"])

    def test_feishu_scope_automatic_paging_and_resume(self):
        key=self.connect("feishu")
        with self.assertRaises(ValueError):self.act(key,"list",parent="oc_other")
        group=self.act(key,"list")["items"][0]
        self.act(key,"list",parent=group["id"])
        with self.assertRaises(ValueError):self.act(key,"watch",parent="oc_other")
        self.act(key,"watch",parent=group["id"])
        self.assertEqual(self.cli.status(key)["watches"][0]["label"],"研究群")
        with self.room.db() as db:db.execute("UPDATE official_watch SET since=since-120")
        self.cli.collect(*key[:2],group["id"])
        with self.room.db() as db:self.assertEqual(db.execute("SELECT cursor FROM official_watch").fetchone()[0],"p2")
        self.cli=FixtureCLI(self.room,self.cli.tools)
        self.cli.collect(*key[:2],group["id"])
        self.assertEqual(len(self.cli.inbox("alpha",{})["items"]),2)
        self.act(key,"unwatch",parent=group["id"])
        self.assertEqual(self.cli.status(key)["watches"],[])
        self.act(key,"disconnect")
        self.assertFalse(self.cli.status(key)["linked"])

    def test_isolation_and_domains(self):
        key=self.connect("tencent")
        other=("alpha",self.room.issue("person","第二位")[0],"tencent")
        self.assertNotEqual(self.cli.connection(key)[0],self.cli.connection(other)[0])
        with self.assertRaises(ValueError):self.act(other,"list")
        self.assertEqual(auth_url("https://open.feishu.cn.example.org/login","feishu"),"")
        self.assertTrue(auth_url("https://accounts.feishu.cn/login","feishu"))
        with patch.dict("os.environ",{"LARKSUITE_CLI_APP_SECRET":"test"}):
            self.assertNotIn("LARKSUITE_CLI_APP_SECRET",self.cli.environment(self.cli.connection(key)[0]))

if __name__=="__main__":unittest.main()
