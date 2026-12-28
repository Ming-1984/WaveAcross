"""Optional owner-managed source grants. Provider secrets never enter a browser response."""
from hashlib import sha256
import json
import os
import re
import secrets
from threading import RLock
import time
from urllib.parse import quote, urlencode, urlsplit
from source_apps import SourceAppStore


class ConnectionProblem(ValueError):
    return_host = None


class SourceConnections:
    callback_path = "/oauth/tencent/callback"
    token_path = "/wemeet-webapi/v2/oauth2/oauth/"

    def __init__(self, conf, room, upstream, clock=time.time):
        self.base, self.room, self.upstream, self.clock = dict(conf), room, upstream, clock
        self.lock = RLock()
        self.pending = None
        self.tencent_notice = ""
        self.apps = {"tencent":conf.get("OM_TENCENT_SDK_ID",""), "feishu":conf.get("OM_FEISHU_APP_ID","")}
        self.binding = conf.get("OM_SOURCE_BINDING_ID") or "default"
        self.redirect = conf.get("OM_TENCENT_REDIRECT_URI","")
        self.cipher = None
        self.vault_problem="设置组织授权保管密钥（OM_SOURCE_VAULT_KEY）"
        if conf.get("OM_SOURCE_VAULT_KEY"):
            try:
                from cryptography.fernet import Fernet
                self.cipher = Fernet(conf["OM_SOURCE_VAULT_KEY"].encode("ascii"))
            except ImportError:
                self.vault_problem="安装服务端依赖 cryptography"
            except (ValueError, UnicodeError):
                self.vault_problem="检查 OM_SOURCE_VAULT_KEY 的密钥格式"
        with room.db() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS source_grant (
                org TEXT NOT NULL, provider TEXT NOT NULL, app TEXT NOT NULL, subject_hash TEXT NOT NULL,
                secret BLOB, revision INTEGER NOT NULL, PRIMARY KEY(org,provider,app))""")
        self.application_store=SourceAppStore(room,self.binding,self.cipher)
        self.local_apps={}
        self.app_errors={}
        self.app_owned={key: not any(value and name.startswith("OM_"+key.upper()+"_")
                        for name,value in conf.items()) for key in self.apps}
        for provider in self.apps:
            if self.app_owned[provider]:
                try:
                    saved=self.application_store.read(provider)
                    if saved:self.activate_app(provider,saved)
                except Exception:
                    self.app_errors[provider]="无法打开已保存的应用，请使用原服务账号及保管密钥。"

    def activate_app(self,provider,data):
        from cryptography.fernet import Fernet
        fields=data["fields"]
        self.local_apps[provider]=(data["grant_key"],Fernet(data["grant_key"].encode()))
        self.base.update(fields)
        self.apps[provider]=fields["OM_FEISHU_APP_ID" if provider=="feishu" else "OM_TENCENT_SDK_ID"]
        if provider=="tencent":self.redirect=fields["OM_TENCENT_REDIRECT_URI"]

    def can_register(self,provider):
        return (self.app_owned[provider] and provider not in self.app_errors
                and (self.cipher is not None or os.name=="nt" and not self.base.get("OM_SOURCE_VAULT_KEY")))

    def register(self,provider,inputs):
        names={"feishu":{"id":"OM_FEISHU_APP_ID","secret":"OM_FEISHU_APP_SECRET"},
               "tencent":{"id":"OM_TENCENT_SDK_ID","secret":"OM_TENCENT_SDK_SECRET",
                          "corp":"OM_TENCENT_CORP_ID","redirect":"OM_TENCENT_REDIRECT_URI"}}[provider]
        if not self.can_register(provider):raise ConnectionProblem("此来源由部署管理员配置。")
        if not isinstance(inputs,dict) or inputs.keys()!=names.keys() or not all(isinstance(v,str)
                and 0<len(v.strip())<=2048 and not any(ord(c)<32 for c in v) for v in inputs.values()):
            raise ConnectionProblem("请填写完整的应用凭据。")
        fields={field:inputs[k].strip() for k,field in names.items()}
        if provider=="tencent":
            if not self.valid_redirect(fields[names["redirect"]]):raise ConnectionProblem("请输入原厂登记的 HTTPS 回调地址，路径为 /oauth/tencent/callback。")
            fields["OM_TENCENT_DISCOVERY"]="user-recordings"
        else:
            try:
                reply=self.upstream("open.feishu.cn","/open-apis/auth/v3/tenant_access_token/internal",
                    body={"app_id":fields[names["id"]],"app_secret":fields[names["secret"]]})
                if not reply.get("tenant_access_token"):raise ValueError()
            except Exception:raise ConnectionProblem("飞书未确认应用凭据，请核对后重试。") from None
        with self.lock,self.room.db() as db:
            if provider in self.local_apps and self.stored(db,provider) and any(
                    self.base.get(field)!=value for field,value in fields.items() if field not in
                    (names["secret"],"OM_TENCENT_REDIRECT_URI")):
                raise ConnectionProblem("此组织已有来源绑定，仅可更新同一应用的凭据。")
            try:
                data=self.application_store.save(provider,fields,self.local_apps.get(provider,(None,))[0])
                self.activate_app(provider,data)
            except Exception:raise ConnectionProblem("应用未能保存，请检查服务端凭据保管和数据库后重试。") from None
            if provider=="tencent":self.cancel()

    def cipher_for(self,provider):
        return self.local_apps[provider][1] if provider in self.local_apps else self.cipher

    def valid_redirect(self,value):
        try:
            url=urlsplit(value)
            url.port
            return (url.scheme=="https" and url.hostname and not url.username and not url.password
                    and not url.query and not url.fragment and url.path==self.callback_path)
        except ValueError:return False

    def fixed(self,provider):
        return bool(self.base.get("OM_FEISHU_CHAT_ID" if provider=="feishu" else "OM_TENCENT_ACCESS_TOKEN"))

    def setup_gaps(self,provider):
        """Deployment-side diagnostics; only return instructions, never actual configuration."""
        missing=[]
        if provider=="feishu":
            fields=(("OM_FEISHU_APP_ID","飞书应用 ID"),("OM_FEISHU_APP_SECRET","飞书应用 Secret"))
        elif self.fixed(provider):
            fields=(("OM_TENCENT_OPEN_ID","腾讯授权账号 ID"),)
        else:
            fields=(("OM_TENCENT_SDK_ID","腾讯 SDK ID"),("OM_TENCENT_SDK_SECRET","腾讯 SDK Secret"),
                    ("OM_TENCENT_CORP_ID","腾讯企业 ID"))
        for field,label in fields:
            if not self.base.get(field):
                missing.append(f"{label}（{field}）")
        if provider=="tencent":
            if not self.fixed(provider):
                if not self.valid_redirect(self.redirect):
                    missing.append("登记 HTTPS 回调 /oauth/tencent/callback（OM_TENCENT_REDIRECT_URI）")
            if not self.base.get("OM_TENCENT_MEETING_ID") and self.base.get("OM_TENCENT_DISCOVERY")!="user-recordings":
                missing.append("选择账号录制范围（OM_TENCENT_DISCOVERY=user-recordings）或指定会议（OM_TENCENT_MEETING_ID）")
        if not self.fixed(provider) and not self.cipher_for(provider):
            missing.append(self.vault_problem)
        return missing

    def managed(self,provider):
        return not self.fixed(provider) and not self.setup_gaps(provider)

    def key(self, provider):
        app = json.dumps([self.apps[provider],self.base.get("OM_TENCENT_CORP_ID","") if provider=="tencent" else "",self.binding])
        return self.room.org, provider, ("registered:"+app if provider in self.local_apps else app)

    def stored(self, db, provider):
        return db.execute("SELECT * FROM source_grant WHERE org=? AND provider=? AND app=?",self.key(provider)).fetchone()

    def unseal(self, row, provider):
        if not row or not row["secret"]:
            return None
        try:
            payload = json.loads(self.cipher_for(provider).decrypt(row["secret"]))
            if payload["binding"] != list(self.key(provider)):
                raise ValueError()
            return payload["grant"]
        except Exception:
            raise ConnectionProblem("当前服务无法读取已保存的授权，请核对服务端密钥。") from None

    def write(self, db, provider, grant):
        subject_hash = sha256(grant["subject"].encode()).hexdigest()
        old = self.stored(db,provider)
        if old and old["subject_hash"] != subject_hash:
            raise ConnectionProblem("与此组织已绑定的来源身份不同，请使用原账户或原群。")
        envelope = json.dumps({"binding":self.key(provider),"grant":grant},ensure_ascii=False).encode()
        db.execute("""INSERT INTO source_grant VALUES(?,?,?,?,?,1) ON CONFLICT(org,provider,app)
                      DO UPDATE SET secret=excluded.secret,revision=source_grant.revision+1""",
                   (*self.key(provider),subject_hash,self.cipher_for(provider).encrypt(envelope)))

    def runtime(self, provider, *, renew=False):
        if not self.managed(provider):
            return {}
        with self.lock, self.room.db() as db:
            grant = self.unseal(self.stored(db,provider),provider)
            if not grant:
                return {}
            if provider=="feishu":
                return {"OM_FEISHU_CHAT_ID":grant["subject"]}
            if renew and grant["expires"] <= int(self.clock())+120:
                # Refresh tokens rotate. Serialize the exchange across processes using this database.
                db.execute("BEGIN IMMEDIATE")
                grant = self.unseal(self.stored(db,provider),provider)
                if not grant:
                    return {}
                if grant["expires"] <= int(self.clock())+120:
                    updated = self.tencent_token("refresh_token",{"refresh_token":grant["refresh_token"],"open_id":grant["subject"]})
                    if updated["subject"] != grant["subject"]:
                        raise ConnectionProblem("腾讯会议返回的续期账号与本组织不符。")
                    self.write(db,"tencent",updated)
                    grant = updated
            return {"OM_TENCENT_OPEN_ID":grant["subject"],"OM_TENCENT_ACCESS_TOKEN":grant["access_token"]}

    def state(self):
        with self.lock, self.room.db() as db:
            if self.pending and self.clock() >= self.pending["until"]:
                self.pending = None
                self.tencent_notice = "授权已过期，可重新连接。"
            data = {}
            for key in self.apps:
                row = self.stored(db,key)
                missing=self.setup_gaps(key)
                enabled=not self.fixed(key) and not missing
                data[key] = {"enabled":enabled, "connected":bool(enabled and row and row["secret"]), "missing":missing}
                data[key]["registerable"]=bool(self.can_register(key))
                if key in self.app_errors:data[key]["notice"]=self.app_errors[key]
                if data[key]["connected"]:
                    try:
                        grant=self.unseal(row,key)
                        data[key]["target"]=grant.get("name") or "…"+grant["subject"][-8:]
                    except ConnectionProblem:
                        data[key]["notice"]="服务端暂时无法打开授权，请检查部署配置。"
            data["feishu"]["canVerify"]=bool(self.apps["feishu"] and self.base.get("OM_FEISHU_APP_SECRET") and self.base.get("OM_FEISHU_CHAT_ID"))
            if self.pending:
                data["tencent"]["waiting"]=not bool(self.pending.get("grant"))
            if self.pending and self.pending.get("grant"):
                data["tencent"]["confirm"] = "…" + self.pending["grant"]["subject"][-8:]
            if self.tencent_notice:
                data["tencent"]["notice"] = self.tencent_notice
            return data

    def start(self, return_host=None):
        if not self.managed("tencent"):
            raise ConnectionProblem("请先配置腾讯应用、可信 HTTPS 回调、读取范围与服务端密钥。")
        with self.lock:
            state = secrets.token_hex(24)
            self.tencent_notice = ""
            self.pending = {"state":state,"until":self.clock()+300,"return_host":return_host}
            params = {"sdk_id":self.apps["tencent"],"corp_id":self.base["OM_TENCENT_CORP_ID"],
                      "redirect_uri":self.redirect,"state":state}
            return "https://meeting.tencent.com/marketplace/authorize.html?"+urlencode(params)

    def tencent_token(self, endpoint, body):
        try:
            result = self.upstream("meeting.tencent.com",self.token_path+endpoint,
                                   body={"sdk_id":self.apps["tencent"],**body})["data"]
            subject, access, refresh = (result[key] for key in ("open_id","access_token","refresh_token"))
            expires, scopes = result["expires"], result["scopes"]
            if (not all(isinstance(k,str) and 0<len(k)<=8192 for k in (subject,access,refresh)) or
                type(expires) is not int or expires<=self.clock() or not isinstance(scopes,list) or
                not ("VIEW_VIDEO" in scopes or "MANAGE_VIDEO" in scopes)):
                raise ValueError()
            if self.base.get("OM_TENCENT_OPEN_ID") and self.base["OM_TENCENT_OPEN_ID"]!=subject:
                raise ValueError()
            return dict(subject=subject,access_token=access,refresh_token=refresh,expires=expires)
        except Exception:
            raise ConnectionProblem("腾讯会议未确认有效的录制读取授权，请重新核对账号与应用权限。") from None

    def callback(self, state, code):
        with self.lock:
            pending = self.pending
            if (not self.managed("tencent") or not pending or not pending.get("state") or
                self.clock() >= pending["until"] or not isinstance(state,str) or not state.isascii()
                or not secrets.compare_digest(pending["state"],state)):
                raise ConnectionProblem("授权请求已失效，请返回来源页重新发起。")
            self.pending = None
            try:
                if not code or len(code)>2048:
                    raise ConnectionProblem("授权未完成，可重新连接。")
                grant = self.tencent_token("access_token",{"secret":self.base["OM_TENCENT_SDK_SECRET"], "auth_code":code})
            except ConnectionProblem as error:
                self.tencent_notice = str(error)
                error.return_host = pending.get("return_host")
                raise
            self.pending = {"grant":grant,"until":self.clock()+300}
            return pending.get("return_host")

    def cancel(self):
        with self.lock:
            self.pending = None
            self.tencent_notice = ""

    def confirm(self):
        with self.lock, self.room.db() as db:
            pending = self.pending
            self.pending = None
            if not self.managed("tencent") or not pending or self.clock()>=pending["until"] or not pending.get("grant"):
                raise ConnectionProblem("没有待确认的有效授权。")
            db.execute("BEGIN IMMEDIATE")
            self.write(db,"tencent",pending["grant"])
            self.tencent_notice = ""

    def feishu_headers(self):
        auth=self.upstream("open.feishu.cn","/open-apis/auth/v3/tenant_access_token/internal",
                           body={"app_id":self.apps["feishu"],"app_secret":self.base["OM_FEISHU_APP_SECRET"]})
        return {"Authorization":"Bearer "+auth["tenant_access_token"]}

    def feishu_chats(self, cursor=None):
        if not self.managed("feishu"):
            raise ConnectionProblem("当前部署未开放选群，请使用服务端指定的研究群。")
        if cursor is not None and (not isinstance(cursor,str) or not 0<len(cursor)<=4096):
            raise ConnectionProblem("群列表分页位置无效，请重新打开列表。")
        params={"page_size":30}
        if cursor:
            params["page_token"]=cursor
        try:
            data=self.upstream("open.feishu.cn","/open-apis/im/v1/chats",headers=self.feishu_headers(),params=params)["data"]
            rows=data.get("items",[])
            if not isinstance(rows,list) or not isinstance(data.get("has_more"),bool):
                raise ValueError()
            groups=[]
            for row in rows:
                chat=row.get("chat_id")
                if isinstance(chat,str) and re.fullmatch(r"oc_[A-Za-z0-9_-]{1,128}",chat):
                    name=row.get("name")
                    groups.append({"id":chat,"name":name[:160] if isinstance(name,str) and name else chat})
            following=data.get("page_token") if data["has_more"] else None
            if data["has_more"] and (not isinstance(following,str) or not 0<len(following)<=4096 or following==cursor):
                raise ValueError()
            return {"groups":groups,"next":following}
        except Exception:
            raise ConnectionProblem("无法获取机器人已加入的群。请确认应用的群信息权限，或输入群 ID 核验。") from None

    def feishu_verify(self, chat=None):
        app = self.apps["feishu"]
        secret = self.base.get("OM_FEISHU_APP_SECRET")
        pinned = self.base.get("OM_FEISHU_CHAT_ID")
        if not app or not secret or (chat and pinned and chat!=pinned) or not (pinned or self.managed("feishu")):
            raise ConnectionProblem("请先配置飞书应用与组织的来源范围。")
        chat = pinned or chat
        if not isinstance(chat,str) or not re.fullmatch(r"oc_[A-Za-z0-9_-]{1,128}",chat):
            raise ConnectionProblem("请输入指定群的 chat_id（oc_ 开头）。")
        if not pinned:
            with self.room.db() as db:
                old=self.stored(db,"feishu")
                if old and old["subject_hash"]!=sha256(chat.encode()).hexdigest():
                    raise ConnectionProblem("此组织接入已绑定其他研究群，请按来源授权说明切换绑定。")
        try:
            headers=self.feishu_headers()
            info=self.upstream("open.feishu.cn","/open-apis/im/v1/chats/"+quote(chat,safe=""),headers=headers)["data"]
            if info.get("chat_mode") not in ("group","topic"):
                raise ValueError()
            data=self.upstream("open.feishu.cn","/open-apis/im/v1/messages",headers=headers,
                               params={"container_id_type":"chat","container_id":chat,"page_size":1})["data"]
            if not isinstance(data,dict) or not isinstance(data.get("items",[]),list):
                raise ValueError()
        except Exception:
            raise ConnectionProblem("飞书未确认该应用可读指定群，请核对机器人入群与群历史权限。") from None
        if not pinned:
            with self.lock, self.room.db() as db:
                db.execute("BEGIN IMMEDIATE")
                name=info.get("name")
                self.write(db,"feishu",{"subject":chat,"name":name[:160] if isinstance(name,str) else ""})

    def disconnect(self, provider):
        with self.lock, self.room.db() as db:
            if not self.managed(provider):
                raise ConnectionProblem("由服务端环境管理的来源需在服务端调整。")
            db.execute("UPDATE source_grant SET secret=NULL,revision=revision+1 WHERE org=? AND provider=? AND app=?",self.key(provider))
            if provider=="tencent":
                self.pending = None
                self.tencent_notice = ""
