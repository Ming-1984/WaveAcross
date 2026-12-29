"""Exercise WaveAcross HTTP -> personal Pi SDK session -> isolated streaming model fixture."""
from contextlib import ExitStack
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from queue import Queue
import re
import secrets
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread

LIVE = Path(__file__).resolve().parents[1]
ROOT = LIVE.parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(LIVE))
from tests.browser.legacy.membership import Memberships
from room import Room
from pi_profile import PiProfileBridge, PiProfileError


def start(stack, command, cwd, env):
    process = subprocess.Popen(command, cwd=cwd, env=env, stdout=subprocess.PIPE,
                               stderr=subprocess.STDOUT, encoding="utf-8", errors="replace")
    def stop():
        process.terminate()
        try:
            process.wait(5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(5)
        process.stdout.close()
    stack.callback(stop)
    lines = Queue()
    Thread(target=lambda: [lines.put(line) for line in process.stdout], daemon=True).start()
    while True:
        line = lines.get(timeout=20)
        match = re.search(r"127\.0\.0\.1:(\d+)", line)
        if match:
            return int(match[1])
        if process.poll() is not None:
            raise RuntimeError("Local test process did not start")


def request(port, route, token, body=None, org="alpha"):
    client = HTTPConnection("127.0.0.1",port,timeout=20)
    try:
        client.request("POST" if body is not None else "GET",route,json.dumps(body).encode() if body else None,
                       {"Content-Type":"application/json","Authorization":"Bearer "+token,"X-WaveAcross-Org":org})
        response=client.getresponse()
        payload=response.read()
        return response.status, json.loads(payload) if response.status==200 else None
    finally:
        client.close()


def run(prefix=None, forward=None):
    calls=[]
    class Model(BaseHTTPRequestHandler):
        def do_POST(self):
            assert self.path == "/v1/chat/completions"
            body=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            calls.append(body)
            has_probe=any("测试记录的颜色" in str(message.get("content","")) for message in body["messages"])
            text=json.dumps({"answer":"蓝色。" if has_probe else "B-03 记录了停滞。","citations":[1]},ensure_ascii=False)
            if "receipt-fixture" in str(body["messages"]):
                quote="未出现的引文" if "invalid-quote" in str(body["messages"]) else "低温复测出现停滞。"
                text=json.dumps({"summary":"本次复测出现停滞。","quote":quote,"next":"复核复测条件。"},ensure_ascii=False)
            self.send_response(200)
            self.send_header("Content-Type","text/event-stream")
            self.end_headers()
            for delta,finish in [({"role":"assistant","content":text},None),({},"stop")]:
                data={"id":"fixture","object":"chat.completion.chunk","created":1,"model":"local-test",
                      "choices":[{"index":0,"delta":delta,"finish_reason":finish}]}
                self.wfile.write(("data: "+json.dumps(data)+"\n\n").encode())
            self.wfile.write(b"data: [DONE]\n\n")
        def log_message(self, *args):
            pass

    with TemporaryDirectory() as tmp, ExitStack() as stack:
        fixture=ThreadingHTTPServer(("127.0.0.1",0),Model)
        Thread(target=fixture.serve_forever,daemon=True).start()
        stack.callback(fixture.server_close)
        stack.callback(fixture.shutdown)
        profile=Path(tmp)/"pi"
        profile.mkdir()
        (profile/"models.json").write_text(json.dumps({"providers":{"fixture":{
            "baseUrl":f"http://127.0.0.1:{fixture.server_port}/v1","api":"openai-completions",
            "apiKey":"test-provider-key","models":[{"id":"local-test"}]}}}))
        # Keep a tempting project instruction out of the model request.
        (Path(tmp)/"AGENTS.md").write_text("PRIVATE-PROJECT-CONTEXT")
        env={k:v for k,v in os.environ.items() if k.upper() in
             {"PATH","PATHEXT","SYSTEMROOT","WINDIR","COMSPEC","TEMP","TMP","TMPDIR","LANG","SYSTEMDRIVE"}}
        env.update(HOME=tmp,USERPROFILE=tmp,PI_CODING_AGENT_DIR=str(profile),PI_OFFLINE="1",
                   APPDATA=tmp,LOCALAPPDATA=tmp,XDG_CONFIG_HOME=tmp,PYTHONUTF8="1")
        if prefix:
            env["WA_PI_INSTALL"]=str(Path(prefix).resolve())
        bridge=PiProfileBridge(env)
        (profile/"settings.json").write_text(json.dumps({"defaultProvider":"fixture","defaultModel":"local-test"}))
        assert bridge.binding()=="fixture/local-test" and not calls
        draft=bridge.process("低温复测出现停滞。","receipt-fixture","R-17","fixture/local-test")
        assert draft["quote"]=="低温复测出现停滞。" and len(calls)==1
        sent=json.dumps(calls[0],ensure_ascii=False)
        assert "R-17" in sent and not calls[0].get("tools") and "PRIVATE-PROJECT-CONTEXT" not in sent
        for model,locator in [("fixture/changed","R-17"),("fixture/local-test","invalid-quote")]:
            try:
                bridge.process("低温复测出现停滞。","receipt-fixture",locator,model)
            except PiProfileError:
                pass
            else:
                raise AssertionError("Unexpected valid receipt")
        assert len(calls)==2
        calls.clear()
        print("PASS: Pi profile detection, matching model, exact source quotation, isolated SDK request.")
        inline_bridge=PiProfileBridge(env)
        original_invoke=inline_bridge._invoke
        preload=(LIVE/"pi-harness/check-inline.mjs").resolve().as_uri()
        def isolated_transport(mode,payload,safe):
            assert "NODE_OPTIONS" not in safe and "OPENAI_API_KEY" not in safe
            return original_invoke(mode,payload,{**safe,"NODE_OPTIONS":"--import="+preload})
        inline_bridge._invoke=isolated_transport
        inline_bridge.test_key("gpt-4.1-mini","test-waveacross-inline")
        drafted=inline_bridge.process("低温复测出现停滞。","复测","R-17","byok:fixture",inline=("gpt-4.1-mini","test-waveacross-inline"))
        assert drafted["quote"]=="低温复测出现停滞。" and not calls
        print("PASS: In-memory BYOK, real Pi OpenAI Responses adapter, isolated provider, no source in connection test.")
        bridge_key,other_bridge_key=secrets.token_urlsafe(32),secrets.token_urlsafe(32)
        bridge_port=start(stack,["node",str(LIVE/"pi-harness/server.mjs"),"fixture","local-test","0"],
                          tmp,{**env,"WA_PI_BRIDGE_TOKEN":bridge_key})
        other_port=start(stack,["node",str(LIVE/"pi-harness/server.mjs"),"fixture","local-test","0"],
                         tmp,{**env,"WA_PI_BRIDGE_TOKEN":other_bridge_key})
        route_port, disconnect = forward(stack, bridge_port) if forward else (bridge_port, None)
        db=Path(tmp)/"room.sqlite"
        alpha=Room(db,"alpha")
        account=Memberships(alpha,"Alpha").issue("Reader")
        other=Memberships(alpha,None).issue("Reader")
        beta=Room(db,"beta")
        beta_members=Memberships(beta,"Beta")
        card={"topic":"engine","version":1,"title":"电机复测","finding":"需要再次复测",
              "conditions":"同一设备","next":"重新启动","evidence":[{"name":"群消息","locator":"B-03","excerpt":"RUBY731 停滞。"}]}
        alpha.save_finding(card)
        beta.save_finding({**card,"finding":"OTHER-ORGANIZATION"})
        routes=[{"id":"first","label":"My Pi","actor":account["account_id"],"org":"alpha","port":route_port},
                {"id":"second","label":"Personal agent","actor":other["account_id"],"org":"alpha","port":other_port}]
        server=start(stack,[sys.executable,"-B",str(ROOT/"tests/browser/legacy/fixture.py"),"--port","0"],tmp,
                     {**env,"OM_ROOM_DB":str(db),"OM_ORG_ID":"alpha","OM_HARNESSES":json.dumps(routes)})
        key=account["token"]
        status,options=request(server,"/api/agent-options",key)
        assert status==200 and options["harness"] and options["providers"]==["openai","anthropic"]
        assert options["harnesses"]==[{"id":"first","label":"My Pi"}]
        assert request(server,"/api/agent-options",other["token"])[1]["harnesses"]==[{"id":"second","label":"Personal agent"}]
        conn={"provider":"harness","harness_id":"first","model":"pi","key":bridge_key,"allow_evidence":True}
        payload={"question":"RUBY731","connection":conn}
        assert request(server,"/api/ask",key,payload,org="beta")[0]==403
        beta_members.join(account["account_id"],beta_members.invite()["invite"])
        assert not request(server,"/api/agent-options",key,org="beta")[1]["harnesses"]
        assert request(server,"/api/ask",key,payload,org="beta")[0]==400
        assert request(server,"/api/ask",other["token"],payload)[0]==400
        assert request(server,"/api/ask",key,{"question":"RUBY731","connection":{**conn,"allow_evidence":False}})[0]==400
        status,no_match=request(server,"/api/ask",key,{**payload,"question":"无关的天文器材"})
        assert status==200 and no_match["mode"]=="search" and not calls
        status,answer=request(server,"/api/ask",key,payload)
        assert status==200 and answer.get("engine")=="harness" and answer["mode"]=="model", (status,answer)
        assert answer["refs"][0]["evidence"][0]["locator"]=="B-03" and answer["answer"]=="B-03 记录了停滞。"
        body=calls[0]
        sent=json.dumps(body,ensure_ascii=False)
        for value in [bridge_key,key,tmp.replace("\\","/"),"PRIVATE-PROJECT-CONTEXT","OTHER-ORGANIZATION"]:
            assert value not in sent
        assert not body.get("tools") and "RUBY731" in sent
        assert request(server,"/api/ask",other["token"],{"question":"RUBY731"})[1]["mode"]=="search"
        other_conn={**conn,"harness_id":"second","key":other_bridge_key}
        status,rejected=request(server,"/api/ask",other["token"],{**payload,"connection":{**other_conn,"key":"wrong"}})
        assert status==200 and rejected["provider_error"]=="auth" and rejected["mode"]=="search" and len(calls)==1
        assert request(server,"/api/ask",other["token"],{**payload,"connection":other_conn})[1]["mode"]=="model"
        assert len(calls)==2
        assert request(server,"/api/agent-test",other["token"],{"connection":conn})[0]==400
        assert request(server,"/api/agent-test",key,{"connection":{**conn,"allow_evidence":False}})[1]=={"ok":True,"engine":"harness"}
        assert request(server,"/api/agent-test",key,{"connection":{**conn,"key":"wrong"}})[1]=={"ok":False,"error":"auth"}
        assert len(calls)==3 and "RUBY731" not in json.dumps(calls[-1]) and "OTHER-ORGANIZATION" not in json.dumps(calls[-1])
        if disconnect:
            disconnect()
            status,offline=request(server,"/api/ask",key,payload)
            assert status==200 and offline["provider_error"]=="unavailable" and offline["mode"]=="search"
            assert offline["refs"][0]["evidence"][0]["locator"]=="B-03" and len(calls)==3
            assert request(server,"/api/agent-test",other["token"],{"connection":other_conn})[1]["ok"]
        assert bridge_key.encode() not in db.read_bytes()
        assert not list(profile.rglob("*.jsonl"))
        print("PASS: two private harnesses on two ports, same-name members, denied cross-user/organization routes, authenticated HTTP, Pi 1.12 SDK, local SSE model, cited answer, no tools or project context.")


if __name__=="__main__":
    run(sys.argv[1] if len(sys.argv)>1 else None)
