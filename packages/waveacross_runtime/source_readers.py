"""Read-only meeting and group APIs. No room state, background jobs or UI."""
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
import http.client
import json
import secrets
import time
from urllib.parse import quote, urlencode


class SourceError(Exception):
    def __init__(self, message, http_status=None, provider_code=None):
        super().__init__(message)
        self.http_status = http_status
        self.provider_code = provider_code

    def denied(self, provider):
        return (self.http_status in (401, 403)
                or provider == "feishu" and self.provider_code in (230002, 230006, 230013, 230027, 230073)
                or provider == "tencent" and self.provider_code in (9042, 500014))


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


def tencent_scope(conf):
    """Keep pinned installations' original scope digest. Discovery has a distinct shape."""
    user = conf.get("OM_TENCENT_OPEN_ID")
    if not user:
        return ()
    if conf.get("OM_TENCENT_MEETING_ID"):
        return (user, conf["OM_TENCENT_MEETING_ID"])
    if conf.get("OM_TENCENT_DISCOVERY") == "user-recordings":
        return (user, "user-recordings", 1)
    return ()


def scope_key(org, provider, identity):
    if not identity or not all(identity):
        return ""
    return sha256(json.dumps([org, provider, *identity], ensure_ascii=False).encode()).hexdigest()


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
                    unavailable[fid] = "denied" if exc.denied("tencent") else "retry"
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


def feishu_receipt(mid, created, text, deleted=False):
    return receipt("feishu", mid, created, text, name="研究群消息 · "+mid[-8:],
                   locator="飞书原消息 · "+mid, deleted=deleted)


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
    row = feishu_receipt(mid, m["create_time"], text, deleted)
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


def feishu_auth(request, app_id, secret):
    auth = request("open.feishu.cn", "/open-apis/auth/v3/tenant_access_token/internal",
                   body={"app_id": app_id, "app_secret": secret})
    token = auth.get("tenant_access_token") if isinstance(auth, dict) else None
    if not isinstance(token, str) or not token.strip():
        raise SourceError("飞书未返回有效的应用凭据")
    return auth


def feishu_page(token, resource, params, cursor=None):
    """Read a single IM page. Do not advance the caller's watermark on malformed responses."""
    if cursor:
        params = {**params, "page_token": cursor}
    data = api("open.feishu.cn", "/open-apis/im/v1/" + resource, params=params,
               headers={"Authorization": "Bearer " + token})["data"]
    items = data.get("items", [])
    if not isinstance(items, list) or not all(isinstance(item, dict) for item in items):
        raise SourceError("飞书返回了无效的列表")
    if not data.get("has_more"):
        return items, None
    following = data.get("page_token")
    if not isinstance(following, str) or not following or following == cursor:
        raise SourceError("飞书未返回有效分页游标")
    return items, following


def feishu_message(token, chat, mid):
    data = api("open.feishu.cn", "/open-apis/im/v1/messages/" + quote(mid, safe=""),
               headers={"Authorization": "Bearer " + token})["data"]
    return next((item for item in data["items"]
                 if item.get("message_id") == mid and item.get("chat_id") == chat), None)


def feishu_messages(token, chat, start, end, cursor=None):
    params = dict(container_id_type="chat", container_id=chat, start_time=start, end_time=end,
                  sort_type="ByCreateTimeAsc", page_size=50)
    return feishu_page(token, "messages", params, cursor)


def feishu(conf, token_cache, *, now=None, unavailable=None):
    now = int(time.time()) if now is None else now
    if token_cache.get("expires", 0) <= now:
        auth = feishu_auth(api, conf["OM_FEISHU_APP_ID"], conf["OM_FEISHU_APP_SECRET"])
        token_cache.update(token=auth["tenant_access_token"], expires=now+max(1, int(auth["expire"])-120))
    chat = conf["OM_FEISHU_CHAT_ID"]
    cursor = None
    events, skipped, embedded = [], Counter(), Counter()
    if unavailable is None:
        unavailable = {}
    visited_tokens = set()
    while True:
        items, cursor = feishu_messages(token_cache["token"], chat, now-86400, now, cursor)
        for m in items:
            if m.get("chat_id", chat) != chat:
                continue
            row = feishu_event(m, skipped, embedded, unavailable)
            if row:
                events.append(row)
        if not cursor:
            detail = f"{len(events)} 条正文或撤回，近 24 小时 · 普通群话题仅读取根消息"
            for label, counts in (("未读取正文", skipped), ("仅提取文字的富文本内含", embedded)):
                if counts:
                    detail += " · " + label + "：" + "、".join(f"{kind} {count} 条" for kind, count in sorted(counts.items()))
            return events, detail
        if cursor in visited_tokens:
            raise SourceError("飞书未返回有效分页游标")
        visited_tokens.add(cursor)
