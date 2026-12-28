"""Same-computer browser approval and repeatable local launcher access."""
from hashlib import sha256
from http.client import HTTPConnection, HTTPException
import json
from pathlib import Path
import secrets
import sqlite3
from threading import Lock
import time
import webbrowser


class OwnerEntry:
    def __init__(self,room):
        self.room=room
        self.instance=secrets.token_urlsafe(24)
        self.requests={}
        self.lock=Lock()

    def register(self,port):
        with self.room.db() as db:
            db.execute("CREATE TABLE IF NOT EXISTS local_owner_instance(org TEXT,port INTEGER,instance TEXT,PRIMARY KEY(org,port))")
            db.execute("CREATE TABLE IF NOT EXISTS local_owner_link(instance TEXT,digest TEXT PRIMARY KEY,expires INTEGER)")
            db.execute("INSERT OR REPLACE INTO local_owner_instance VALUES(?,?,?)",(self.room.org,port,self.instance))
            db.execute("DELETE FROM local_owner_link WHERE expires<=?",(int(time.time()),))

    def consume_local_link(self,ticket):
        with self.room.db() as db:
            return db.execute("DELETE FROM local_owner_link WHERE instance=? AND digest=? AND expires>?",
                              (self.instance,sha256(ticket.encode()).hexdigest(),int(time.time()))).rowcount==1

    def pending(self):
        now=time.monotonic()
        self.requests={k:r for k,r in self.requests.items() if r["expires"]>now}

    def start(self):
        with self.lock:
            self.pending()
            if len(self.requests)>=4:raise ValueError("已有浏览器等待确认，请稍后重试。")
            key=secrets.token_urlsafe(18)
            token=secrets.token_urlsafe(32)
            code=f"{secrets.randbelow(1000000):06d}"
            self.requests[key]=dict(token=token,code=code,state="waiting",expires=time.monotonic()+120)
            return {"id":key,"token":token,"code":code,"expiresIn":120}

    def current(self,key):
        self.pending()
        if not isinstance(key,str) or key not in self.requests:raise ValueError("请求已结束，请重新发起。")
        return self.requests[key]

    def check(self,data,owner):
        action,key=data.get("action"),data.get("id")
        with self.lock:
            record=self.current(key)
            if action in ("preview","allow","deny"):
                if not owner:raise PermissionError()
                if action!="preview":
                    if record["state"]!="waiting":raise ValueError("请求已处理。")
                    record["state"]="approved" if action=="allow" else "denied"
                return {"code":record["code"],"state":record["state"]}
            token=data.get("token")
            if action!="poll" or not isinstance(token,str) or not token.isascii() or not secrets.compare_digest(record["token"],token):
                raise PermissionError()
            state=record["state"]
            if state!="waiting":del self.requests[key]
            return {"state":state}

    def page(self,name):
        return Path(__file__).with_name(name).read_bytes()


def reopen(port,db_path,org,mode=None,print_link=False):
    """A locally executed launcher proves access to this exact running workspace's database."""
    if not port:return False
    conn=HTTPConnection("127.0.0.1",port,timeout=2)
    try:
        conn.request("GET","/api/workspace-instance")
        res=conn.getresponse()
        if res.status!=200:raise ValueError("该端口已有其他服务或旧版工作台。")
        status=json.loads(res.read(1024))
        instance=status["instance"]
        if mode and status.get("membershipMode")!=mode:
            raise ValueError("当前进程的成员登录配置与启动设置不同，请重新启动本机工作台。")
    except (ConnectionRefusedError,TimeoutError):
        return False
    finally:
        conn.close()
    with sqlite3.connect(db_path.resolve().as_uri()+"?mode=rw",uri=True) as db:
        row=db.execute("SELECT instance FROM local_owner_instance WHERE org=? AND port=?",(org,port)).fetchone()
        if row!=(instance,):raise ValueError("当前端口属于另一个工作区。")
        ticket=secrets.token_urlsafe(32)
        db.execute("DELETE FROM local_owner_link WHERE expires<=?",(int(time.time()),))
        db.execute("INSERT INTO local_owner_link VALUES(?,?,?)",(instance,sha256(ticket.encode()).hexdigest(),int(time.time())+120))
    url = f"http://127.0.0.1:{port}/unlock#{ticket}"
    if print_link:
        print("WaveAcross local owner (single-use, 2 minutes): " + url, flush=True)
    else:
        webbrowser.open(url)
    return True
