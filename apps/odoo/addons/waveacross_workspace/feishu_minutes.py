"""Read a group-shared Feishu Minute with the visiting member's Feishu identity."""
import json
import re
import secrets
import time
from urllib.parse import urlencode, urlsplit

import requests
from odoo import http
from odoo.http import request
from odoo.tools.misc import hmac as odoo_hmac
from werkzeug.exceptions import BadRequest, Gone, NotFound

from .portal import ResearchWorkspace
from .recordings import HEADERS, pkce_challenge
from .verification import revision


ROOT = "/my/waveacross/sources/feishu/minutes"
CALLBACK = ROOT + "/callback"
SCOPE = "minutes:minutes.transcript:export"
SESSION = "wa_feishu_minute"
VIEWS = "wa_feishu_minute_views"
LINK = re.compile(r"https?://[^\s<>，。；、（）]+", re.IGNORECASE)


class MinuteProcessing(Exception):
    pass


def minute_keys(body):
    keys = {}
    for link in LINK.findall(body or ""):
        try:
            url = urlsplit(link.rstrip(").,;!]"))
        except ValueError:
            continue
        if url.scheme == "https" and re.fullmatch(r"(?:[a-z0-9-]+\.)?feishu\.cn", url.netloc, re.I):
            match = re.fullmatch(r"/minutes/([A-Za-z0-9]{16,64})/?", url.path)
            if match:
                keys[match[1]] = None
    return list(keys)


def redirect_uri(env, org):
    params = env["ir.config_parameter"].sudo()
    if not params.get_bool("waveacross.feishu_minutes." + org.external_key):
        return ""
    url = urlsplit(params.get_str("web.base.url") or "")
    if not url.hostname or url.username or url.password:
        return ""
    if url.scheme == "https" or (url.scheme == "http" and url.hostname in ("127.0.0.1", "localhost")):
        return f"{url.scheme}://{url.netloc}" + CALLBACK
    return ""


def context(env, message_id, minute):
    if not 0 < message_id < 2**31:
        raise NotFound()
    message = env["waveacross.source.message"].sudo().browse(message_id).exists()
    source = message.source_id
    org = source.organization_id
    if not message or source.provider != "feishu" or not ResearchWorkspace._trusted(env.uid, env=env, organization_id=org.id):
        raise NotFound()
    if source not in source._visible(org) or message.withdrawn or minute not in minute_keys(message.body):
        raise NotFound()
    app = source._authorized_feishu_app()
    uri = redirect_uri(env, org)
    if not app or not uri:
        raise NotFound()
    stamp = revision([message.id, message.edit_number, message.body, source.id, org.id, app["binding"], app["id"], uri])
    return app, uri, stamp, message, org


def read_transcript(app, uri, code, verifier, minute):
    response = requests.post("https://accounts.feishu.cn/oauth/v3/token", data={
        "grant_type": "authorization_code", "client_id": app["id"], "client_secret": app["secret"],
        "redirect_uri": uri, "code": code, "code_verifier": verifier, "scope": SCOPE,
    }, timeout=8, allow_redirects=False)
    if response.status_code == 429:
        raise BlockingIOError()
    if response.status_code in (400, 401, 403):
        raise PermissionError()
    if response.status_code != 200:
        raise OSError()
    grant = response.json()
    if not isinstance(grant, dict) or not isinstance(grant.get("access_token"), str) or not grant["access_token"]:
        raise PermissionError()
    endpoint = f"https://open.feishu.cn/open-apis/minutes/v1/minutes/{minute}/transcript"
    with requests.get(endpoint, params={"file_format": "txt", "need_timestamp": "true", "need_speaker": "true"},
                      headers={"Authorization": "Bearer " + grant["access_token"], "Content-Type": "application/json; charset=utf-8"},
                      timeout=8, stream=True, allow_redirects=False) as response:
        if response.status_code in (401, 403):
            raise PermissionError()
        if response.status_code == 404:
            raise FileNotFoundError()
        if response.status_code == 429:
            raise BlockingIOError()
        if response.status_code == 400:
            detail = json.loads(next(response.iter_content(8192), b"{}"))
            if isinstance(detail, dict):
                if detail.get("code") == 2091003:
                    raise MinuteProcessing()
                if detail.get("code") == 2091004:
                    raise FileNotFoundError()
            raise ValueError()
        mime = response.headers.get("Content-Type", "").partition(";")[0].strip().lower()
        if response.status_code != 200 or mime not in ("text/plain", "application/octet-stream"):
            raise ValueError()
        body = bytearray()
        started = time.monotonic()
        for chunk in response.iter_content(65536):
            if len(body) + len(chunk) > 2 * 1024 * 1024 or time.monotonic() - started > 20:
                raise ValueError()
            body.extend(chunk)
        return body.decode("utf-8-sig").strip()


def remember_view(message, minute, stamp, signature="", count=0):
    now = time.time()
    views = [v for v in request.session.get(VIEWS, []) if v["until"] > now
             and v["uid"] == request.env.uid and (v["message"], v["minute"]) != (message, minute)]
    if signature:
        views.append(dict(uid=request.env.uid, message=message, minute=minute, stamp=stamp,
                          signature=signature, count=count, until=now + 900))
    request.session[VIEWS] = views[-12:]


def reviewed_passage(message_id, ref):
    """Resolve a recent personal preview. Only its canonical link can leave the session."""
    if not re.fullmatch(r"[a-f0-9]{64}\.[1-9][0-9]{0,2}", ref):
        raise BadRequest()
    signature, number = ref.split(".")
    for view in request.session.get(VIEWS, []):
        if (view["uid"] == request.env.uid and view["message"] == message_id and view["until"] > time.time()
                and signature == view["signature"] and int(number) <= view["count"]):
            minute = view["minute"]
            if context(request.env, message_id, minute)[2] == view["stamp"]:
                return f"{ROOT}/{message_id}/passage/{minute}/{ref}"
    raise Gone("请用自己的飞书账号重新打开妙记，再选择要关联的段落。")


class FeishuMinutesPortal(http.Controller):
    @http.route(ROOT + "/<int:message_id>/passage/<string:minute>/<string:ref>", type="http",
                auth="user", website=True, methods=["GET"], sitemap=False)
    def passage(self, message_id, minute, ref):
        if not re.fullmatch(r"[a-f0-9]{64}\.[1-9][0-9]{0,2}", ref):
            raise NotFound()
        _, _, _, _, org = context(request.env, message_id, minute)
        return request.render("waveacross_workspace.open_feishu_passage", {
            "organization": org, "action": f"{ROOT}/{message_id}", "minute": minute, "ref": ref,
        }, headers=HEADERS)

    @http.route(ROOT + "/<int:message_id>", type="http", auth="user", methods=["POST"], csrf=True, sitemap=False)
    def start(self, message_id, minute="", ref="", **kw):
        app, uri, stamp, _, _ = context(request.env, message_id, minute)
        if ref and not re.fullmatch(r"[a-f0-9]{64}\.[1-9][0-9]{0,2}", ref):
            raise BadRequest()
        state, verifier = secrets.token_urlsafe(32), secrets.token_urlsafe(48)
        request.session[SESSION] = dict(uid=request.env.uid, state=state, verifier=verifier, minute=minute,
                                        message=message_id, stamp=stamp, ref=ref, until=time.time() + 600)
        params = dict(client_id=app["id"], redirect_uri=uri, response_type="code", scope=SCOPE, state=state,
                      code_challenge=pkce_challenge(verifier), code_challenge_method="S256")
        return request.redirect("https://accounts.feishu.cn/open-apis/authen/v1/authorize?" + urlencode(params),
                                local=False, code=303)

    @http.route(CALLBACK, type="http", auth="user", website=True, methods=["GET"], sitemap=False)
    def finish(self, state="", code="", error="", **kw):
        pending = request.session.get(SESSION) or {}
        if (pending.get("uid") != request.env.uid or pending.get("until", 0) <= time.time() or
                not state or not secrets.compare_digest(pending["state"].encode(), state.encode())):
            raise BadRequest()
        request.session.pop(SESSION, None)
        args = pending["message"], pending["minute"]
        app, uri, stamp, message, org = context(request.env, *args)
        if stamp != pending["stamp"]:
            raise NotFound()
        text, notice = "", "未获得飞书授权。"
        if code and not error:
            try:
                text = read_transcript(app, uri, code, pending["verifier"], pending["minute"])
                notice = "" if text else "这份妙记暂无逐字稿。"
            except PermissionError:
                notice = "当前飞书账号无法导出这份妙记。请检查文件权限和应用授权。"
            except BlockingIOError:
                notice = "飞书暂时限制了读取频率，请稍后再试。"
            except MinuteProcessing:
                notice = "飞书正在生成逐字稿，请稍后再打开这条消息。"
            except FileNotFoundError:
                notice = "这份妙记已在飞书移除。"
            except (ValueError, OSError):
                notice = "未能完整读取逐字稿，请稍后重试。"
        with request.env.registry.cursor() as cursor:
            if context(request.env(cr=cursor), *args)[2] != stamp:
                raise NotFound()
        passages, selected, link_prefix, signature = [], 0, "", ""
        if text:
            lines = text.splitlines(keepends=True)
            # Keep long transcripts readable without creating thousands of links.
            step = (len(lines) + 99) // 100
            passages = ["".join(lines[i:i + step]) for i in range(0, len(lines), step)]
            signature = odoo_hmac(request.env(su=True), "wa-feishu-passage", revision([stamp, pending["minute"], text]))
            link_prefix = f"{ROOT}/{message.id}/passage/{pending['minute']}/{signature}."
            if pending.get("ref"):
                expected, index = pending["ref"].split(".")
                if secrets.compare_digest(expected, signature) and 1 <= int(index) <= len(passages):
                    selected = int(index)
                else:
                    notice = "原文或分享消息已变化，旧定位已失效。请在当前逐字稿中重新核对。"
        remember_view(message.id, pending["minute"], stamp, signature, len(passages))
        return request.render("waveacross_workspace.feishu_minute", {
            "signature": signature,
            "passages": passages, "selected_passage": selected, "link_prefix": link_prefix,
            "notice": notice, "organization": org,
            "cite_message": f"/my/waveacross/sources/cite/{message.id}",
            "back": "/my/waveacross/sources?" + urlencode({"org": org.external_key, "before": message.id + 1})
                    + f"#message-{message.id}",
        }, headers=HEADERS)
