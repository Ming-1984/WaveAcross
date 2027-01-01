"""Private meeting previews. Only explicitly selected excerpts are shared."""

import secrets
import time
from http.client import HTTPException
from urllib.parse import urlencode

from odoo import http
from odoo.exceptions import RedirectWarning, UserError
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound

from . import teams, zoom
from .meet import CALLBACK, ROOT, SCOPE, SERVICE, MeetReader, excerpt
from .portal import ResearchWorkspace, local_time
from .recap import select_messages
from .recordings import HEADERS, ConsentExpired, RateLimited, check_current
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

    @http.route(teams.CALLBACK, type="http", auth="user", methods=["GET"], sitemap=False)
    def teams_callback(self, state="", code="", error="", **kw):
        member, pending = self._pending("wa_teams_consent", state)
        settings = teams.config(request.env)
        model = request.env["waveacross.source"]
        if (error or not code or not settings or settings[0] != pending["client"] or settings[2] != pending["uri"]
                or model._personal_meetings(member, "teams")):
            return back(member, "未完成 Teams 授权。", root=teams.ROOT)
        try:
            cache = teams.exchange(settings, pending["flow"], state, code)
            check_current(member, None)
            model._connect_teams(member, settings, cache)
        except (ValueError, OSError, UserError):
            return back(member, "连接失败，请检查工作或学校账号和 Teams 转写授权。", root=teams.ROOT)
        return back(member, root=teams.ROOT)

    @http.route(teams.ROOT, type="http", auth="user", website=True, methods=["GET", "POST"], csrf=True, sitemap=False)
    def teams_meetings(self, org, action="", choice="", **kw):
        return self._meetings("teams", org, action, choice, kw)

    @http.route(zoom.ROOT, type="http", auth="user", website=True, methods=["GET", "POST"], csrf=True, sitemap=False)
    def zoom_meetings(self, org, action="", choice="", **kw):
        return self._meetings("zoom", org, action, choice, kw)

    @http.route(ROOT, type="http", auth="user", website=True, methods=["GET", "POST"], csrf=True, sitemap=False)
    def meet(self, org, action="", choice="", **kw):
        return self._meetings("meet", org, action, choice, kw)

    def _meetings(self, provider, org, action, choice, kw):
        is_zoom = provider == "zoom"
        vendor = {"teams": teams, "zoom": zoom}.get(provider)
        root = vendor.ROOT if vendor else ROOT
        label = {"teams": "Microsoft Teams", "zoom": "Zoom", "meet": "Google Meet"}[provider]
        kind = "摘要" if is_zoom else "转写"
        settings = vendor.config(request.env) if vendor else None
        member = ResearchWorkspace._trusted(request.env.uid, **{"organization_id.external_key": org})
        if not member or not member.organization_id.owner_id.active:
            raise NotFound()
        if action and request.httprequest.method != "POST":
            raise BadRequest()
        model = request.env["waveacross.source"]
        source = model._personal_meetings(member, provider)
        enabled = bool(settings) if vendor else model._meet_enabled()
        grant = is_zoom and settings and request.env["waveacross.zoom.grant"]._current(settings[0])
        reader = source._meeting_reader

        def redirect(message=""):
            return back(member, message, root=root)

        key = f"wa_{provider}_{member.id}"
        saved = request.session.get(key) or {}
        if saved.get("until", 0) <= time.time() or saved.get("source") != source.id:
            saved = {}
        values = {
            "selected": member.organization_id, "organization": member.organization_id,
            "zoom": is_zoom, "teams": provider == "teams", "linked": bool(grant), "label": label, "kind": kind,
            "source": source, "enabled": enabled, "local_time": local_time,
            "page": None, "notes": None, "suggested": [], "ai": False, "paused": False, "empty_meeting": None,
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
            if vendor:
                if grant:
                    try:
                        model._connect_zoom(member, settings)
                    except UserError as exc:
                        return redirect(str(exc))
                    return redirect()
                pending = {"nonce": nonce, "until": time.time() + 600, "member": member.id, "uid": request.env.uid}
                try:
                    url = vendor.authorize(settings, pending)
                except (OSError, ValueError):
                    return redirect(f"暂时无法联系 {label}，请稍后重试。")
                request.session[f"wa_{provider}_consent"] = pending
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
                    client = reader()
                    notes = client.transcript(row)
                    if provider == "teams":
                        row = dict(row, venues=client.venues)
                        values["include_venues"] = action in ("preview", "alert") or kw.get("with_venues") == "yes"
                    check_current(member, source)
                    if not notes:
                        values["notice"] = {
                            "zoom": "这场会议暂无可读取的 AI 摘要。请向主持人确认是否已生成摘要。",
                            "teams": "这场 Teams 会议暂无可读取的转写。请向组织者确认是否开启并完成转写。",
                            "meet": "这场 Google Meet 会议暂无可读取的转写。请确认会议已开启转写，并等待处理完成。",
                        }[provider]
                        values["empty_meeting"] = row
                        return request.render("waveacross_workspace.meet", values, headers=HEADERS)
                    digest = revision([source.id, row, notes])
                    if action in ("preview", "alert"):
                        source._mark_opened(row)
                    elif digest != choice:
                        return redirect(f"{kind}已变化，请重新预览。")
                    request.session[key] = {"row": row, "source": source.id, "digest": digest, "until": time.time() + 600}
                    ai = request.env["waveacross.call"]._recap_model()
                    recap = action in ("preview", "alert") or kw.get("recap") == "yes"
                    values.update(notes=notes, row=row, choice=digest, ai=bool(ai), recap=recap)
                    if action == "share":
                        selected = set(request.httprequest.form.getlist("quote"))
                        quotes = [note for i, note in enumerate(notes) if str(i) in selected]
                        if not 1 <= len(quotes) <= 3 or len(selected) != len(quotes):
                            raise UserError("请选择 1 至 3 段内容。")
                        if provider == "teams" and not values["include_venues"]:
                            row = dict(row, venues=[])
                        item = source._share_minutes(member, row, excerpt(quotes), recap=recap)
                        item.meet_entries = [note["id"] for note in quotes]
                        request.session.pop(key, None)
                        return request.redirect(f"/my/waveacross/recordings/{item.id}", code=303)
                    if action == "suggest" and ai:
                        try:
                            picks = select_messages(ai, notes[-30:])
                            values["suggested"] = [i for i in (*picks["points"], picks["follow"]) if i is not None]
                            if not values["suggested"]:
                                values["notice"] = "未找到明确的要点或待办，可手动选择原文。"
                        except (OSError, HTTPException, ValueError, TypeError, KeyError):
                            values["notice"] = "本机模型暂时不可用，仍可手动选择。"
                        check_current(member, source)
                else:
                    raise BadRequest()
            except ConsentExpired:
                source._stop("个人授权已失效")
                request.session.pop(key, None)
                return redirect("授权已失效，请重新连接。")
            except RateLimited as exc:
                source._defer_reads(exc.delay)
                values["paused"] = True
                values["notice"] = f"{label} 暂时限制了读取频率。下次可尝试读取 · {local_time(source.read_after)}"
            except FileNotFoundError:
                values["notice"] = f"这条 {label} 记录已不可用，请返回会议列表。"
            except PermissionError:
                values["notice"] = f"当前账号无法读取这项 {label} 资料，请确认账号、会议权限及组织策略。"
            except UserError as exc:
                values["notice"] = str(exc)
            except (ValueError, OSError):
                values["notice"] = f"未能完整读取 {label}，请稍后重试。"
        return request.render("waveacross_workspace.meet", values, headers=HEADERS)
