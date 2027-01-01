"""Read-only personal previews and explicitly shared organization recordings."""

import time
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode

from odoo import fields, http
from odoo.exceptions import UserError
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound

from . import tencent
from .portal import ResearchWorkspace, local_time
from .recordings import HEADERS, RateLimited, check_current
from .verification import revision

ROOT = "/my/waveacross/sources/tencent"


class TencentPortal(http.Controller):
    @http.route(ROOT + "/status", type="http", auth="user", methods=["GET"], sitemap=False)
    def status(self, org, **kw):
        member = ResearchWorkspace._trusted(request.env.uid, **{"organization_id.external_key": org})
        if not member:
            raise NotFound()
        pending = request.session.get(f"wa_tmeet_{member.id}") or {}
        waiting = False
        if pending.get("profile") and pending["until"] > time.time():
            path = tencent.profile(pending["profile"])
            waiting = not any((path / marker).exists() for marker in ("connected", "failed", "cancelled"))
        return request.make_json_response({"waiting": waiting}, headers=HEADERS)

    @http.route(ROOT, type="http", auth="user", website=True, methods=["GET", "POST"], csrf=True, sitemap=False)
    def connect(self, org, action="", choice="", **kw):
        member = ResearchWorkspace._trusted(request.env.uid, **{"organization_id.external_key": org})
        if not member:
            raise NotFound()
        model = request.env["waveacross.source"]
        source = model._personal_meetings(member)
        url = ROOT + "?" + urlencode({"org": org})
        key = f"wa_tmeet_{member.id}"
        state = request.session.get(key) or {}
        if state.get("until", 0) <= time.time() or state.get("source") != source.id:
            state = {}
        if request.httprequest.method != "POST" and action:
            raise BadRequest()
        values = {
            "selected": member.organization_id,
            "organization": member.organization_id,
            "source": source,
            "page": None,
            "notes": False,
            "history": None,
            "preview": None,
            "notice": None,
            "read_paused": False,
            "auth_link": None,
            "local_time": local_time,
            "enabled": model._tencent_enabled(),
            "ai": bool(request.env["waveacross.call"]._recap_model()), "recap": True,
        }
        try:
            if action in ("watch", "unwatch", "watch_notes", "unwatch_notes", "disconnect") and source:
                if kw.get("binding_id") != str(source.id):
                    raise UserError("连接已变更，请刷新后重试。")
                if action in ("watch_notes", "unwatch_notes"):
                    source._watch_notes(member, action == "watch_notes")
                    return request.redirect(url, code=303)
                if action != "disconnect":
                    source._watch(member, action == "watch", tencent_notes=kw.get("include_notes") == "yes")
                    return request.redirect(url, code=303)
                member.organization_id._lock()
                source._stop("本人断开腾讯会议")
                request.session.pop(key, None)
                return request.redirect(url, code=303)
            if action == "read" and source:
                through = kw.get("through", "")
                if not through.isdecimal() or len(through) > 10:
                    raise BadRequest()
                # Forms open before the unified inbox only refer to Tencent.
                request.env["waveacross.recording.alert"]._unread(
                    member, [("source_id", "=", source.id), ("id", "<=", min(int(through), 2**31 - 1))]
                )._mark_read()
                return request.redirect("/my/waveacross/workspace?" + urlencode({"org": org}), code=303)
            if not values["enabled"]:
                return request.render("waveacross_workspace.tencent", values, headers=HEADERS)
            if not source:
                if action == "connect":
                    if state.get("profile"):
                        return request.redirect(url, code=303)
                    profile, link = tencent.begin_login()
                    request.session[key] = {
                        "source": False,
                        "profile": profile,
                        "link": link,
                        "until": time.time() + 330,
                    }
                    return request.redirect(url, code=303)
                if state.get("profile"):
                    # An older tab cannot cancel or finish a later attempt.
                    attempt = revision(state["profile"])
                    if action in ("cancel", "finish") and kw.get("attempt") != attempt:
                        return request.redirect(url, code=303)
                    path = tencent.profile(state["profile"])
                    if action == "cancel":
                        (path / "cancelled").touch()
                        request.session.pop(key, None)
                        return request.redirect(url, code=303)
                    if (path / "failed").exists() or (path / "cancelled").exists():
                        request.session.pop(key, None)
                        raise UserError("腾讯会议授权未完成，请重试。")
                    if action == "finish" and (path / "connected").exists():
                        model._connect_meetings(member, state["profile"])
                        request.session.pop(key, None)
                        return request.redirect(url, code=303)
                    values.update(auth_link=state["link"], attempt=attempt)
                elif action:
                    raise UserError("请重新授权。")
            else:
                if source.read_after and source.read_after > fields.Datetime.now():
                    raise UserError("腾讯会议今日 CLI 使用次数已达上限。下次尝试时间为 " + local_time(source.read_after))
                path = tencent.profile(source.account)
                if action in ("preview", "history_preview", "alert"):
                    if action == "alert":
                        alert = request.env["waveacross.recording.alert"]._choice(member, source, choice)
                        row = alert._record() if alert else None
                    else:
                        items = state.get("history_items" if action == "history_preview" else "items", [])
                        row = next((r for r in items if revision(r) == choice), None)
                    if not row or row["pending"]:
                        raise UserError("请重新选择可预览的纪要或笔记。")
                    details = tencent.cli.preview(path, row["id"])
                    check_current(member, source)
                    source._mark_opened(row)
                    digest = revision([source.id, row, details["minute"]])
                    request.session[key] = {
                        "source": source.id,
                        "record": row,
                        "digest": digest,
                        "until": time.time() + 600,
                    }
                    values["preview"] = {**details, **row, "digest": digest}
                elif action == "share":
                    row = state.get("record")
                    if not row or not row["at"] or state.get("digest") != choice:
                        raise UserError("预览已失效，请重新选择。")
                    body = tencent.cli.minutes(path, row["id"])["minute"]
                    check_current(member, source)
                    if revision([source.id, row, body]) != choice:
                        request.session.pop(key, None)
                        raise UserError("纪要有更新，请重新预览。")
                    item = source._share_minutes(member, row, body, recap=kw.get("recap") == "yes")
                    request.session.pop(key, None)
                    return request.redirect(f"/my/waveacross/recordings/{item.id}", code=303)
                elif action in ("history", "history_next"):
                    cursor = state.get("history_cursor") if action == "history_next" else ""
                    if action == "history_next" and not cursor:
                        raise UserError("请重新查看已结束的会议。")
                    history = tencent.cli.ended_meetings(path, cursor)
                    check_current(member, source)
                    records = [record for meeting in history["items"] for record in meeting["records"]]
                    request.session[key] = {**state, "source": source.id, "history_cursor": history["next"],
                                            "history_items": records,
                                            "until": state.get("until", time.time() + 600)}
                    values.update(history=history, revision=revision)
                elif action in ("", "next", "notes", "notes_next"):
                    notes = action in ("notes", "notes_next")
                    following = action in ("next", "notes_next")
                    cursor = state.get("next") if following else ""
                    window = state.get("note_window") if following else None
                    if following and (not cursor or bool(window) != notes):
                        raise UserError("请重新打开列表。")
                    if notes:
                        if not following:
                            end = datetime.now(UTC)
                            start = end - timedelta(days=30)
                            window = [dt.isoformat(timespec="seconds") for dt in (start, end)]
                        page = tencent.cli.notes(path, window, cursor)
                    else:
                        page = tencent.cli.recordings(path, cursor)
                    check_current(member, source)
                    request.session[key] = {**page, "source": source.id, "note_window": window, "until": time.time() + 600}
                    values.update(page=page, notes=notes, revision=revision)
                else:
                    raise BadRequest()
        except RateLimited as exc:
            check_current(member, source)
            source._defer_reads(exc.delay)
            values["notice"] = "腾讯会议今日 CLI 使用次数已达上限。下次尝试时间为 " + local_time(source.read_after)
        except UserError as exc:
            values["notice"] = str(exc)
        except (ValueError, OSError):
            values["notice"] = "暂时无法读取腾讯会议，请检查授权或稍后重试。"
        values["read_paused"] = bool(source and source.read_after and source.read_after > fields.Datetime.now())
        return request.render("waveacross_workspace.tencent", values, headers=HEADERS)
