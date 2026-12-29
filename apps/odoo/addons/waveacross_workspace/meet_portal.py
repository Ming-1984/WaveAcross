"""Private meeting previews. Only explicitly selected excerpts are shared."""

import secrets
import time
from http.client import HTTPException
from urllib.parse import urlencode

from odoo import http
from odoo.exceptions import RedirectWarning, UserError
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound

from . import zoom
from .meet import CALLBACK, ROOT, SCOPE, SERVICE, MeetReader, excerpt
from .portal import ResearchWorkspace, local_time
from .recap import select_messages
from .recordings import HEADERS, check_current
from .verification import revision


def back(member, notice="", *, root=ROOT):
    if notice:
        request.session[root + "_notice"] = notice
    return request.redirect(root + "?" + urlencode({"org": member.organization_id.external_key}), code=303)


class MeetPortal(http.Controller):
    def _pending(self, key, state):
        pending = request.session.get(key) or {}
        if (not state or pending.get("until", 0) <= time.time() or pending.get("uid") != request.env.uid
                or not secrets.compare_digest(pending["nonce"].encode(), state.encode())):
            raise BadRequest()
        request.session.pop(key, None)
        member = ResearchWorkspace._trusted(request.env.uid, id=pending["member"])
        if not member:
            raise NotFound()
        return member, pending

    @http.route(CALLBACK, type="http", auth="user", methods=["GET"], sitemap=False)
    def callback(self, state="", code="", error="", **kw):
        member, pending = self._pending("wa_meet_consent", state)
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

    @http.route(zoom.CALLBACK, type="http", auth="user", methods=["GET"], sitemap=False)
    def zoom_callback(self, state="", code="", error="", **kw):
        member, pending = self._pending("wa_zoom_consent", state)
        settings = zoom.config(request.env)
        model = request.env["waveacross.source"]
        if (error or not code or not settings or settings[0] != pending["client"] or settings[2] != pending["uri"]
                or model._personal_meetings(member, "zoom")):
            return back(member, "未完成 Zoom 授权。", root=zoom.ROOT)
        try:
            data = dict(grant_type="authorization_code", code=code, redirect_uri=pending["uri"])
            if pending.get("verifier"):
                data["code_verifier"] = pending["verifier"]
            tokens = zoom.exchange(settings, **data)
            zoom.ZoomReader(tokens["access"]).conferences()
            check_current(member, None)
            model._connect_zoom(member, settings, tokens)
        except (ValueError, OSError, UserError):
            return back(member, "连接失败，请检查 Zoom 会议摘要权限和套餐。", root=zoom.ROOT)
        return back(member, root=zoom.ROOT)

    @http.route(zoom.ROOT, type="http", auth="user", website=True, methods=["GET", "POST"], csrf=True, sitemap=False)
    def zoom_meetings(self, org, action="", choice="", **kw):
        return self._meetings("zoom", org, action, choice, kw)

    @http.route(ROOT, type="http", auth="user", website=True, methods=["GET", "POST"], csrf=True, sitemap=False)
    def meet(self, org, action="", choice="", **kw):
        return self._meetings("meet", org, action, choice, kw)

    def _meetings(self, provider, org, action, choice, kw):
        is_zoom = provider == "zoom"
        root = zoom.ROOT if is_zoom else ROOT
        label = "Zoom" if is_zoom else "Google Meet"
        kind = "摘要" if is_zoom else "转写"
        settings = zoom.config(request.env) if is_zoom else None
        member = ResearchWorkspace._trusted(request.env.uid, **{"organization_id.external_key": org})
        if not member or not member.organization_id.owner_id.active:
            raise NotFound()
        if action and request.httprequest.method != "POST":
            raise BadRequest()
        model = request.env["waveacross.source"]
        source = model._personal_meetings(member, provider)
        enabled = bool(settings) if is_zoom else model._meet_enabled()
        grant = settings and request.env["waveacross.zoom.grant"]._current(settings[0])
        reader = source._zoom_reader if is_zoom else source._meet_reader

        def redirect(message=""):
            return back(member, message, root=root)

        key = f"wa_{provider}_{member.id}"
        saved = request.session.get(key) or {}
        if saved.get("until", 0) <= time.time() or saved.get("source") != source.id:
            saved = {}
        values = {
            "selected": member.organization_id, "organization": member.organization_id,
            "zoom": is_zoom, "linked": bool(grant), "label": label, "kind": kind,
            "source": source, "enabled": enabled, "local_time": local_time,
            "page": None, "notes": None, "suggested": [], "ai": False,
            "notice": request.session.pop(root + "_notice", None),
        }
        if action in ("watch", "unwatch", "disconnect") and source:
            if kw.get("binding_id") != str(source.id):
                return redirect("连接已变更，请刷新。")
            if action != "disconnect":
                if action == "watch" and not enabled:
                    return redirect(f"站点尚未启用 {label}。")
                try:
                    source._watch(member, action == "watch")
                except UserError as exc:
                    return redirect(str(exc))
                return redirect()
            member.organization_id._lock()
            source._stop("本人断开 " + label)
            request.session.pop(key, None)
            return redirect()
        if action == "connect" and enabled and not source:
            nonce = secrets.token_urlsafe(32)
            if is_zoom:
                if grant:
                    try:
                        model._connect_zoom(member, settings)
                    except UserError as exc:
                        return redirect(str(exc))
                    return redirect()
                pending = {"nonce": nonce, "until": time.time() + 600, "member": member.id, "uid": request.env.uid}
                url = zoom.authorize(settings, pending)
                request.session["wa_zoom_consent"] = pending
                return request.redirect(url, local=False, code=303)
            google = request.env["google.service"]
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
                        return redirect("请重新选择会议。")
                    page = reader().conferences(saved["next"] if action else "")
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
                        return redirect("预览已失效，请重新选择会议。")
                    notes = reader().transcript(row)
                    check_current(member, source)
                    if not notes:
                        return redirect(f"没有可读取的{kind}。")
                    digest = revision([source.id, row, notes])
                    if action in ("preview", "alert"):
                        source._mark_opened(row)
                    elif digest != choice:
                        return redirect(f"{kind}已变化，请重新预览。")
                    request.session[key] = {"row": row, "source": source.id, "digest": digest, "until": time.time() + 600}
                    ai = request.env["waveacross.call"]._recap_model()
                    values.update(notes=notes, row=row, choice=digest, ai=bool(ai))
                    if action == "share":
                        selected = set(request.httprequest.form.getlist("quote"))
                        quotes = [note for i, note in enumerate(notes) if str(i) in selected]
                        if not 1 <= len(quotes) <= 3 or len(selected) != len(quotes):
                            raise UserError("请选择 1 至 3 段内容。")
                        item = source._share_minutes(member, row, excerpt(quotes))
                        item.meet_entries = [note["id"] for note in quotes]
                        request.session.pop(key, None)
                        return request.redirect(f"/my/waveacross/recordings/{item.id}", code=303)
                    if action == "suggest" and ai:
                        try:
                            picks = select_messages(ai, notes[-30:])
                            values["suggested"] = [*picks["points"], picks["follow"]]
                        except (OSError, HTTPException, ValueError, TypeError, KeyError):
                            values["notice"] = "本机模型暂时不可用，仍可手动选择。"
                        check_current(member, source)
                else:
                    raise BadRequest()
            except UserError as exc:
                values["notice"] = str(exc)
            except (ValueError, OSError):
                values["notice"] = f"未能完整读取 {label}。请稍后重试，或断开后重新授权。"
        return request.render("waveacross_workspace.meet", values, headers=HEADERS)
