"""Run a receipt in a tool-free Pi SDK session under the operator's local account."""
import json
from http.client import HTTPConnection, HTTPException
import os
from pathlib import Path
import shutil
import subprocess
from threading import Lock
from tempfile import TemporaryDirectory


class PiProfileError(ValueError):
    pass


class PiProfileBridge:
    script = Path(__file__).with_name("pi-harness") / "receipt.mjs"
    messages = {
        "runtime": "Pi 运行组件未就绪，请按部署说明安装。",
        "default": "请先在 Pi 中登录模型服务，并设置新会话的默认模型。",
        "login": "Pi 默认模型当前不可用，请在 Pi 中检查登录和模型选择。",
        "changed": "Pi 的默认模型已更换，请重新确认资料发送范围。",
        "model": "Pi 未完成请求，请检查账户、网络或模型额度后重试。",
        "draft": "回答缺少可核对的原文，未生成草稿。",
        "input": "单份材料超过可处理的长度。",
    }

    def __init__(self, env=None):
        env = os.environ if env is None else env
        self.env = {k:v for k,v in env.items() if not k.upper().startswith(("OM_", "WA_")) or k=="WA_PI_INSTALL"}
        self.node = shutil.which("node", path=self.env.get("PATH"))
        self.web_process=None
        self.web_lock=Lock()

    def open_login(self, launch=False):
        """Open only the pinned loopback Pi Web application on the operator's computer."""
        with self.web_lock:
            client=HTTPConnection("127.0.0.1",30141,timeout=1)
            try:
                try:
                    client.connect()
                except TimeoutError as exc:
                    raise ConnectionRefusedError() from exc
                client.sock.settimeout(4)
                client.request("GET","/api/web-auth")
                response=client.getresponse()
                data=json.loads(response.read(2048)) if response.status==200 else {}
                if isinstance(data,dict) and all(isinstance(data.get(k),bool) for k in ("enabled","authenticated")):
                    return {"state":"ready"}
                raise PiProfileError("30141 端口正在运行其他服务，请检查本机 Pi Web。")
            except ConnectionRefusedError:
                pass
            except (OSError,HTTPException,json.JSONDecodeError) as exc:
                if self.web_process and self.web_process.poll() is None:
                    return {"state":"starting"}
                raise PiProfileError("无法确认本机 Pi Web，请检查 30141 端口。") from exc
            finally:
                client.close()
            if self.web_process and self.web_process.poll() is None:
                return {"state":"starting"}
            if not launch:
                return {"state":"stopped"}
            launcher=self.script.parents[3]/"scripts"/"打开Pi模型登录.cmd"
            if os.name!="nt" or not self.node or not launcher.is_file():
                raise PiProfileError("请安装 Node.js 22.19 或更高版本，在本机启动 Pi Web 后重新检测。")
            node_env=self.env.copy()
            path=node_env.get("PATH","")
            if len(path)>7800:
                # cmd.exe drops inherited environment variables over its 8191-character limit.
                needed=[Path(self.node).parent,Path(os.environ["SystemRoot"])/"System32"]
                for name in ("npm.cmd","git.exe"):
                    found=shutil.which(name,path=path)
                    if found:needed.append(Path(found).parent)
                node_env["PATH"]=os.pathsep.join(dict.fromkeys(map(str,needed)))
            try:
                self.web_process=subprocess.Popen([os.path.join(os.environ["SystemRoot"],"System32","cmd.exe"),
                    "/d","/c",launcher.name,"web"],cwd=launcher.parent,env=node_env,stdin=subprocess.DEVNULL,
                    stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW)
            except OSError as exc:
                raise PiProfileError("启动失败，请在本机运行「打开Pi模型登录.cmd」查看详情。") from exc
            return {"state":"starting"}

    def _run(self, mode, payload=None):
        if payload and "inline" in payload:
            # This SDK process has no other account credentials, plugins or custom provider URLs.
            safe={k:v for k,v in self.env.items() if k.upper() in ("PATH","PATHEXT","SYSTEMROOT","WINDIR","TEMP","TMP","TMPDIR","WA_PI_INSTALL")}
            with TemporaryDirectory(prefix="wa-receipt-pi-") as private:
                safe.update(PI_CODING_AGENT_DIR=private,PI_OFFLINE="1",HOME=private,USERPROFILE=private)
                return self._invoke(mode,payload,safe)
        return self._invoke(mode,payload,self.env)

    def _invoke(self, mode, payload, env):
        if not self.node:
            raise PiProfileError(self.messages["runtime"])
        try:
            proc = subprocess.run([self.node,str(self.script),mode],
                                  input=json.dumps(payload,ensure_ascii=False) if payload else "",
                                  encoding="utf-8", stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                  timeout=65, env=env, cwd=self.script.parent,
                                  creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
            data = json.loads(proc.stdout.strip().splitlines()[-1])
            if proc.returncode or not isinstance(data,dict):
                raise ValueError()
        except (ValueError, IndexError, OSError, subprocess.TimeoutExpired) as exc:
            raise PiProfileError(self.messages["model"]) from exc
        if "error" in data:
            raise PiProfileError(self.messages.get(data["error"],self.messages["model"]))
        return data

    def binding(self):
        name = self._run("probe").get("model")
        if not isinstance(name,str) or not name or len(name)>300:
            raise PiProfileError(self.messages["login"])
        return name

    inline_models=("gpt-4.1-mini","gpt-4o-mini")

    def test_key(self, model, key):
        if model not in self.inline_models or not isinstance(key,str) or not 8<=len(key)<=4096 or not key.isascii() or any(ord(c)<=32 or ord(c)==127 for c in key):
            raise PiProfileError("请选择可用模型并输入有效的 OpenAI API 密钥。")
        if self._run("test-key",{"inline":{"id":model,"key":key}}).get("ok") is not True:
            raise PiProfileError(self.messages["model"])

    def process(self, body, title, locator, expected_model, inline=None):
        if not body.strip() or len(body)>100000:
            raise PiProfileError(self.messages["input"])
        payload={"expected":expected_model,"source":{"title":title,"locator":locator,"body":body}}
        if inline:
            payload["inline"]={"id":inline[0],"key":inline[1]}
        result = self._run("process",payload).get("draft")
        if not isinstance(result,dict):
            raise PiProfileError(self.messages["draft"])
        draft = {}
        for key,limit in [("summary",1200),("quote",1600),("next",600)]:
            value = result.get(key)
            if not isinstance(value,str) or len(value)>limit:
                raise PiProfileError(self.messages["draft"])
            draft[key]=value.strip()
        if not draft["summary"] or not draft["quote"] or draft["quote"] not in body:
            raise PiProfileError(self.messages["draft"])
        return draft
