"""Retired HTTP contract. Mounted only by fixture.py on a disposable room."""
from http.cookies import SimpleCookie, CookieError
import json
from pathlib import Path
import secrets
from threading import Lock, Thread
import time
from urllib.parse import unquote, urlsplit
import webbrowser

from .member_signin import MemberSignIn
from .membership import Memberships

ASSETS = Path(__file__).resolve().parent


class Approval:
    def __init__(self):
        self.requests = {}
        self.lock = Lock()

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


def prepare(room, name):
    memberships = Memberships(room, name)
    return memberships.organization, lambda base, bundle: wrap(base, bundle, memberships)


def wrap(base, bundle, memberships):
    room = memberships.room
    org_id = room.org
    organization = memberships.organization
    signin = MemberSignIn(room)
    entry = Approval()

    class LegacyHandler(base):
        def actor(self, write=False):
            if not self.valid_host():
                return None
            authorization = self.headers.get("Authorization")
            scope_header = self.headers.get("X-WaveAcross-Org")
            selected = unquote(scope_header) if scope_header else None
            if authorization:
                if authorization=="Session member":
                    account=self.browser_member()
                    if account and selected and any(g["id"]==selected for g in memberships.groups(account["id"])):
                        return {**account,"kind":"person","account":account["id"],"org":selected}
                    return None
                if not authorization.startswith("Bearer "):
                    return None
                token = authorization[7:]
                if token.startswith("wa-member-"):
                    return memberships.principal(token,selected) if selected else None
                return room.principal(token) if selected in (None,org_id) else None
            return super().actor(write)

        def account(self):
            header=self.headers.get("Authorization","")
            if header=="Session member":return self.browser_member()
            if self.valid_host() and header.startswith("Bearer wa-member-"):
                return memberships.account(header[7:])

        def member_cookie(self):
            return "wa_member_"+str(self.server.server_port)

        def member_ticket(self):
            jar=SimpleCookie()
            try:jar.load(self.headers.get("Cookie",""))
            except CookieError:return ""
            item=jar.get(self.member_cookie())
            return item.value if item else ""

        def browser_member(self):
            if not self.valid_host() or self.headers.get("Sec-Fetch-Site")=="cross-site":return None
            if self.command!="GET" and self.headers.get("Origin")!="http://"+self.headers["Host"]:return None
            return signin.account(self.member_ticket())

        def do_POST(self):
            if self.path in ("/auth/login","/auth/create-account","/auth/activate","/auth/invitation","/auth/logout"):
                if not self.valid_host() or self.headers.get("Origin")!="http://"+self.headers["Host"]:
                    return self.send_error(403)
                try:
                    data=self.read_object()
                    if self.path=="/auth/invitation":
                        account=self.browser_member()
                        if not account:return self.send_error(403)
                        with room.db() as db:return self.send_object(signin.invitation(db,data.get("invite"),account["id"]))
                    if self.path=="/auth/logout":
                        signin.logout(self.member_ticket())
                        session,age="",0
                    else:
                        existing=None
                        if self.path=="/auth/activate":
                            header=self.headers.get("Authorization","")
                            if not header.startswith("Bearer wa-member-") or not self.account():return self.send_error(403)
                            existing=header[7:]
                        session=signin.authenticate(data,register=self.path=="/auth/create-account",existing=existing)
                        age=signin.lifetime
                    self.send_response(204)
                    self.send_header("Set-Cookie",f"{self.member_cookie()}={session}; Max-Age={age}; HttpOnly; SameSite=Strict; Path=/")
                    self.send_header("Cache-Control","no-store")
                    self.end_headers()
                    return
                except ImportError:
                    return self.respond(json.dumps({"error":"本机服务缺少 Werkzeug，请管理员安装登录依赖。"}).encode(),"application/json",503)
                except (ValueError,TypeError) as exc:
                    return self.respond(json.dumps({"error":str(exc)}).encode(),"application/json",400)
            if self.path=="/api/browser-access":
                if not self.valid_host() or self.headers.get("Origin")!="http://"+self.headers["Host"] or self.headers.get("Authorization"):
                    return self.send_error(403)
                try:
                    data=self.read_object()
                    if data=={"action":"start"}:
                        request=entry.start()
                        Thread(target=webbrowser.open,args=(f"http://127.0.0.1:{self.server.server_port}/approve#{request['id']}",),daemon=True).start()
                        return self.send_object(request)
                    result=entry.check(data,(self.actor(write=True) or {}).get("id")=="local-owner")
                    if data.get("action")=="poll" and result["state"]=="approved":return self.owner_session()
                    return self.send_object(result)
                except PermissionError:return self.send_error(403)
                except ValueError as exc:return self.respond(json.dumps({"error":str(exc)},ensure_ascii=False).encode(),"application/json",400)
            if self.path in ("/api/memberships/join","/api/memberships/leave"):
                account=self.account()
                if not account:
                    return self.send_error(403)
                try:
                    data=self.read_object()
                    if self.path.endswith("/join") and set(data)=={"invite"}:
                        group=memberships.join(account["id"],data["invite"])
                    elif self.path.endswith("/leave") and set(data)=={"org"} and isinstance(data["org"],str):
                        group=data["org"]
                        memberships.leave(account["id"],group)
                    else:
                        raise ValueError("请求格式无效")
                except PermissionError:
                    return self.send_error(403)
                except (ValueError,TypeError):
                    return self.send_error(400)
                return self.send_object({"org":group,"organizations":memberships.groups(account["id"])})
            if self.path in ("/api/member-account","/api/member-invite","/api/member-remove"):
                actor=self.actor(write=True)
                if not actor or actor["id"]!="local-owner":
                    return self.send_error(403)
                try:
                    data=self.read_object()
                    if self.path.endswith("-invite") and not data:
                        return self.send_object(memberships.invite())
                    if self.path.endswith("-account") and set(data)=={"name"} and isinstance(data["name"],str):
                        return self.send_object(memberships.issue(data["name"]))
                    if self.path.endswith("-remove") and set(data)=={"account"} and isinstance(data["account"],str):
                        memberships.leave(data["account"],org_id)
                        return self.send_object({"removed":True})
                    return self.send_error(400)
                except PermissionError:
                    return self.send_error(403)
                except (ValueError,TypeError):
                    return self.send_error(400)
            return super().do_POST()

        def do_GET(self):
            if not self.valid_host():
                return self.send_error(403)
            if self.path=="/auth/me":
                account=self.browser_member()
                return self.send_object({"name":account["name"] if account else None,"separateJoin":True})
            if self.path=="/approve":return self.respond((ASSETS/"entry.html").read_bytes(),"text/html; charset=utf-8")
            if self.path == "/member-atlas":
                return self.respond(bundle.read_bytes().replace(b"<!-- INSTANCE -->", b"<script>window.WAVEACROSS_MEMBER_MAP=true;</script>", 1),"text/html; charset=utf-8")
            if self.path in ("/member-map.js", "/member-account.js", "/member-signin.js"):
                return self.respond((ASSETS/self.path[1:]).read_bytes(), "text/javascript; charset=utf-8")
            if self.path == "/api/session":
                account=self.account()
                if account:
                    return self.send_object({"kind":"account","name":account["name"],"organizations":memberships.groups(account["id"])})
                actor=self.actor()
                if actor and self.headers.get("Authorization"):
                    return self.send_object({"kind":"grant","name":actor["name"],"organizations":[{"id":org_id,"name":organization}]})
                return self.send_error(403)
            route = urlsplit(self.path)
            if route.path == "/" and not self.headers.get("Authorization") and not self.actor():
                return self.respond((ASSETS/"entry.html").read_bytes(),"text/html; charset=utf-8")
            if route.path in ("/room","/map"):
                return self.respond((ASSETS/"standalone-member.html").read_bytes(),"text/html; charset=utf-8")
            if self.path == "/api/member-directory":
                if (self.actor() or {}).get("id") != "local-owner":
                    return self.send_error(403)
                return self.send_object({"items": memberships.roster()})
            return super().do_GET()

    return LegacyHandler
