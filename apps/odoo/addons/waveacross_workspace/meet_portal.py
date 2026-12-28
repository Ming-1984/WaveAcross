"""Private Meet transcript review in the existing member workspace."""

import secrets
import time
from http.client import HTTPException
from urllib.parse import urlencode

from odoo import http
from odoo.exceptions import RedirectWarning, UserError
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound

from .meet import CALLBACK, ROOT, SCOPE, SERVICE, MeetReader, excerpt
from .portal import ResearchWorkspace, local_time
from .recap import select_messages
from .recordings import HEADERS, check_current
from .verification import revision


def back(member, notice=""):
    if notice:
        request.session["wa_meet_notice"] = notice
    return request.redirect(ROOT + "?" + urlencode({"org": member.organization_id.external_key}), code=303)


class MeetPortal(http.Controller):
    @http.route(CALLBACK, type="http", auth="user", methods=["GET"], sitemap=False)
    def callback(self, state="", code="", error="", **kw):
        pending = request.session.get("wa_meet_consent") or {}
        if (not state or pending.get("until", 0) <= time.time() or pending.get("uid") != request.env.uid
                or not secrets.compare_digest(pending["nonce"].encode(), state.encode())):
            raise BadRequest()
        request.session.pop("wa_meet_consent", None)
        member = ResearchWorkspace._trusted(request.env.uid, id=pending["member"])
        if not member:
            raise NotFound()
        model = request.env["waveacross.source"]
        google = request.env["google.service"]
        if error or not code:
            return back(member, "未授权 Google Meet。")
        if (not model._meet_enabled() or model._personal_meetings(member, "meet")
                or pending["client"] != google._get_client_id(SERVICE) or pending["uri"] != model._meet_redirect()):
            return back(member, "连接已变更，请重新授权。")
        try:
            access, refresh, _ = google._get_google_tokens(code, SERVICE, pending["uri"])
            # Check granted access before binding this account to the membership.
            MeetReader(access).conferences()
            check_current(member, None)
            model._connect_meet(member, refresh)
        except (ValueError, OSError, UserError, RedirectWarning):
            return back(member, "未能连接。请检查 Meet 读取权限和离线授权。")
        return back(member)

    @http.route(ROOT, type="http", auth="user", website=True, methods=["GET", "POST"], csrf=True, sitemap=False)
    def meet(self, org, action="", choice="", **kw):
        member = ResearchWorkspace._trusted(request.env.uid, **{"organization_id.external_key": org})
        if not member or not member.organization_id.owner_id.active:
            raise NotFound()
        if action and request.httprequest.method != "POST":
            raise BadRequest()
        model = request.env["waveacross.source"]
        source = model._personal_meetings(member, "meet")
        enabled = model._meet_enabled()
        key = f"wa_meet_{member.id}"
        saved = request.session.get(key) or {}
        if saved.get("until", 0) <= time.time() or saved.get("source") != source.id:
            saved = {}
        values = {
            "selected": member.organization_id, "organization": member.organization_id,
            "source": source, "enabled": enabled, "local_time": local_time,
            "page": None, "notes": None, "suggested": [], "ai": False,
            "notice": request.session.pop("wa_meet_notice", None),
        }
        if action in ("watch", "unwatch", "disconnect") and source:
            if kw.get("binding_id") != str(source.id):
                return back(member, "连接已变更，请刷新。")
            if action != "disconnect":
                if action == "watch" and not enabled:
                    return back(member, "站点尚未启用 Google Meet。")
                try:
                    source._watch(member, action == "watch")
                except UserError as exc:
                    return back(member, str(exc))
                return back(member)
            member.organization_id._lock()
            source._stop("本人断开 Google Meet")
            request.session.pop(key, None)
            return back(member)
        if action == "connect" and enabled and not source:
            google = request.env["google.service"]
            nonce = secrets.token_urlsafe(32)
            uri = model._meet_redirect()
            request.session["wa_meet_consent"] = {
                "nonce": nonce, "until": time.time() + 600, "member": member.id, "uid": request.env.uid,
                "client": google._get_client_id(SERVICE), "uri": uri,
            }
            url = google._get_authorize_uri(SERVICE, SCOPE, uri, state=nonce, access_type="offline")
            return request.redirect(url + "&prompt=consent", local=False, code=303)
        if source and enabled:
            try:
                if action in ("", "next"):
                    if action and not saved.get("next"):
                        return back(member, "请重新选择会议。")
                    page = source._meet_reader().conferences(saved["next"] if action else "")
                    check_current(member, source)
                    request.session[key] = {**page, "source": source.id, "until": time.time() + 600}
                    values.update(page=page, revision=revision)
                elif action in ("preview", "alert", "suggest", "share"):
                    if action == "alert":
                        alert = request.env["waveacross.recording.alert"]._choice(member, source, choice)
                        row = alert._record() if alert else None
                    elif action == "preview":
                        row = next((r for r in saved.get("items", []) if revision(r) == choice and r["end"]), None)
                    else:
                        row = saved.get("row") if saved.get("digest") == choice else None
                    if not row:
                        return back(member, "预览已失效，请重新选择会议。")
                    notes = source._meet_reader().transcript(row)
                    check_current(member, source)
                    if not notes:
                        return back(member, "没有可读取的转写。会议可能未开启转写，或记录已过期。")
                    digest = revision([source.id, row, notes])
                    if action in ("preview", "alert"):
                        source._mark_opened(row)
                    elif digest != choice:
                        return back(member, "转写已变化，请重新预览。")
                    request.session[key] = {"row": row, "source": source.id, "digest": digest, "until": time.time() + 600}
                    ai = request.env["waveacross.call"]._recap_model()
                    values.update(notes=notes, row=row, choice=digest, ai=bool(ai))
                    if action == "share":
                        selected = set(request.httprequest.form.getlist("quote"))
                        quotes = [note for i, note in enumerate(notes) if str(i) in selected]
                        if not 1 <= len(quotes) <= 3 or len(selected) != len(quotes):
                            raise UserError("请选择 1 至 3 段原话。")
                        item = source._share_minutes(member, row, excerpt(quotes))
                        item.meet_entries = [note["id"] for note in quotes]
                        request.session.pop(key, None)
                        return request.redirect(f"/my/waveacross/recordings/{item.id}", code=303)
                    if action == "suggest" and ai:
                        try:
                            picks = select_messages(ai, notes[-30:])
                            values["suggested"] = [*picks["points"], picks["follow"]]
                        except (OSError, HTTPException, ValueError, TypeError, KeyError):
                            values["notice"] = "本机模型暂时不可用，仍可手动选择原话。"
                        check_current(member, source)
                else:
                    raise BadRequest()
            except UserError as exc:
                values["notice"] = str(exc)
            except (ValueError, OSError):
                values["notice"] = "未能完整读取 Google Meet。请稍后重试，或断开后重新授权。"
        return request.render("waveacross_workspace.meet", values, headers=HEADERS)
