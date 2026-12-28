"""Coordinate authorized source reads, coverage, review candidates and the journal."""
from collections import Counter
import http.client
import sqlite3
from threading import Lock
import time
from urllib.parse import quote

import source_readers as readers
from source_connections import ConnectionProblem
from source_journal import tencent_scope
from source_readers import SourceError, iso


required = {
    "tencent": ("OM_TENCENT_ACCESS_TOKEN", "OM_TENCENT_OPEN_ID"),
    "feishu": ("OM_FEISHU_APP_ID", "OM_FEISHU_APP_SECRET", "OM_FEISHU_CHAT_ID"),
}


class Feed:
    def __init__(self, conf, *, journal=None, connections=None):
        self.conf, self.lock = conf, Lock()
        self.status = {key: "等待首次读取" for key in required}
        self.events = {key: [] for key in required}
        self.coverage = {key: {"state": "waiting"} for key in required}
        self.token = {}
        self.keywords = [word.strip().lower() for word in conf.get("OM_KEYWORDS","").split(",") if word.strip()]
        self.feishu_lock = Lock()
        self.source_locks = {"feishu":self.feishu_lock,"tencent":Lock()}
        self.connections = connections
        self.receipt_agent = None
        self.rechecks = {}
        self.journal = journal
        self.history = {name:journal.summary(name) for name in required
                        if journal and self.configured(name)}

    def configured(self, name):
        return all(self.conf.get(k) for k in required[name]) and (name != "tencent" or bool(tencent_scope(self.conf)))

    def refresh(self, name):
        with self.source_locks[name]:
            if self.connections and self.connections.managed(name):
                try:
                    self.apply_grant(name,renew=True)
                except (ConnectionProblem,OSError,sqlite3.Error):
                    with self.lock:
                        self.coverage[name],self.events[name],self.status[name] = {"state":"denied"},[],"读取失败 · 请重新核验来源授权"
                    if self.journal:
                        self.journal.scan_state(name,"denied")
                    self.update_receipt_agent(name)
                    return
            return self._refresh(name)

    def apply_grant(self, name, *, renew=False):
        grants=self.connections.runtime(name,renew=renew)
        if name in self.connections.local_apps:
            for field,value in self.connections.base.items():
                if field.startswith("OM_"+name.upper()+"_"):self.conf[field]=value
        identity="OM_TENCENT_OPEN_ID" if name=="tencent" else "OM_FEISHU_CHAT_ID"
        identity_changed=self.conf.get(identity)!=grants.get(identity)
        for field in (("OM_TENCENT_OPEN_ID","OM_TENCENT_ACCESS_TOKEN") if name=="tencent" else ("OM_FEISHU_CHAT_ID",)):
            self.conf.pop(field,None)
        self.conf.update(grants)
        if identity_changed:
            if name=="feishu":
                self.token.clear()
                self.rechecks.clear()
            with self.lock:
                if self.journal:
                    self.journal.bind(name,self.conf)
                self.history.pop(name,None)
                self.events[name]=[]
                self.coverage[name]={"state":"waiting" if grants else "unconfigured"}
                self.status[name]="等待首次读取" if grants else "未连接"

    def update_receipt_agent(self, provider):
        if self.receipt_agent:
            try:
                self.receipt_agent.reconcile(provider)
            except sqlite3.Error:
                # A subsequent successful scan can queue the same version again.
                with self.receipt_agent.lock:
                    self.receipt_agent.rows[provider]={}

    def single_message(self, mid, unavailable):
        try:
            data = readers.api("open.feishu.cn", "/open-apis/im/v1/messages/"+quote(mid, safe=""),
                       headers={"Authorization":"Bearer "+self.token["token"]})["data"]
            for message in data["items"]:
                if message.get("message_id") == mid and message.get("chat_id") == self.conf["OM_FEISHU_CHAT_ID"]:
                    return readers.feishu_event(message, Counter(), Counter(), unavailable)
            unavailable[mid] = "missing"
        except SourceError as exc:
            unavailable[mid] = "denied" if exc.denied("feishu") or exc.provider_code == 230050 else "retry"
        except (OSError, ValueError, TypeError, KeyError, OverflowError, http.client.HTTPException):
            unavailable[mid] = "retry"
        return None

    def candidate_page(self, before=0):
        if not self.journal or not self.configured("feishu") or self.coverage["feishu"]["state"] != "ready":
            return {"items":[], "next":None}
        result = self.journal.candidates(before)
        return {"items":[{key:item[key] for key in ("seq","at","meetingSeq")} for item in result["items"]],
                "next":result["next"]}

    def candidate_action(self, seq, action):
        if type(seq) is not int or not 0 < seq < 2**63 or action not in ("check","dismiss"):
            raise ValueError("invalid candidate")
        with self.feishu_lock:
            if not self.journal or not self.configured("feishu") or self.coverage["feishu"]["state"] != "ready":
                raise PermissionError()
            if action == "dismiss":
                if not self.journal.handle_candidate(seq):
                    raise PermissionError()
                with self.lock:
                    for event in self.events["feishu"]:
                        if event.get("journalSeq") == seq:
                            self.rechecks.pop(event["id"], None)
                            event["candidateHandled"] = True
                return "dismissed"
            items = self.journal.candidates(seq=seq)["items"]
            if not items:
                raise PermissionError()
            mid = items[0]["id"]
            unavailable = {}
            row = self.single_message(mid, unavailable)
            now = int(time.time())
            rows = self.journal.record("feishu", now, now, [row] if row else [], unavailable, single=True)
            with self.lock:
                self.history["feishu"] = self.journal.summary("feishu")
                self.events["feishu"] = [r for r in self.events["feishu"] if r["id"] != mid] + rows
                states = self.coverage["feishu"]["unavailable"]
                states.pop(mid, None)
                states.update(unavailable)
            self.update_receipt_agent("feishu")
            if not rows:
                self.rechecks.pop(mid, None)
                return unavailable.get(mid, "retry")
            if rows[0].get("deleted"):
                self.rechecks.pop(mid, None)
                return "deleted"
            # An opened older source is revalidated each poll while the reviewer reads it.
            self.rechecks.pop(mid, None)
            self.rechecks[mid] = now+600
            if len(self.rechecks)>10:
                self.rechecks.pop(next(iter(self.rechecks)))
            return "ready" if rows[0]["journalSeq"] == seq else "replaced"

    def _refresh(self, name):
        now = int(time.time())
        history = None
        if not self.configured(name):
            detail, rows = "未配置 · 未连接", []
            if name == "tencent" and all(self.conf.get(k) for k in required[name]):
                detail = "未选择读取范围 · 请选择指定会议或授权用户的云录制"
            coverage = {"state": "unconfigured"}
        else:
            try:
                unavailable = {}
                recordings = {}
                if name == "tencent":
                    rows, detail = readers.tencent(self.conf, now=now, unavailable=unavailable, recording_metadata=recordings)
                    days = 7
                else:
                    rows, detail = readers.feishu(self.conf, self.token, now=now, unavailable=unavailable)
                    self.rechecks = {mid:until for mid,until in self.rechecks.items() if until>now}
                    listed = {row["id"] for row in rows} | unavailable.keys()
                    for mid in self.rechecks.keys() - listed:
                        row = self.single_message(mid, unavailable)
                        if row:
                            rows.append(row)
                    days = 1
                if self.journal:
                    returned = len(rows)
                    rows = self.journal.record(name, now-days*86400, now, rows, unavailable, received=int(time.time()))
                    if returned != len(rows):
                        detail += f" · 排重与版本核对后可用 {len(rows)} 条"
                    history = self.journal.summary(name)
                coverage = {"state": "ready", "from": iso(now-days*86400), "through": iso(now), "unavailable": unavailable}
                if recordings:
                    coverage["recordings"] = list(recordings.values())
                detail = "原厂读取成功 · "+detail+" · "+time.strftime("%H:%M:%S")
            except (SourceError, OSError, ValueError, TypeError, KeyError, OverflowError, sqlite3.Error, http.client.HTTPException) as exc:
                detail = ("收件记录写入失败" if isinstance(exc, sqlite3.Error) else
                          str(exc) if isinstance(exc, SourceError) else "原厂请求或响应解析失败")
                detail = "读取失败 · "+detail
                rows = []
                denied = isinstance(exc, SourceError) and exc.denied(name)
                coverage = {"state": "denied" if denied else "retry"}
                if name == "feishu":
                    self.token.clear()
                    self.rechecks.clear()
        if self.journal and coverage["state"] != "ready":
            try:
                self.journal.scan_state(name, coverage["state"])
            except sqlite3.Error:
                detail = "读取失败 · 收件记录写入失败"
        with self.lock:
            self.status[name], self.events[name], self.coverage[name] = detail, rows, coverage
            if history is not None:
                self.history[name] = history
            if self.journal and self.keywords and all(c["state"]=="ready" for c in self.coverage.values()):
                self.journal.link_candidates(self.events["feishu"], self.events["tencent"], self.keywords)
        self.update_receipt_agent(name)

    def loop(self, name):
        while True:
            self.refresh(name)
            time.sleep(60)

    def snapshot(self):
        with self.lock:
            return {"status": dict(self.status), "coverage": dict(self.coverage), "journal": dict(self.history),
                    "candidateQueue": self.candidate_page(),
                    "events": [e for rows in self.events.values() for e in rows]}
