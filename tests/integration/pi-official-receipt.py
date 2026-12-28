"""Exercise the installed Pi SDK and WaveAcross receipt bridge against a loopback SSE model fixture."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import sys
import tempfile
import threading

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "apps" / "workbench"))
from pi_profile import PiProfileBridge, PiProfileError

sentence = "冷启动需要重新采样。"
draft = {"summary": "需复测", "quote": sentence, "next": "安排采样"}


class LocalModel(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        assert self.path == "/v1/chat/completions"
        request = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert request["model"] == "research" and request["stream"]
        assert not request.get("tools")
        assert sentence in json.dumps(request["messages"], ensure_ascii=False)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        for delta, reason in [({"role":"assistant","content":json.dumps(draft,ensure_ascii=False)}, None), ({}, "stop")]:
            chunk = {"id":"receipt","object":"chat.completion.chunk","created":1,"model":"research",
                     "choices":[{"index":0,"delta":delta,"finish_reason":reason}]}
            self.wfile.write(("data: "+json.dumps(chunk)+"\n\n").encode())
        self.wfile.write(b"data: [DONE]\n\n")


with tempfile.TemporaryDirectory() as tmp, ThreadingHTTPServer(("127.0.0.1",0), LocalModel) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        root = Path(tmp)
        env = {k:v for k,v in os.environ.items() if k.upper() in
               ("PATH","PATHEXT","SYSTEMROOT","WINDIR","TEMP","TMP","SYSTEMDRIVE","COMSPEC","WA_PI_INSTALL")}
        env.update(HOME=tmp,USERPROFILE=tmp,PI_CODING_AGENT_DIR=tmp,PI_OFFLINE="1",
                   APPDATA=str(root/"appdata"),LOCALAPPDATA=str(root/"localappdata"))
        (root/"settings.json").write_text(json.dumps({"defaultProvider":"wa-test","defaultModel":"research"}))
        (root/"models.json").write_text(json.dumps({"providers":{"wa-test":{
            "baseUrl":f"http://127.0.0.1:{server.server_port}/v1","api":"openai-completions",
            "apiKey":"local-test-only","models":[{"id":"research","name":"Research"}]}}}))
        bridge=PiProfileBridge(env)
        assert bridge.binding()=="wa-test/research"
        args=(sentence,"隔离纪要","fixture-1","wa-test/research")
        assert bridge.process(*args)==draft
        draft["quote"]="不存在的引文"
        try:bridge.process(*args)
        except PiProfileError as exc:assert str(exc)==bridge.messages["draft"]
        else:raise AssertionError("unverified quote accepted")
        print("PASS real Pi SDK, loopback model stream, exact quote check and missing-quote rejection")
    finally:
        server.shutdown()
