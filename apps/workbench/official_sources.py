"""Personal, read-only source adapters using the vendors' pinned native CLIs."""
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import threading
import time
from urllib.parse import urlsplit
from room import Room
from source_readers import feishu_text


CLI_PROJECT = Path(__file__).with_name("official-cli")
_PACKAGES = json.loads((CLI_PROJECT / "package-lock.json").read_text(encoding="utf-8"))["packages"]
TOOLS = {
    "tencent": ("tmeet", _PACKAGES["node_modules/@tencentcloud/tmeet"]["version"]),
    "feishu": ("lark-cli", _PACKAGES["node_modules/@larksuite/cli"]["version"]),
}
SCOPES="im:chat:read im:message:readonly im:message.group_msg:get_as_user"
def install_dir():
    return Path(os.environ.get("LOCALAPPDATA") or Path.home()/".local/share")/"WaveAcross"/"official-tools"

def identifier(value):
    if not isinstance(value,str) or not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.=-]{0,255}",value):
        raise ValueError("来源标识无效。")
    return value

def auth_url(value,provider):
    try:
        uri=urlsplit(value)
        domains=("meeting.tencent.com","wemeet.qq.com") if provider=="tencent" else ("feishu.cn","larksuite.com","larkoffice.com")
        if (uri.scheme=="https" and not uri.username and not uri.password and uri.port in (443,None)
            and any(uri.hostname==d or (uri.hostname or "").endswith("."+d) for d in domains)):
            return value
    except (TypeError,ValueError):pass
    return ""

def moment(value):
    if value is None:return ""
    try:
        if str(value).isdigit():
            number=int(value)
            if number>10**11:number/=1000
            return datetime.fromtimestamp(number,timezone.utc).isoformat()
        dt=datetime.fromisoformat(str(value).replace("Z","+00:00"))
        return dt.isoformat() if dt.tzinfo else ""
    except (OverflowError,ValueError,OSError):return ""

class VendorCLI:
    def __init__(self, room, tool_dir=None):
        self.room=room
        self.tools=tool_dir or install_dir()
        self.lock=threading.RLock()
        self.jobs={}
        self.operations={}
        self.pages={}
        self.previews={}
        with room.db() as db:
            db.executescript("""
              CREATE TABLE IF NOT EXISTS official_connection(org TEXT,actor TEXT,provider TEXT, profile TEXT NOT NULL,
                linked INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(org,actor,provider));
              CREATE TABLE IF NOT EXISTS official_inbox(seq INTEGER PRIMARY KEY,org TEXT,provider TEXT,source TEXT,
                version TEXT,title TEXT,body TEXT,at TEXT,actor TEXT, UNIQUE(org,provider,source,version));
              CREATE TABLE IF NOT EXISTS official_watch(org TEXT, actor TEXT, chat TEXT, label TEXT, since INTEGER,
                until INTEGER DEFAULT 0, cursor TEXT DEFAULT '', error TEXT DEFAULT '', PRIMARY KEY(org,actor,chat));
            """)
            # Rejoining an organization requires a fresh connection and a new opt-in.
            for table,column in (("grants","id"),("member_access","account")):
                if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",(table,)).fetchone():
                    db.execute(f"""CREATE TRIGGER IF NOT EXISTS official_leave_{table} AFTER DELETE ON {table}
                        BEGIN
                          DELETE FROM official_watch WHERE org=OLD.org AND actor=OLD.{column};
                          DELETE FROM official_connection WHERE org=OLD.org AND actor=OLD.{column};
                        END""")

    def executable(self,provider):
        name,version=TOOLS[provider]
        return self.tools/version/(name+(".exe" if os.name=="nt" else ""))

    def connection(self,key):
        with self.room.db() as db:
            db.execute("INSERT OR IGNORE INTO official_connection(org,actor,provider,profile) VALUES(?,?,?,?)",(*key,secrets.token_hex(24)))
            row=db.execute("SELECT profile,linked FROM official_connection WHERE org=? AND actor=? AND provider=?",key).fetchone()
        return self.room.path.parent/"official-profiles"/row["profile"],bool(row["linked"])

    def environment(self,path):
        path.mkdir(parents=True,exist_ok=True,mode=0o700)
        # Do not inherit a host's personal tokens, app credentials, or agent configuration.
        env={k:v for k,v in os.environ.items() if k.upper() in {
            "SYSTEMROOT","WINDIR","SYSTEMDRIVE","PATH","PATHEXT","USERPROFILE","LOCALAPPDATA","APPDATA",
            "TEMP","TMP","HOME","LANG","LC_ALL","HTTPS_PROXY","HTTP_PROXY","NO_PROXY","SSL_CERT_FILE"}}
        env.update(TMEET_CLI_CONFIG_DIR=str(path/"config"),TMEET_CLI_DATA_DIR=str(path/"data"),
                   LARKSUITE_CLI_CONFIG_DIR=str(path/"lark"),NO_COLOR="1")
        return env

    def run(self,provider,path,args,observe=None):
        exe=self.executable(provider)
        if not exe.is_file():raise ValueError("本机尚未安装此官方工具，请由本机管理员运行官方工具安装器。")
        flags=getattr(subprocess,"CREATE_NO_WINDOW",0)
        with subprocess.Popen([str(exe),*args],cwd=path if path.exists() else None,env=self.environment(path),
                    stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT if observe else subprocess.DEVNULL,
                    creationflags=flags) as process:
            timer=threading.Timer(330 if observe else 40,process.kill)
            timer.daemon=True;timer.start()
            try:
                if observe:
                    for line in process.stdout:
                        observe(line.decode("utf-8","replace").strip())
                    raw=b""
                else:
                    raw=process.stdout.read(4_000_001)
                    if len(raw)>4_000_000:
                        process.kill()
                        raise ValueError("单次返回过大，请缩小选择范围。")
                if process.wait()!=0:raise ValueError("官方工具未完成操作。请检查网络、账号权限和授权状态后重试。")
            finally:timer.cancel()
        if raw:
            try:
                result=json.loads(raw)
                if not isinstance(result,dict) or result.get("ok") is False or result.get("code",0)!=0:raise ValueError()
                payload=result.get("data",result)
                if not isinstance(payload,dict):raise ValueError()
                return payload
            except (ValueError,UnicodeError):raise ValueError("官方工具未返回有效资料。") from None
        return {}

    def status(self,key):
        with self.lock:
            _,linked=self.connection(key)
            with self.room.db() as db:
                watches=[dict(row) for row in db.execute("SELECT chat,label,since,error FROM official_watch WHERE org=? AND actor=? ORDER BY label",key[:2])] if key[2]=="feishu" else []
            return {"installed":self.executable(key[2]).is_file(),"linked":linked,"watches":watches,**self.jobs.get(key,{})}

    def login(self,key):
        p=key[2]
        with self.lock:
            if self.jobs.get(key,{}).get("busy"):return self.status(key)
            path,linked=self.connection(key)
            if linked:raise ValueError("请先断开当前账号。")
            if not self.executable(p).is_file():return self.status(key)
            self.jobs[key]={"busy":True,"phase":"正在联系原厂"}
        def work():
            def observe(line):
                value=""
                if line.startswith("{"):
                    try:value=json.loads(line).get("verification_uri_complete","")
                    except (ValueError,AttributeError):pass
                else:
                    match=re.fullmatch(r"(?:authorize url:\s*)?(https://\S+)",line,re.I)
                    if match:value=match.group(1)
                url=auth_url(value,p)
                if url:
                    with self.lock:self.jobs[key]["url"]=url
            try:
                if p=="feishu" and not (path/"lark"/"config.json").exists():
                    with self.lock:self.jobs[key].update(phase="完成飞书应用设置")
                    self.run(p,path,["config","init","--new","--brand","feishu"],observe)
                with self.lock:self.jobs[key]={"busy":True,"phase":"确认账号授权"}
                args=["auth","login","--no-browser"] if p=="tencent" else ["auth","login","--scope",SCOPES,"--json"]
                self.run(p,path,args,observe)
                with self.room.db() as db:
                    db.execute("BEGIN IMMEDIATE")
                    self.require_member(db,*key[:2])
                    changed=db.execute("UPDATE official_connection SET linked=1 WHERE org=? AND actor=? AND provider=? AND profile=?",
                                       (*key,path.name)).rowcount
                    if not changed:raise PermissionError()
                with self.lock:self.jobs.pop(key,None)
            except Exception:
                with self.lock:self.jobs[key]={"error":"授权未完成或已过期，请重试。"}
        threading.Thread(target=work,daemon=True).start()
        return self.status(key)

    def records(self,p,path,parent="",cursor=""):
        if p=="tencent":
            args=["record","search","--page-size","20"]
            if cursor:args+=["--page-token",cursor]
            data=self.run(p,path,args)
            rows=[{"id":r.get("record_file_id"),"title":r.get("meeting_subject") or r.get("subject") or r.get("record_name") or r.get("file_name") or "会议录制",
                   "at":moment(r.get("record_start_time") or r.get("start_time")),
                   "pending":r.get("has_smart_minutes") is False} for r in self.items(data,"records") if isinstance(r,dict)]
        else:
            params={"page_size":20}
            if cursor:params["page_token"]=cursor
            if parent:
                params.update(container_id_type="chat",container_id=identifier(parent),sort_type="ByCreateTimeDesc")
                endpoint="/open-apis/im/v1/messages"
            else:endpoint="/open-apis/im/v1/chats"
            data=self.feishu(path,endpoint,params)
            rows=[]
            for r in self.items(data,"items"):
                if parent:
                    body = self.message_text(r, parent, preview=True)
                    if body:rows.append({"id":r.get("message_id"),"title":body[:80],"at":moment(r.get("create_time"))})
                elif r.get("chat_mode","group")=="group":
                    rows.append({"id":r.get("chat_id"),"title":r.get("name") or "飞书群"})
        next_page = self.next_cursor(data, cursor)
        return {"items":[r for r in rows if r["id"]],"next":next_page}

    @staticmethod
    def items(data,field):
        if not isinstance(data,dict) or not isinstance(data.get(field),list) or not all(isinstance(row,dict) for row in data[field]):
            raise ValueError("官方工具返回了无法识别的资料列表。")
        return data[field]

    @staticmethod
    def message_text(row, chat, *, preview=False):
        # A chat-scoped preview may omit chat_id. Import and subscription require it.
        if row.get("chat_id", chat if preview else None) != chat or row.get("deleted") or row.get("msg_type") != "text":
            return ""
        try:
            text, _ = feishu_text("text", json.loads(row["body"]["content"]))
            return text.strip() if isinstance(text, str) else ""
        except (ValueError, KeyError, TypeError, AttributeError):
            return ""

    @staticmethod
    def next_cursor(data, current):
        token = data.get("next_page_token") or (data.get("page_token") if data.get("has_more") else "") or ""
        if (token and (not isinstance(token, str) or token == current or len(token) > 2048)
                or data.get("has_more") and not token):
            raise ValueError("原厂分页无法继续，请刷新列表。")
        return token

    def require_member(self,db,org,actor):
        if self.room.governed(db,org) or (actor=="local-owner" and org!=self.room.org) or (
            actor!="local-owner" and not Room(self.room.path,org,initialize=False).active_actor(db,actor)):
            raise PermissionError()

    def collect(self,org,actor,chat):
        key=(org,actor,"feishu")
        with self.lock:guard=self.operations.setdefault(key,threading.Lock())
        with guard:
            with self.room.db() as db:
                self.require_member(db,org,actor)
                watch=db.execute("SELECT * FROM official_watch WHERE org=? AND actor=? AND chat=?",(org,actor,chat)).fetchone()
            path,linked=self.connection(key)
            if not watch or not linked:return
            # Freeze a window while following its page tokens. Replay its last second on the next scan.
            end=watch["until"] or min(int(time.time())-2,watch["since"]+86400)
            if end<=watch["since"]:return
            params={"container_id_type":"chat","container_id":chat,"sort_type":"ByCreateTimeAsc","page_size":50,
                    "start_time":str(watch["since"]),"end_time":str(end)}
            if watch["cursor"]:params["page_token"]=watch["cursor"]
            result=self.feishu(path,"/open-apis/im/v1/messages",params)
            rows=self.items(result,"items")
            cursor = self.next_cursor(result, watch["cursor"])
            with self.room.db() as db:
                db.execute("BEGIN IMMEDIATE")
                self.require_member(db,org,actor)
                if not db.execute("SELECT 1 FROM official_watch WHERE org=? AND actor=? AND chat=?", (org,actor,chat)).fetchone():
                    return
                for row in rows:
                    body = self.message_text(row, chat)
                    if body:
                        if len(body)>150000:raise ValueError("正文超出本次导入容量。")
                        self.receive(db,key,identifier(row.get("message_id")),watch["label"]+" · "+body[:60],body,moment(row.get("create_time")))
                db.execute("UPDATE official_watch SET since=?,until=?,cursor=?,error='' WHERE org=? AND actor=? AND chat=?",
                           (watch["since"] if cursor else end,end if cursor else 0,cursor,org,actor,chat))

    def loop(self):
        while True:
            with self.room.db() as db:targets=db.execute("SELECT org,actor,chat FROM official_watch").fetchall()
            for target in targets:
                key=tuple(target)
                try:self.collect(*key)
                except PermissionError:
                    with self.room.db() as db:db.execute("DELETE FROM official_watch WHERE org=? AND actor=? AND chat=?",key)
                except (OSError,ValueError):
                    with self.room.db() as db:
                        db.execute("UPDATE official_watch SET cursor='',error=? WHERE org=? AND actor=? AND chat=?",("读取失败，将从上次进度重试。",*key))
            time.sleep(30)

    @staticmethod
    def receive(db,key,source,title,body,at):
        org,actor,provider=key
        db.execute("INSERT OR IGNORE INTO official_inbox(org,provider,source,version,title,body,at,actor) VALUES(?,?,?,?,?,?,?,?)",
                   (org,provider,source,hashlib.sha256(body.encode()).hexdigest(),title,body,at,actor))

    def feishu(self,path,endpoint,params):
        data=self.run("feishu",path,["api","GET",endpoint,"--as","user","--params",json.dumps(params,separators=(",",":"))])
        return data.get("data",data)

    def read(self,p,path,source,parent):
        source=identifier(source)
        if p=="tencent":
            data=self.run(p,path,["record","content","--action","minutes","--record-file-id",source])
            m=data.get("meeting_minute") or {}
            body=m.get("minute") if isinstance(m,dict) else ""
        else:
            identifier(parent)
            data=self.feishu(path,"/open-apis/im/v1/messages/"+source,{})
            row = next((r for r in self.items(data, "items") if r.get("message_id") == source), None)
            body = self.message_text(row, parent) if row else ""
        if not isinstance(body,str) or not body.strip():raise ValueError("尚无可读正文，或来源已撤回。")
        if len(body)>150000:raise ValueError("正文超出本次导入容量。")
        return body.strip()

    def action(self,key,data,authorized):
        org,actor,p=key
        if p not in TOOLS:raise ValueError("未知来源。")
        with self.room.db() as db:self.require_member(db,org,actor)
        action=data.get("action")
        if action=="status":return self.status(key)
        with self.lock:guard=self.operations.setdefault(key,threading.Lock())
        with guard:
            if action=="connect":return self.login(key)
            path,linked=self.connection(key)
            if not linked:raise ValueError("请先完成个人账号授权。")
            if action=="disconnect":
                self.run(p,path,["auth","logout"],lambda line:None)
                with self.room.db() as db:
                    db.execute("UPDATE official_connection SET linked=0 WHERE org=? AND actor=? AND provider=?",key)
                    if p=="feishu":db.execute("DELETE FROM official_watch WHERE org=? AND actor=?",key[:2])
                with self.lock:
                    self.previews.pop(key,None);self.pages.pop(key,None)
                return self.status(key)
            parent=data.get("parent","")
            if action in ("watch","unwatch") and p=="feishu":
                identifier(parent)
                with self.room.db() as db:
                    db.execute("BEGIN IMMEDIATE")
                    self.require_member(db,org,actor)
                    if action=="watch":
                        page=self.pages.get(key,{})
                        if page.get("parent")!=parent or page.get("profile")!=path.name:raise ValueError("请先打开需要跟踪的研究群。")
                        db.execute("INSERT OR IGNORE INTO official_watch(org,actor,chat,label,since) VALUES(?,?,?,?,?)",
                                   (org,actor,parent,page["label"],int(time.time())+1))
                    else:db.execute("DELETE FROM official_watch WHERE org=? AND actor=? AND chat=?",(org,actor,parent))
                return self.status(key)
            if action=="list":
                cursor=data.get("cursor","")
                if not isinstance(cursor,str) or len(cursor)>2048:raise ValueError("分页无效。")
                previous=self.pages.get(key,{})
                if previous.get("profile")!=path.name:previous={}
                if parent and parent!=previous.get("parent") and not any(i["id"]==parent for i in previous.get("items",[]) if not previous.get("parent")):
                    raise ValueError("请先选择已列出的研究群。")
                if cursor and (cursor!=previous.get("next") or parent!=previous.get("parent")):raise ValueError("分页已失效，请刷新。")
                page=self.records(p,path,parent,cursor)
                label=previous.get("label","") if previous.get("parent")==parent else next((r["title"] for r in previous.get("items",[]) if r["id"]==parent),"")
                self.pages[key]={**page,"parent":parent,"label":label,"profile":path.name}
                return page
            if action=="preview":
                source=data.get("id")
                page=self.pages.get(key,{})
                row=next((r for r in page.get("items",[]) if r["id"]==source),None)
                if not row or page.get("profile")!=path.name or page.get("parent")!=parent or p=="feishu" and not parent:raise ValueError("请从当前结果选择资料。")
                if row.get("pending"):raise ValueError("原厂尚未提供这场录制的智能纪要。")
                body=self.read(p,path,source,parent)
                item={"source":source,"parent":parent,"profile":path.name,"body":body,"title":str(row.get("title") or body[:60])[:160],
                      "at":row.get("at",""),"ticket":secrets.token_urlsafe(24),"until":time.monotonic()+600}
                with self.lock:self.previews[key]=item
                return {k:item[k] for k in ("body","title","at","ticket")}
            if action=="share":
                item=self.previews.get(key)
                if not item or item["profile"]!=path.name or item["until"]<time.monotonic() or data.get("ticket")!=item["ticket"]:
                    raise ValueError("预览已失效，请重新读取。")
                body=self.read(p,path,item["source"],item["parent"])
                if body!=item["body"]:raise ValueError("原文有更新，请重新预览。")
                if not authorized():raise PermissionError()
                with self.room.db() as db:
                    db.execute("BEGIN IMMEDIATE")
                    self.require_member(db,org,actor)
                    if not db.execute("SELECT 1 FROM official_connection WHERE org=? AND actor=? AND provider=? AND profile=? AND linked=1",
                                      (*key,path.name)).fetchone():raise PermissionError()
                    self.receive(db,key,item["source"],item["title"],body,item["at"])
                return {"shared":True}
        raise ValueError("未知操作。")

    def inbox(self,org,data):
        with self.room.db() as db:
            seq=data.get("seq")
            if seq is not None:
                if type(seq) is not int:raise ValueError("收件编号无效。")
                row=db.execute("SELECT seq,provider,source,title,at,body FROM official_inbox WHERE org=? AND seq=?",(org,seq)).fetchone()
                if row is None:raise ValueError("找不到这份收件。")
                return dict(row)
            before=data.get("before",2**63-1)
            if type(before) is not int or not 0<before<2**63:raise ValueError("分页无效。")
            rows=db.execute("SELECT seq,provider,source,title,at FROM official_inbox WHERE org=? AND seq<? ORDER BY seq DESC LIMIT 21",(org,before)).fetchall()
            return {"items":[dict(row) for row in rows[:20]],"next":rows[19]["seq"] if len(rows)>20 else None}
