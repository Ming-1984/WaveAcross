"""Private, opt-in processing of newly received versions. The queue contains no source bodies."""
import json
import secrets
import sqlite3
import time
from threading import Event, RLock

from pi_profile import PiProfileBridge, PiProfileError


class ReceiptAgent:
    providers = ("feishu", "tencent")
    lease = 120  # Longer than PiProfileBridge's hard request timeout.

    def __init__(self, feed, room, binding, bridge, clock=time.time):
        self.feed, self.room, self.binding = feed, room, binding
        self.bridge, self.clock = bridge, clock
        self.lock, self.wake = RLock(), Event()
        self.rows = {provider:{} for provider in self.providers}
        self.inline=None
        self.official=None
        with room.db() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS receipt_agent_grant(
                    org TEXT, binding TEXT, provider TEXT, scope TEXT NOT NULL, model TEXT NOT NULL,
                    enabled_at INTEGER NOT NULL, watermark INTEGER NOT NULL,
                    PRIMARY KEY(org,binding,provider));
                CREATE TABLE IF NOT EXISTS receipt_agent_job(
                    org TEXT, binding TEXT, provider TEXT, seq INTEGER, state TEXT NOT NULL,
                    attempt TEXT, started INTEGER, result TEXT, error TEXT,
                    PRIMARY KEY(org,binding,provider,seq));
                CREATE INDEX IF NOT EXISTS receipt_agent_runnable
                    ON receipt_agent_job(org,binding,state,seq);
            """)

    def key(self, provider):
        return self.room.org, self.binding, provider

    def selected_model(self):
        with self.lock:
            if self.inline:return self.inline["binding"]
        return self.bridge.binding()

    def connect_key(self, data):
        with self.lock:
            if self.inline:
                raise PiProfileError("已有站内模型连接；请先断开再更换。")
        self.bridge.test_key(data["model"],data["key"])
        with self.lock:
            if self.inline:
                raise PiProfileError("其他窗口已连接模型，请刷新。")
            binding="byok:"+secrets.token_urlsafe(18)+":openai/"+data["model"]
            self.inline={"binding":binding,"model":data["model"],"key":data["key"]}
            return {"model":binding}

    def disconnect_key(self, binding):
        with self.lock, self.room.db() as db:
            if not self.inline or self.inline["binding"]!=binding:
                raise PiProfileError("当前模型连接已变化，请刷新。")
            db.execute("BEGIN IMMEDIATE")
            for p in (*self.providers, *("official:"+name for name in self.providers)):
                grant=self.grant(db,p)
                if grant and grant["model"]==binding:
                    self.clear(db,p)
            self.inline=None
        return {"disconnected":True}

    def grant(self, db, provider):
        return db.execute("SELECT * FROM receipt_agent_grant WHERE org=? AND binding=? AND provider=?",
                          self.key(provider)).fetchone()

    def clear(self, db, provider):
        args=self.key(provider)
        db.execute("DELETE FROM receipt_agent_job WHERE org=? AND binding=? AND provider=?",args)
        db.execute("DELETE FROM receipt_agent_grant WHERE org=? AND binding=? AND provider=?",args)
        if provider in self.rows:
            self.rows[provider]={}

    def reconcile(self, provider):
        """Called under the reader's lock after a scan or a single-message permission check."""
        with self.lock, self.room.db() as db:
            grant=self.grant(db,provider)
            if not grant:
                self.rows[provider]={}
                return
            scope=self.feed.journal.scopes.get(provider)
            status=self.feed.coverage[provider]["state"]
            if grant["scope"]!=scope or status in ("denied","unconfigured"):
                self.clear(db,provider)
                return
            self.rows[provider]={}
            if status!="ready":
                return
            key=self.key(provider)
            db.execute("""DELETE FROM receipt_agent_job WHERE org=? AND binding=? AND provider=? AND seq IN
                          (SELECT seq FROM source_receipt WHERE scope=? AND state IN ('superseded','withdrawn'))""",
                       (*key,scope))
            db.execute("""UPDATE receipt_agent_job SET state='queued',result=NULL,attempt=NULL,error=NULL
                          WHERE org=? AND binding=? AND provider=? AND state<>'queued' AND seq IN
                          (SELECT seq FROM source_receipt WHERE scope=? AND access_state='denied')""",(*key,scope))
            for event in self.feed.events[provider]:
                seq=event.get("journalSeq")
                if seq and seq>grant["watermark"] and not event.get("deleted") and event.get("body"):
                    self.rows[provider][seq]=event
            # A newly discovered historical item must not enter a new external processing grant.
            db.execute("""INSERT OR IGNORE INTO receipt_agent_job(org,binding,provider,seq,state)
                          SELECT ?,?,?,seq,'queued' FROM source_receipt WHERE scope=? AND seq>?
                          AND unixepoch(origin_at)>=? AND access_state='ready' AND state='observed'""",
                       (*key,scope,grant["watermark"],grant["enabled_at"]))
            self.wake.set()

    def action(self, data):
        if not isinstance(data,dict):
            raise ValueError()
        action,provider=data.get("action"),data.get("provider")
        if data=={"action":"probe"}:
            return {"model":self.selected_model()}
        if action=="connect-key" and set(data)=={"action","model","key"}:
            return self.connect_key(data)
        if action=="disconnect-key" and set(data)=={"action","binding"}:
            return self.disconnect_key(data["binding"])
        if data in ({"action":"login-status"},{"action":"open-login"}):
            return self.bridge.open_login(launch=action=="open-login")
        fields={"enable":{"model"},"rebind":{"model","previous"},"disable":set(),"retry":{"seq"}}
        if provider not in self.providers or action not in fields or set(data)!={"provider","action"}|fields[action]:
            raise ValueError()
        model=data.get("model")
        if action in ("enable","rebind") and (not isinstance(model,str) or not model or model!=self.selected_model()):
            raise PiProfileError("当前 Pi 模型与确认的目标不一致，请重新检测连接。")
        with self.feed.source_locks[provider], self.lock, self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            grant=self.grant(db,provider)
            key=self.key(provider)
            if action=="disable":
                self.clear(db,provider)
            elif action in ("enable","rebind"):
                if (self.inline and self.inline["binding"]!=model) or (model.startswith("byok:") and not self.inline):
                    raise PiProfileError("当前模型连接已变化，请重新确认。")
                scope=self.feed.journal.scopes.get(provider)
                ready=db.execute("SELECT 1 FROM source_scope WHERE org=? AND provider=? AND scope=? AND last_scan_state='ready'",
                                 (self.room.org,provider,scope)).fetchone()
                if not ready or self.feed.coverage[provider]["state"]!="ready":
                    raise PiProfileError("请先连接来源并完成首次同步，再启用自动整理。")
                if action=="rebind":
                    if not grant or not grant["model"].startswith("byok:") or grant["model"]!=data["previous"] or grant["model"]==model or not self.inline:
                        raise PiProfileError("原授权或新连接已变化，请刷新。")
                    self.clear(db,provider)
                    grant=None
                if grant and (grant["scope"]!=scope or grant["model"]!=model):
                    raise PiProfileError("请先关闭原授权，再确认新的来源或模型。")
                if not grant:
                    high=db.execute("SELECT coalesce(max(seq),0) FROM source_receipt WHERE scope=?",(scope,)).fetchone()[0]
                    db.execute("INSERT INTO receipt_agent_grant VALUES(?,?,?,?,?,?,?)",
                               (*key,scope,model,int(self.clock()),high))
            else:
                seq=data["seq"]
                if type(seq) is not int or seq not in self.rows[provider] or not grant:
                    raise PiProfileError("来源、版本或处理授权已变化。")
                if not db.execute("""UPDATE receipt_agent_job SET state='queued',error=NULL WHERE org=? AND binding=?
                                     AND provider=? AND seq=? AND state='failed'""",(*key,seq)).rowcount:
                    raise PiProfileError("这条收件目前无需重试。")
                self.wake.set()
        return self.page()

    def live_jobs(self, db, clause="", args=()):
        # Check persisted source authority as well as this process's most recent successful fetch.
        return db.execute("""SELECT j.provider,j.seq,j.state,j.error,g.model,r.version FROM receipt_agent_job j
            JOIN receipt_agent_grant g USING(org,binding,provider)
            JOIN source_receipt r ON r.seq=j.seq AND r.scope=g.scope
            JOIN source_scope s ON s.scope=g.scope AND s.org=g.org AND s.provider=g.provider
            WHERE j.org=? AND j.binding=? AND s.last_scan_state='ready'
            AND r.state='observed' AND r.access_state='ready'
            AND max(unixepoch(r.origin_at),coalesce(r.rechecked_at,0)) >= ?
                - CASE WHEN j.provider='feishu' THEN 86400 ELSE 604800 END """+clause,
            (self.room.org,self.binding,int(self.clock()),*args))

    def current(self, row):
        provider=row["provider"]
        event=self.rows[provider].get(row["seq"])
        if event and self.feed.coverage[provider]["state"]=="ready" and event["version"]==row["version"]:
            return event

    def page(self, before=0, selected=None):
        if type(before) is not int or not 0<=before<2**63 or (selected is not None and selected not in self.providers):
            raise ValueError()
        with self.lock, self.room.db() as db:
            sources,items={},[]
            for provider in self.providers:
                grant=self.grant(db,provider)
                sources[provider]={"enabled":bool(grant),"enabledAt":grant["enabled_at"] if grant else None,
                    "model":grant["model"] if grant else None,"available":self.feed.coverage[provider]["state"]=="ready",
                    "counts":dict.fromkeys(("queued","running","ready","failed"),0),"lastError":None}
            continuation=None
            for row in self.live_jobs(db,"ORDER BY j.seq DESC"):
                event=self.current(row)
                if not event:
                    continue
                provider,seq,state=row["provider"],row["seq"],row["state"]
                source=sources[provider]
                source["counts"][state]+=1
                if row["error"] and not source["lastError"]:
                    source["lastError"]=row["error"]
                if (selected and provider!=selected) or (before and seq>=before):
                    continue
                if len(items)>=40:
                    continuation=items[-1]["seq"]
                    continue
                item={"provider":provider,"seq":seq,"state":state,"version":row["version"],
                      "title":event.get("name") or "原厂收件","locator":event.get("locator") or "",
                      "summary":"","next":"","quote":"","error":row["error"]}
                if state=="ready":
                    result=db.execute("SELECT result FROM receipt_agent_job WHERE org=? AND binding=? AND provider=? AND seq=?",
                                      (*self.key(provider),seq)).fetchone()
                    if result and result[0]:
                        item.update(json.loads(result[0]))
                items.append(item)
            return {"sources":sources,"items":items,"next":continuation,
                    "inlineModels":PiProfileBridge.inline_models,"inlineBinding":self.inline["binding"] if self.inline else None}

    def claim(self):
        if not any(self.rows.values()):
            return None
        with self.lock, self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            now=int(self.clock())
            for row in self.live_jobs(db,"AND (j.state='queued' OR (j.state='running' AND j.started<=?)) ORDER BY j.seq",
                                      (now-self.lease,)):
                event=self.current(row)
                if row["model"].startswith("byok:") and (not self.inline or self.inline["binding"]!=row["model"]):
                    continue
                if event:
                    token=secrets.token_hex(16)
                    db.execute("""UPDATE receipt_agent_job SET state='running',attempt=?,started=? WHERE org=?
                                  AND binding=? AND provider=? AND seq=?""",(token,now,*self.key(row["provider"]),row["seq"]))
                    return row,event,token

    def summarize(self,body,title,locator,model):
        result,error=None,None
        try:
            args=(body,title,locator,model)
            if model.startswith("byok:"):
                with self.lock:
                    if not self.inline or self.inline["binding"]!=model:
                        raise PiProfileError("此模型连接已断开。")
                    credential=(self.inline["model"],self.inline["key"])
                result=self.bridge.process(*args,inline=credential)
            else:
                result=self.bridge.process(*args)
        except PiProfileError as exc:
            error=str(exc)
        except Exception:
            error="模型服务暂不可用，请检查连接后重试。"
        return result,error

    def process_one(self):
        claimed=self.claim()
        if not claimed:
            return False
        row,event,attempt=claimed
        result,error=self.summarize(event["body"],event.get("name") or "",event.get("locator") or "",row["model"])
        with self.lock, self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            eligible=next(self.live_jobs(db,"AND j.seq=? AND j.attempt=?",(row["seq"],attempt)),None)
            if eligible and self.current(eligible):
                db.execute("""UPDATE receipt_agent_job SET state=?,result=?,error=?,attempt=NULL
                              WHERE org=? AND binding=? AND provider=? AND seq=? AND attempt=?""",
                           ("failed" if error else "ready",None if error else json.dumps(result,ensure_ascii=False),
                            error,*self.key(row["provider"]),row["seq"],attempt))
            else:
                db.execute("""UPDATE receipt_agent_job SET state='queued',attempt=NULL WHERE org=? AND binding=?
                              AND provider=? AND seq=? AND attempt=?""",(*self.key(row["provider"]),row["seq"],attempt))
        return True

    def loop(self):
        while True:
            try:
                worked=self.process_one()
                if (self.official and self.official.process_one()) or worked:
                    continue
            except sqlite3.Error:
                pass
            self.wake.wait(20)
            self.wake.clear()
