"""Single-operator loopback service. Poll only explicitly selected source scopes."""
import argparse
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
import http.client
from http.cookies import SimpleCookie, CookieError
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import sqlite3
from threading import Lock, Thread
import time
from urllib.parse import quote, unquote, urlencode, urlsplit, parse_qs
from room import Room, default_path
from catalog import MeetingCatalog, CatalogConflict
from answers import answer_room
from model_connection import HarnessRoutes, PersonalConnection, ProviderError
from owner_entry import OwnerEntry, reopen
from pi_runtime import RuntimeInstaller
from membership import Memberships
from member_signin import MemberSignIn
from official_sources import VendorCLI
from official_review import OfficialReview
from member_access import coverage_state, snapshot as member_snapshot
from wecom_archive import wecom_status
from source_journal import SourceJournal, tencent_scope
from source_connections import SourceConnections, ConnectionProblem
from pi_profile import PiProfileBridge, PiProfileError
from receipt_agent import ReceiptAgent


class SourceError(Exception):
    def __init__(self, message, http_status=None, provider_code=None):
        super().__init__(message)
        self.http_status = http_status
        self.provider_code = provider_code


def api(host, path, *, params=None, headers=None, body=None):
    conn = http.client.HTTPSConnection(host, timeout=12)
    try:
        uri = path + ("?" + urlencode(params) if params else "")
        conn.request("POST" if body is not None else "GET", uri,
                     body=json.dumps(body).encode() if body is not None else None,
                     headers={"Content-Type": "application/json", **(headers or {})})
        res = conn.getresponse()
        if res.status != 200:
            if res.status == 400 and host in ("open.feishu.cn", "api.meeting.qq.com"):
                try:
                    error = json.loads(res.read(8192))
                    code = int(error["code"] if host == "open.feishu.cn" else error["error_info"]["error_code"])
                except (ValueError, KeyError, TypeError):
                    code = None
                if code:
                    raise SourceError(f"原厂返回 HTTP 400（{code}）", res.status, code)
            raise SourceError(f"原厂返回 HTTP {res.status}", res.status)
        raw = res.read(8_000_001)
        if len(raw) > 8_000_000:
            raise SourceError("原厂响应超过本机单次读取上限")
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise SourceError("原厂响应格式无效")
        error_info = data.get("error_info") or {}
        if not isinstance(error_info, dict):
            raise SourceError("原厂错误响应格式无效")
        code = data.get("code") or error_info.get("error_code")
        if code:
            raise SourceError(f"原厂业务错误 {int(code)}", provider_code=int(code))
        return data
    finally:
        conn.close()


def iso(seconds):
    return datetime.fromtimestamp(seconds, timezone.utc).isoformat()


def receipt(provider, key, millis, text, **fields):
    version = sha256(json.dumps([text, fields], ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:20]
    return dict(id=key, version=version, provider=provider, origin="live", at=iso(int(millis)/1000),
                body=text, **fields)


def tencent(conf, *, now=None, unavailable=None, recording_metadata=None):
    if not tencent_scope(conf):
        raise SourceError("未选择腾讯会议读取范围")
    identity = conf["OM_TENCENT_OPEN_ID"]
    pinned = conf.get("OM_TENCENT_MEETING_ID")
    selection = {"meeting_id": pinned} if pinned else {"query_record_type": 1}
    def get(path, **params):
        return api("api.meeting.qq.com", path, params={"operator_id": identity, "operator_id_type": 2, **params},
                   headers={"AccessToken": conf["OM_TENCENT_ACCESS_TOKEN"], "OpenId": identity,
                            "X-TC-Timestamp": str(int(time.time())), "X-TC-Nonce": str(secrets.randbelow(2**30)+1)})
    end = int(time.time()) if now is None else now
    if unavailable is None:
        unavailable = {}
    rows, pending = [], 0
    file_ids, meetings = set(), set()
    for page in range(1, 51):
        data = get("/v1/records", **selection, start_time=end-7*86400, end_time=end, page=page, page_size=20)
        if int(data.get("current_page", page)) != page:
            raise SourceError("原厂录制分页与请求不符")
        recordings = data.get("record_meetings") or []
        if not isinstance(recordings, list):
            raise SourceError("原厂录制列表格式无效")
        if int(data.get("current_size", len(recordings))) != len(recordings):
            raise SourceError("原厂录制分页不完整")
        for recording in recordings:
            if not isinstance(recording, dict):
                raise SourceError("原厂录制记录格式无效")
            mid = str(recording.get("meeting_id") or pinned or "")
            if not mid or (pinned and mid != pinned) or recording.get("record_type", 0) != 0:
                continue
            # One recurring meeting ID may have several distinct cloud reviews.
            record_id = recording.get("meeting_record_id")
            meeting_key = "tx-" + mid
            if not pinned and record_id:
                meeting_key += "-record-" + str(record_id)
            meetings.add(meeting_key)
            if recording_metadata is not None and not pinned and recording.get("media_start_time"):
                started = iso(int(recording["media_start_time"])/1000)
                recording_metadata[meeting_key] = {
                    "id": meeting_key, "at": started, "title": recording.get("subject") or "腾讯会议"}
            files = recording.get("record_files") or []
            if not files:
                pending += 1
            for file in files:
                if not isinstance(file, dict) or not file.get("record_file_id"):
                    pending += 1
                    continue
                fid = str(file["record_file_id"])
                if fid in file_ids:
                    continue
                file_ids.add(fid)
                try:
                    info = get("/v1/smart/minutes/"+quote(fid, safe=""), text_type=1)
                    minute = info.get("meeting_minute") or {}
                    if not isinstance(minute, dict) or not isinstance(minute.get("minute",""), str):
                        raise ValueError("invalid minute")
                    text = minute.get("minute", "")
                    if not text.strip():
                        pending += 1
                        unavailable[fid] = "pending"
                        continue
                    end_time = file.get("record_end_time")
                    row = receipt("tencent", fid, end_time or recording["media_start_time"], text,
                                  name=recording.get("subject") or "腾讯会议纪要", meetingId=meeting_key,
                                  meetingTitle=recording.get("subject") or "腾讯会议", locator="原厂智能纪要 · "+fid)
                    # A more precise display label must not invalidate a previously reviewed receipt.
                    row["timeSource"] = "录制文件结束时间" if end_time else "录制媒体开始时间"
                    rows.append(row)
                except SourceError as exc:
                    if exc.http_status == 401:
                        raise
                    unavailable[fid] = "denied" if exc.http_status == 403 or exc.provider_code in (9042, 500014) else "retry"
                    continue
                except (OSError, ValueError, TypeError, KeyError, OverflowError, http.client.HTTPException):
                    unavailable[fid] = "retry"
        if page >= int(data.get("total_page") or 1):
            break
    else:
        raise SourceError("录制分页超出本机范围")
    errors = sum(reason != "pending" for reason in unavailable.values())
    scope_label = "指定会议" if pinned else "授权用户的可见云录制"
    detail = f"{scope_label} · 近 7 天 {len(meetings)} 组回顾，{len(rows)} 份智能纪要，{pending} 项待生成或未提供"
    if errors:
        detail += f"，{errors} 份文件本轮未取得"
    return rows, detail


def feishu_text(kind, content):
    """Read only inline message text. Count other node types without fetching them."""
    omitted = set()
    if kind == "text":
        return content.get("text", ""), omitted
    post = content
    if "content" not in post:
        locales = [node for node in post.values() if isinstance(node, dict) and isinstance(node.get("content"), list)]
        post = post.get("zh_cn") or (locales[0] if locales else {})
    lines = [post.get("title", "")]
    for paragraph in post.get("content", []):
        pieces = []
        for node in paragraph:
            tag = node.get("tag", "unknown")
            if tag in ("text", "a", "code_block", "md"):
                pieces.append(node.get("text", ""))
            elif tag == "at" and node.get("user_name"):
                pieces.append("@" + node["user_name"])
            else:
                omitted.add(tag)
        lines.append("".join(pieces))
    return "\n".join(line for line in lines if line.strip()), omitted


def feishu_event(m, skipped, embedded, unavailable):
    mid, kind = m["message_id"], m.get("msg_type") or "unknown"
    deleted = bool(m.get("deleted"))
    text, omitted = "", set()
    if not deleted:
        if kind not in ("text", "post"):
            skipped[kind] += 1
            unavailable[mid] = "unsupported"
            return None
        try:
            text, omitted = feishu_text(kind, json.loads(m["body"]["content"]))
            embedded.update(omitted)
            if not text.strip():
                skipped[kind] += 1
                unavailable[mid] = "unsupported"
                return None
        except (AttributeError, KeyError, TypeError, ValueError):
            skipped[kind] += 1
            unavailable[mid] = "retry"
            return None
    row = receipt("feishu", mid, m["create_time"], text, name="研究群消息 · "+mid[-8:],
                  locator="飞书原消息 · "+mid, deleted=deleted)
    # Keep old citations addressable during the first sync after an upgrade.
    revision = str(m.get("update_time") or "")
    if revision.isascii() and revision.isdecimal() and int(revision) > 0:
        row["sourceRevision"] = int(revision)
        row["legacyVersion"] = row["version"]
        row["version"] = revision + ":" + row["legacyVersion"]
    sender = m.get("sender") or {}
    if not deleted and sender.get("id"):
        row["sender"] = {key: sender.get(key) for key in ("sender_type", "id_type", "id")}
    if not deleted:
        thread = {key: m[key] for key in ("parent_id", "root_id", "thread_id") if m.get(key)}
        if thread:
            row["thread"] = thread
    if omitted:
        row["omittedTypes"] = sorted(omitted)
    return row


def feishu(conf, token_cache, *, now=None, unavailable=None):
    now = int(time.time()) if now is None else now
    if token_cache.get("expires", 0) <= now:
        auth = api("open.feishu.cn", "/open-apis/auth/v3/tenant_access_token/internal",
                   body={"app_id": conf["OM_FEISHU_APP_ID"], "app_secret": conf["OM_FEISHU_APP_SECRET"]})
        token_cache.update(token=auth["tenant_access_token"], expires=now+max(1, int(auth["expire"])-120))
    params = dict(container_id_type="chat", container_id=conf["OM_FEISHU_CHAT_ID"], start_time=now-86400,
                  end_time=now, sort_type="ByCreateTimeAsc", page_size=50)
    events, skipped, embedded = [], Counter(), Counter()
    if unavailable is None:
        unavailable = {}
    visited_tokens = set()
    while True:
        data = api("open.feishu.cn", "/open-apis/im/v1/messages", params=params,
                   headers={"Authorization": "Bearer "+token_cache["token"]})["data"]
        for m in data.get("items", []):
            if m.get("chat_id", params["container_id"]) != params["container_id"]:
                continue
            row = feishu_event(m, skipped, embedded, unavailable)
            if row:
                events.append(row)
        if not data.get("has_more"):
            detail = f"{len(events)} 条正文或撤回，近 24 小时 · 普通群话题仅读取根消息"
            for label, counts in (("未读取正文", skipped), ("仅提取文字的富文本内含", embedded)):
                if counts:
                    detail += " · " + label + "：" + "、".join(f"{kind} {count} 条" for kind, count in sorted(counts.items()))
            return events, detail
        token = data.get("page_token")
        if not isinstance(token, str) or not token or token in visited_tokens:
            raise SourceError("飞书未返回有效分页游标")
        visited_tokens.add(token)
        params["page_token"] = token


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
            data = api("open.feishu.cn", "/open-apis/im/v1/messages/"+quote(mid, safe=""),
                       headers={"Authorization":"Bearer "+self.token["token"]})["data"]
            for message in data["items"]:
                if message.get("message_id") == mid and message.get("chat_id") == self.conf["OM_FEISHU_CHAT_ID"]:
                    return feishu_event(message, Counter(), Counter(), unavailable)
            unavailable[mid] = "missing"
        except SourceError as exc:
            unavailable[mid] = "denied" if exc.http_status in (401,403) or exc.provider_code in (
                230002,230006,230013,230027,230050,230073) else "retry"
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
                    rows, detail = tencent(self.conf, now=now, unavailable=unavailable, recording_metadata=recordings)
                    days = 7
                else:
                    rows, detail = feishu(self.conf, self.token, now=now, unavailable=unavailable)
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
                denied = isinstance(exc, SourceError) and (exc.http_status in (401, 403) or
                    name == "feishu" and exc.provider_code in (230002, 230006, 230013, 230027, 230073) or
                    name == "tencent" and exc.provider_code in (9042, 500014))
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


def main():
    serve()


def serve(legacy_assets=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8842)
    parser.add_argument("--open",action="store_true",help="Open the local owner workspace in the default browser")
    parser.add_argument("--link",action="store_true",help="Print a one-use owner link for the browser of your choice")
    args = parser.parse_args()
    conf = dict(os.environ)
    org_id = conf.get("OM_ORG_ID","local")
    mode = "local" if legacy_assets is not None else "odoo"
    if conf.get("OM_MEMBERSHIP_MODE", mode) != mode:
        parser.error("成员登录已统一到 Odoo。请移除旧 OM_MEMBERSHIP_MODE 设置再启动。")
    if legacy_assets is not None:
        from tempfile import gettempdir
        if not conf.get("OM_ROOM_DB") or Path(gettempdir()).resolve() not in default_path().resolve().parents:
            parser.error("兼容性测试需要临时数据库与随机端口。")
    if args.open or args.link:
        try:
            if reopen(args.port,default_path(),org_id,mode,print_link=args.link):return
        except (ValueError,OSError,sqlite3.Error,KeyError,http.client.HTTPException) as exc:
            parser.error(f"无法打开此工作区：{exc}")
    if legacy_assets is not None and args.port:
        parser.error("兼容性测试只能监听随机端口。")
    room = Room(default_path(),org_id)
    entry=OwnerEntry(room)
    pi_runtime=RuntimeInstaller(conf)
    connections = SourceConnections(dict(conf),room,api)
    harness_routes = HarnessRoutes(conf,room)
    topic = conf.get("OM_TOPIC", "研究群待核实的问题")
    keys = [k.strip() for k in conf.get("OM_KEYWORDS", "").split(",") if k.strip()]
    scope_parts = [topic, keys, *[conf.get(k, "") for k in ("OM_FEISHU_APP_ID", "OM_FEISHU_CHAT_ID", "OM_TENCENT_OPEN_ID", "OM_TENCENT_MEETING_ID")]]
    if connections.binding!="default" and all(connections.app_owned.values()):
        scope_parts.append(["application-registration",connections.binding])
    if len(tencent_scope(conf)) == 3:
        scope_parts.append("user-recordings")
    for provider in ("tencent","feishu"):
        if connections.managed(provider) and provider not in connections.local_apps:
            scope_parts.append(["owner-source",*connections.key(provider)])
    scope = sha256(json.dumps(scope_parts).encode()).hexdigest()[:20]
    operator = conf.get("OM_OPERATOR","本机管理者")
    if org_id != "local":
        scope = sha256((scope+":"+org_id).encode()).hexdigest()[:20]
    MeetingCatalog(room)
    if conf.get("OM_MEMBERSHIP_MODE") == "odoo" and org_id != "local":
        room.enable_governance()
    with room.db() as db:
        governed = room.governed(db, room.org)
    standalone = mode == "local" and not governed
    memberships = Memberships(room, conf.get("OM_ORG_NAME")) if standalone else None
    signin = MemberSignIn(room) if standalone else None
    official = VendorCLI(room)
    portal = None
    if not standalone:
        portal_port = int(conf.get("OM_ODOO_PORT") or 18875)
        if not 1 <= portal_port <= 65535:
            parser.error("OM_ODOO_PORT 无效")
        portal = f"http://127.0.0.1:{portal_port}/my/waveacross"
    organization = memberships.organization if standalone else conf.get("OM_ORG_NAME") or "本机工作台"
    agent_portal = None
    if portal:
        agent_query = {"connect": "agent"}
        if governed:
            agent_query["org"] = org_id
        agent_portal = portal + "/research?" + urlencode(agent_query) + "#agent-access"
    meta = json.dumps(dict(topic=topic, topicConfigured=bool(conf.get("OM_TOPIC")), keywords=keys, scope=scope, organization=organization, operator=operator, catalog=True, personalSources=not governed, memberships=standalone, membershipMode="local" if standalone else "odoo", governancePortal=portal, governanceAgentPortal=agent_portal, model=bool(conf.get("OM_OLLAMA_MODEL"))), ensure_ascii=True).replace("<","\\u003c")
    workspace_bundle=Path(__file__).resolve().parents[1]/"web"/"index.html"
    def workspace_page(member=False):
        config="window.WAVEACROSS_MEMBER_MAP=true;" if member else "window.OPENMINUTES_INSTANCE="+meta
        return workspace_bundle.read_bytes().replace(b"<!-- INSTANCE -->",("<script>"+config+"</script>").encode(),1)
    feed = Feed(conf, journal=SourceJournal(room, conf),connections=connections)
    receipt_agent=ReceiptAgent(feed,room,connections.binding,PiProfileBridge(conf))
    if not governed:
        receipt_agent.official=OfficialReview(receipt_agent)
    feed.receipt_agent=receipt_agent
    bootstrap, owner_cookie = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    bootstrap_deadline = time.monotonic() + 120 if args.link else float("inf")
    bootstrap_lock = Lock()

    class Local(BaseHTTPRequestHandler):
        def valid_source_scope(self):
            return (not any(connections.managed(key) for key in ("tencent","feishu")) or
                    self.headers.get("X-WaveAcross-Source-Scope")==scope)

        def valid_host(self):
            return self.headers.get("Host") in {f"127.0.0.1:{self.server.server_port}",f"localhost:{self.server.server_port}"}

        def actor(self, write=False):
            if not self.valid_host():
                return None
            authorization = self.headers.get("Authorization")
            scope_header = self.headers.get("X-WaveAcross-Org")
            selected = unquote(scope_header) if scope_header else None
            if authorization:
                if not standalone:return None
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
            if selected not in (None,org_id):
                return None
            origin = self.headers.get("Origin")
            if (write or origin) and origin != "http://"+self.headers["Host"]:
                return None
            if self.headers.get("Sec-Fetch-Site") == "cross-site":
                return None
            cookies = SimpleCookie()
            try:
                cookies.load(self.headers.get("Cookie",""))
            except CookieError:
                return None
            entry = cookies.get(self.owner_cookie_name())
            if not entry or not secrets.compare_digest(entry.value,owner_cookie):
                return None
            return {"id":"local-owner","kind":"person","name":operator}

        def account(self):
            if not standalone:return None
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
            if not standalone or not self.valid_host() or self.headers.get("Sec-Fetch-Site")=="cross-site":return None
            if self.command!="GET" and self.headers.get("Origin")!="http://"+self.headers["Host"]:return None
            return signin.account(self.member_ticket())

        def request_room(self, actor):
            return Room(room.path,actor["org"],initialize=False) if actor.get("org") else room

        def personal_connection(self, actor, data, *, probe=False):
            port=harness_routes.for_request(data,actor["id"],actor.get("org",org_id))
            return PersonalConnection.from_request(data,port,probe=probe)

        def read_object(self,maximum=1024):
            size=int(self.headers.get("Content-Length","0"))
            if not 0<size<=maximum or self.headers.get_content_type()!="application/json":
                raise ValueError("请求格式无效")
            data=json.loads(self.rfile.read(size))
            if not isinstance(data,dict):
                raise ValueError("请求格式无效")
            return data

        def send_object(self, data):
            return self.respond(json.dumps(data,ensure_ascii=False).encode(),"application/json")

        def owner_cookie_name(self):
            return "om_owner_"+str(self.server.server_port)

        def owner_session(self):
            self.send_response(204)
            self.send_header("Set-Cookie",self.owner_cookie_name()+"="+owner_cookie+"; HttpOnly; SameSite=Strict; Path=/")
            self.send_header("Cache-Control","no-store")
            self.end_headers()

        def do_POST(self):
            nonlocal bootstrap
            if self.path=="/api/official-sources":
                actor=self.actor(write=True)
                if (governed or not actor or actor["kind"]!="person" or self.headers.get("Origin")!="http://"+self.headers.get("Host","")
                    or self.headers.get("Sec-Fetch-Site")=="cross-site"):
                    return self.send_error(403)
                active_org=actor.get("org",org_id)
                if active_org!=org_id:
                    return self.respond(json.dumps({"error":"请在该组织绑定的工作台连接资料。"}).encode(),"application/json",403)
                if actor["id"]=="local-owner" and self.headers.get("X-WaveAcross-Source-Scope")!=scope:return self.send_error(409)
                try:
                    data=self.read_object(4096)
                    if data.get("action") in ("inbox","review-model","review-state","review-enable","review-disable","review-retry"):
                        if actor["id"]!="local-owner":return self.send_error(403)
                        review=receipt_agent.official
                        result=(review.annotate(active_org,official.inbox(active_org,data)) if data["action"]=="inbox"
                                else review.action(active_org,data))
                    else:
                        result=official.action((active_org,actor["id"],data.get("provider")),data,lambda:self.actor(write=True)==actor)
                    if data.get("action")=="share":receipt_agent.wake.set()
                    if self.actor(write=True)!=actor:return self.send_error(403)
                    return self.send_object(result)
                except PermissionError:return self.send_error(403)
                except (ValueError,TypeError,KeyError,OSError) as exc:
                    detail=str(exc) if type(exc) is ValueError else "未能完成来源操作，请重试。"
                    return self.respond(json.dumps({"error":detail}).encode(),"application/json",400)
            if self.path in ("/auth/login","/auth/create-account","/auth/activate","/auth/invitation","/auth/logout"):
                if not standalone or not self.valid_host() or self.headers.get("Origin")!="http://"+self.headers["Host"]:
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
                if not standalone:return self.send_error(403)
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
            if self.path == "/api/owner":
                if not self.valid_host() or self.headers.get("Origin") != "http://"+self.headers["Host"]:
                    return self.send_error(403)
                try:
                    size = int(self.headers.get("Content-Length","0"))
                    if not 0 < size <= 400 or self.headers.get_content_type() != "application/json":
                        return self.send_error(400)
                    supplied = json.loads(self.rfile.read(size)).get("ticket")
                except (ValueError,AttributeError):
                    return self.send_error(400)
                with bootstrap_lock:
                    if not isinstance(supplied,str) or not supplied.isascii():
                        return self.send_error(403)
                    if bootstrap and time.monotonic() < bootstrap_deadline and secrets.compare_digest(bootstrap,supplied):bootstrap=None
                    elif not entry.consume_local_link(supplied):return self.send_error(403)
                return self.owner_session()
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
                if not standalone or not actor or actor["id"]!="local-owner":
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
            if self.path == "/api/meetings":
                actor = self.actor(write=True)
                if not actor:
                    return self.send_error(403)
                try:
                    size = int(self.headers.get("Content-Length","0"))
                    if not 0 < size <= 20000 or self.headers.get_content_type() != "application/json":
                        return self.send_error(400)
                    result = MeetingCatalog(self.request_room(actor),initialize=False).write(actor,json.loads(self.rfile.read(size)))
                except PermissionError:
                    return self.send_error(403)
                except CatalogConflict:
                    return self.send_error(409)
                except (ValueError,TypeError):
                    return self.send_error(400)
                return self.respond(json.dumps(result).encode(),"application/json")
            if self.path not in ("/api/room","/api/findings","/api/followup","/api/ask","/api/agent-test","/api/agent-models","/api/owner-harness","/api/intake-candidates","/api/source-connections","/api/receipt-agent","/api/pi-runtime"):
                return self.send_error(404)
            actor = self.actor(write=True)
            if not actor:
                return self.send_error(403)
            if self.headers.get_content_type() != "application/json":
                return self.send_error(415)
            try:
                size = int(self.headers.get("Content-Length","0"))
                if not 0 < size <= (48000 if self.path=="/api/findings" else 18000):
                    return self.send_error(413)
                data = json.loads(self.rfile.read(size))
                if self.path in ("/api/source-connections","/api/intake-candidates","/api/receipt-agent","/api/pi-runtime","/api/owner-harness"):
                    if self.headers.get("Authorization") or actor["id"] != "local-owner":
                        return self.send_error(403)
                    if not self.valid_source_scope():
                        return self.send_error(409)
                if self.path=="/api/pi-runtime":
                    if self.headers.get("X-WaveAcross-Source-Scope")!=scope:return self.send_error(409)
                    if data=={"action":"install"}:return self.send_object(pi_runtime.start())
                    if data=={"action":"status"}:return self.send_object(pi_runtime.status())
                    return self.send_error(400)
                if self.path=="/api/receipt-agent":
                    if self.headers.get("X-WaveAcross-Source-Scope")!=scope:
                        return self.send_error(409)
                    try:
                        return self.send_object(receipt_agent.action(data))
                    except PiProfileError as exc:
                        return self.respond(json.dumps({"error":str(exc)},ensure_ascii=False).encode(),"application/json",400)
                if self.path == "/api/source-connections":
                    if not isinstance(data,dict) or set(data)-{"provider","action","chat","cursor","application"}:
                        return self.send_error(400)
                    provider,action=data.get("provider"),data.get("action")
                    if provider not in ("tencent","feishu"):
                        return self.send_error(400)
                    try:
                        with feed.source_locks[provider]:
                            if action=="register":
                                if self.headers.get("X-WaveAcross-Source-Scope")!=scope:return self.send_error(409)
                                connections.register(provider,data.get("application"))
                                return self.send_object({"connections":connections.state()})
                            if provider=="tencent" and action=="start":
                                return self.send_object({"authorizeUrl":connections.start(self.headers.get("Host"))})
                            if provider=="tencent" and action=="cancel":
                                connections.cancel()
                                return self.send_object({"connections":connections.state()})
                            if provider=="feishu" and action=="groups":
                                return self.send_object(connections.feishu_chats(data.get("cursor")))
                            if provider=="tencent" and action=="confirm":
                                connections.confirm()
                            elif provider=="feishu" and action=="verify":
                                connections.feishu_verify(data.get("chat"))
                            elif action=="disconnect":
                                connections.disconnect(provider)
                            else:
                                return self.send_error(400)
                            if connections.managed(provider):
                                feed.apply_grant(provider)
                            feed._refresh(provider)
                        return self.send_object({"connections":connections.state()})
                    except ConnectionProblem as exc:
                        return self.respond(json.dumps({"error":str(exc)},ensure_ascii=False).encode(),"application/json",400)
                if self.path == "/api/intake-candidates":
                    if not isinstance(data, dict) or set(data) != {"seq","action"}:
                        return self.send_error(400)
                    outcome = feed.candidate_action(data["seq"],data["action"])
                    return self.send_object({"outcome":outcome, "feed":feed.snapshot()})
                if self.path=="/api/agent-models":
                    from model_catalog import available_models
                    if actor["kind"]!="person":return self.send_error(403)
                    choices=available_models(data)
                    if self.actor(write=True)!=actor:return self.send_error(403)
                    return self.send_object(choices)
                if self.path in ("/api/agent-test","/api/owner-harness"):
                    if actor["kind"]!="person":
                        return self.send_error(403)
                    pairing=self.path=="/api/owner-harness"
                    if pairing:
                        if self.headers.get("X-WaveAcross-Source-Scope")!=scope:return self.send_error(409)
                        if not isinstance(data,dict) or set(data)!={"key","port","model"}:return self.send_error(400)
                        port=data["port"]
                        if not harness_routes.available_port(port) or port==self.server.server_port:
                            return self.send_object({"ok":False,"error":"port"})
                        conn=PersonalConnection.from_request(dict(provider="harness",key=data["key"],model=data["model"],allow_evidence=False),port,probe=True)
                    else:
                        if not isinstance(data,dict) or set(data)!={"connection"}:return self.send_error(400)
                        conn=self.personal_connection(actor,data["connection"],probe=True)
                    try:
                        probe=conn.answer("测试记录的颜色是什么？请引用该记录。",[{"title":"连接测试","finding":"测试颜色为蓝色。"}])
                        if pairing and probe["refs"]:
                            if self.actor(write=True)!=actor:return self.send_error(403)
                            return self.send_object({"ok":True,"route":harness_routes.remember_owner(port)})
                        status={"ok":True,"engine":conn.provider} if probe["refs"] else {"ok":False,"error":"invalid_answer"}
                    except ProviderError as error:
                        status={"ok":False,"error":error.code}
                    if self.actor(write=True)!=actor:
                        return self.send_error(403)
                    return self.send_object(status)
                if self.path == "/api/ask":
                    if actor["kind"] != "person":
                        return self.send_error(403)
                    if not isinstance(data,dict) or not {"question"}<=set(data)<={"question","context","connection"}:
                        return self.send_error(400)
                    model=conf.get("OM_OLLAMA_MODEL","") if actor["id"]=="local-owner" else ""
                    connection=None
                    if "connection" in data:
                        model=""
                        if data["connection"]!={"provider":"search"}:
                            connection=self.personal_connection(actor,data["connection"])
                    answer=answer_room(self.request_room(actor),data["question"],model,context=data.get("context"),
                                       connection=connection,can_dispatch=lambda: self.actor(write=True)==actor)
                    if self.actor(write=True)!=actor:
                        return self.send_error(403)
                    return self.respond(json.dumps(answer,ensure_ascii=False).encode(),"application/json")
                if self.path == "/api/findings":
                    if actor["id"] != "local-owner":
                        return self.send_error(403)
                    room.save_finding(data,actor["name"])
                    ident = data["topic"]
                elif self.path=="/api/followup":
                    self.request_room(actor).followup(actor,data)
                    ident=data["topic"]
                else:
                    ident = self.request_room(actor).post(actor,data)
            except PermissionError:
                return self.send_error(403)
            except (ValueError,TypeError):
                return self.send_error(400)
            self.respond(json.dumps({"id":ident}).encode(),"application/json")

        def do_GET(self):
            if not self.valid_host():
                return self.send_error(403)
            if self.path=="/api/workspace-instance":
                return self.send_object({"instance":entry.instance,"membershipMode":"local" if standalone else "odoo"})
            if self.path=="/auth/me":
                account=self.browser_member()
                return self.send_object({"name":account["name"] if account else None,"separateJoin":standalone})
            if self.path=="/approve" and not standalone:return self.send_error(410)
            if self.path=="/approve":return self.respond((legacy_assets/"entry.html").read_bytes(),"text/html; charset=utf-8")
            if self.path == "/unlock":
                return self.respond(Path(__file__).with_name("unlock.html").read_bytes(),"text/html; charset=utf-8")
            if self.path == "/finding-detail.js":
                return self.respond((Path(__file__).resolve().parents[1]/"web"/"finding-detail.js").read_bytes(),
                                    "text/javascript; charset=utf-8")
            if self.path == "/member-atlas":
                if not standalone:return self.send_error(403)
                return self.respond(workspace_page(member=True),"text/html; charset=utf-8")
            if self.path == "/official-sources.js":
                return self.respond((Path(__file__).resolve().parents[1]/"web/official-sources.js").read_bytes(),"text/javascript; charset=utf-8")
            if self.path in ("/member-map.js", "/member-account.js", "/member-signin.js"):
                if not standalone:return self.send_error(410)
                return self.respond((legacy_assets/self.path[1:]).read_bytes(), "text/javascript; charset=utf-8")
            if self.path == "/api/session":
                account=self.account()
                if account:
                    return self.send_object({"kind":"account","name":account["name"],"organizations":memberships.groups(account["id"])})
                actor=self.actor()
                if actor and self.headers.get("Authorization"):
                    return self.send_object({"kind":"grant","name":actor["name"],"organizations":[{"id":org_id,"name":organization}]})
                return self.send_error(403)
            route = urlsplit(self.path)
            if route.path == "/oauth/tencent/return":
                # Land on our own site before resuming the Strict administrator cookie.
                return self.respond(b'<meta charset="utf-8"><meta name="referrer" content="no-referrer">'
                                    b'<script>try{if(sessionStorage.getItem("wa.tencent.consent")==="popup"){'
                                    b'sessionStorage.removeItem("wa.tencent.consent");window.close()}}catch{}'
                                    b'if(!window.closed)location.replace("/#connectors/tencent")</script>'
                                    b'<a href="/#connectors/tencent">WaveAcross</a>',"text/html; charset=utf-8")
            if route.path == connections.callback_path:
                query = parse_qs(route.query)
                try:
                    state,=query.get("state",[])
                    code,=query.get("auth_code",[""])
                    host=connections.callback(state,code)
                except (ConnectionProblem,ValueError) as exc:
                    host=getattr(exc,"return_host",None)
                if host not in {f"127.0.0.1:{self.server.server_port}",f"localhost:{self.server.server_port}"}:
                    return self.respond("授权链接已失效。请回到发起授权的电脑，在原浏览器的腾讯会议设置重新连接。".encode(),"text/plain; charset=utf-8",400)
                url="http://"+host+"/oauth/tencent/return"
                page=('<meta charset="utf-8"><meta name="referrer" content="no-referrer">'
                      '<title>返回 WaveAcross</title><script>location.replace('+json.dumps(url)+')</script>'
                      '<a href="'+url+'">返回腾讯会议连接</a><p>如在另一台设备上授权，请回到发起连接的电脑确认账号。</p>')
                return self.respond(page.encode(),"text/html; charset=utf-8")
            if route.path in ("/tour", "/tour.html"):
                params = parse_qs(route.query)
                previous = params.get("from", [""])[0]
                meeting = params.get("meeting", [""])[0]
                if previous == "room":
                    return self.redirect("/room")
                if meeting.isascii() and meeting.isdecimal() and not meeting.startswith("0") and len(meeting) <= 19:
                    return self.redirect("/map?meeting=" + meeting)
                if previous != "map" and not self.headers.get("Authorization") and self.actor():
                    return self.redirect("/#map")
                return self.redirect("/map")
            if route.path == "/" and not self.headers.get("Authorization") and not self.actor():
                if portal:return self.redirect(portal + "/map" + ("?" + urlencode({"org":org_id}) if governed else ""))
                return self.respond((legacy_assets/"entry.html").read_bytes(),"text/html; charset=utf-8")
            if route.path in ("/room","/map"):
                if portal:
                    destination = portal + ("/map" if route.path == "/map" else "/research")
                    params = {}
                    if governed:
                        params["org"] = org_id
                        meeting = parse_qs(route.query).get("meeting", [""])[0]
                        if route.path == "/map" and meeting.isascii() and meeting.isdecimal() and not meeting.startswith("0") and len(meeting) <= 19:
                            params["meeting"] = meeting
                    return self.redirect(destination + ("?" + urlencode(params) if params else ""))
                return self.respond((legacy_assets/"standalone-member.html").read_bytes(),"text/html; charset=utf-8")
            actor = self.actor()
            if not actor:
                return self.send_error(403)
            active_room=self.request_room(actor)
            if self.path == "/api/agent-options":
                if actor["kind"]!="person":
                    return self.send_error(403)
                routes=harness_routes.accessible(actor["id"],active_room.org)
                return self.send_object({"providers":["openai","anthropic"],"harness":bool(routes),"pairLocal":actor["id"]=="local-owner" and not self.headers.get("Authorization"),
                                         "harnesses":[{"id":i,"label":e["label"]} for i,e in routes.items()],
                                         "ollama":actor["id"]=="local-owner" and bool(conf.get("OM_OLLAMA_MODEL"))})
            if route.path in ("/api/member-sources", "/api/member-snapshot"):
                if governed or actor["kind"] != "person":
                    return self.send_error(403)
                if route.path == "/api/member-sources":
                    return self.send_object(coverage_state(feed, conf, org_id, active_room.org))
                name = organization
                if active_room.org != org_id:
                    with active_room.db() as db:
                        group = db.execute("SELECT name FROM member_organizations WHERE org=?", (active_room.org,)).fetchone()
                    if group is None:
                        return self.send_error(403)
                    name = group[0]
                return self.send_object(member_snapshot(active_room, actor, name, "http://" + self.headers["Host"]))
            if route.path == "/api/meetings":
                try:
                    params = parse_qs(route.query)
                    after = int(params.get("after",["0"])[0])
                    limit = int(params.get("limit",["200"])[0])
                    data = MeetingCatalog(active_room,initialize=False).page(actor,after,limit)
                except (ValueError,TypeError):
                    return self.send_error(400)
                return self.respond(json.dumps(data,ensure_ascii=False).encode(),"application/json")
            if route.path == "/api/room":
                try:
                    cursor = parse_qs(route.query).get("after",[None])[0]
                    after = int(cursor) if cursor is not None else None
                    if after is not None and not 0 <= after < 2**63:
                        raise ValueError()
                except ValueError:
                    return self.send_error(400)
                group_name=organization
                if active_room.org!=org_id:
                    with room.db() as db:
                        group_name=db.execute("SELECT name FROM member_organizations WHERE org=?",(active_room.org,)).fetchone()[0]
                payload = json.dumps({"organization":group_name,"items":active_room.read(after)},ensure_ascii=False).encode()
                mime = "application/json"
            elif route.path == "/api/findings":
                payload, mime = json.dumps({"items":active_room.findings()},ensure_ascii=False).encode(),"application/json"
            elif route.path == "/api/finding":
                topic=parse_qs(route.query).get("topic",[""])[0]
                detail=active_room.finding(topic,actor)
                if detail is None: return self.send_error(404)
                payload,mime=json.dumps(detail,ensure_ascii=False).encode(),"application/json"
            elif self.headers.get("Authorization"):
                return self.send_error(403)
            elif route.path=="/api/receipt-agent":
                if self.headers.get("X-WaveAcross-Source-Scope")!=scope:
                    return self.send_error(409)
                try:
                    query=parse_qs(route.query,keep_blank_values=True)
                    if set(query)-{"before","provider"} or any(len(values)!=1 for values in query.values()):
                        return self.send_error(400)
                    return self.send_object(receipt_agent.page(int(query.get("before",["0"])[0]),query.get("provider",[None])[0]))
                except (ValueError,TypeError):
                    return self.send_error(400)
            elif route.path in ("/api/feed","/api/source-connections","/api/intake-candidates","/api/intake-history") and not self.valid_source_scope():
                return self.send_error(409)
            elif self.path == "/api/member-directory":
                if not standalone:
                    return self.send_error(403)
                return self.send_object({"items":memberships.roster()})
            elif route.path == "/":
                payload, mime = workspace_page(), "text/html; charset=utf-8"
            elif self.path == "/api/feed":
                snapshot = feed.snapshot()
                snapshot["sourceConnections"]=connections.state()
                snapshot["wecomArchive"] = wecom_status(conf.get("OM_WECOM_ARCHIVE_DB"), org_id)
                payload, mime = json.dumps(snapshot, ensure_ascii=False).encode(), "application/json"
            elif self.path == "/api/source-connections":
                return self.send_object({"connections":connections.state()})
            elif route.path == "/api/intake-candidates":
                try:
                    return self.send_object(feed.candidate_page(int(parse_qs(route.query).get("before",["0"])[0])))
                except ValueError:
                    return self.send_error(400)
            elif route.path == "/api/intake-history":
                query = parse_qs(route.query)
                provider = query.get("source", [""])[0]
                if provider not in required or not feed.configured(provider):
                    return self.send_error(404)
                try:
                    data = feed.journal.history(provider, query.get("kind", ["receipts"])[0],
                                                int(query.get("before", ["0"])[0]))
                except ValueError:
                    return self.send_error(400)
                return self.send_object(data)
            else:
                return self.send_error(404)
            self.respond(payload,mime)

        def redirect(self, destination):
            self.send_response(302)
            self.send_header("Location", destination)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def respond(self,payload,mime,status=200):
            self.send_response(status)
            for key, value in {"Content-Type": mime, "Content-Length": str(len(payload)), "Cache-Control":"no-store",
                               "Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff", "X-Frame-Options":"SAMEORIGIN" if self.path=="/member-atlas" else "DENY"}.items():
                self.send_header(key, value)
            self.end_headers()
            self.wfile.write(payload)

        def log_message(self, *args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", args.port), Local) as server:
        entry.register(server.server_port)
        if not governed:Thread(target=official.loop,daemon=True).start()
        Thread(target=receipt_agent.loop,daemon=True).start()
        for name in required:
            Thread(target=feed.loop, args=(name,), daemon=True).start()
        address = f"http://127.0.0.1:{server.server_port}"
        launch = address+"/unlock#"+bootstrap
        print("WaveAcross local owner (single-use): "+launch, flush=True)
        print("Member room: "+address+"/room",flush=True)
        if args.open and not args.link:
            webbrowser.open(launch)
        server.serve_forever()


if __name__ == "__main__":
    main()

