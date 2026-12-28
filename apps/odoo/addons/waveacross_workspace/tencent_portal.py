"""Read-only personal previews and explicitly shared organization recordings."""

import time
from urllib.parse import urlencode

from odoo import http
from odoo.exceptions import UserError
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound

from . import tencent
from .portal import PRIVATE, ResearchWorkspace, local_time
from .verification import revision

HEADERS = PRIVATE + [("Referrer-Policy", "no-referrer")]
ROOT = "/my/waveacross/sources/tencent"


def check_current(member, source):
    # Do not display a slow CLI result to a member disconnected during the read.
    with request.env.registry.cursor() as cursor:
        env = request.env(cr=cursor)
        current = ResearchWorkspace._trusted(env.uid, env=env, id=member.id)
        if not current or (source and env["waveacross.source"]._personal_meetings(current).id != source.id):
            raise NotFound()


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
            waiting = not (path / "connected").exists() and not (path / "failed").exists()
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
            "preview": None,
            "notice": None,
            "auth_link": None,
            "local_time": local_time,
            "enabled": model._tencent_enabled(),
        }
        try:
            if action in ("watch", "unwatch", "disconnect") and source:
                if kw.get("binding_id") != str(source.id):
                    raise UserError("连接已变更，请刷新后重试。")
                if action != "disconnect":
                    source._watch(member, action == "watch")
                    return request.redirect(url, code=303)
                member.organization_id._lock()
                source._stop("本人断开腾讯会议")
                request.session.pop(key, None)
                return request.redirect(url, code=303)
            if action == "read" and source:
                through = kw.get("through", "")
                if not through.isdecimal() or len(through) > 10:
                    raise BadRequest()
                unread = request.env["waveacross.recording.alert"]._unread(member)
                unread.filtered(lambda alert: alert.id <= int(through)).write({"title": False})
                return request.redirect("/my/waveacross/workspace?" + urlencode({"org": org}), code=303)
            if not values["enabled"]:
                return request.render("waveacross_workspace.tencent", values, headers=HEADERS)
            if not source:
                if action == "connect":
                    profile, link = tencent.begin_login()
                    request.session[key] = {
                        "source": False,
                        "profile": profile,
                        "link": link,
                        "until": time.time() + 330,
                    }
                    return request.redirect(url, code=303)
                if action == "cancel":
                    request.session.pop(key, None)
                    return request.redirect(url, code=303)
                if state.get("profile"):
                    path = tencent.profile(state["profile"])
                    if (path / "failed").exists():
                        request.session.pop(key, None)
                        raise UserError("腾讯会议授权未完成，请重试。")
                    if action == "finish" and (path / "connected").exists():
                        model._connect_meetings(member, state["profile"])
                        request.session.pop(key, None)
                        return request.redirect(url, code=303)
                    values["auth_link"] = state["link"]
                elif action:
                    raise UserError("请重新授权。")
            else:
                path = tencent.profile(source.account)
                if action in ("preview", "alert"):
                    if action == "alert":
                        alerts = request.env["waveacross.recording.alert"]._unread(member)
                        row = next(
                            (a._record() for a in alerts if str(a.id) == choice and a.source_id == source), None
                        )
                    else:
                        row = next((r for r in state.get("items", []) if revision(r) == choice), None)
                    if not row or row["pending"]:
                        raise UserError("请重新选择可用的录制。")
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
                    item = source._share_minutes(member, row, body)
                    request.session.pop(key, None)
                    return request.redirect(f"/my/waveacross/recordings/{item.id}", code=303)
                elif action in ("", "next"):
                    cursor = state.get("next") if action else ""
                    if action and not cursor:
                        raise UserError("请刷新录制列表。")
                    page = tencent.cli.recordings(path, cursor)
                    check_current(member, source)
                    request.session[key] = {**page, "source": source.id, "until": time.time() + 600}
                    values.update(page=page, revision=revision)
                else:
                    raise BadRequest()
        except UserError as exc:
            values["notice"] = str(exc)
        except (ValueError, OSError):
            values["notice"] = "暂时无法读取腾讯会议，请检查授权或稍后重试。"
        return request.render("waveacross_workspace.tencent", values, headers=HEADERS)

    @http.route(
        "/my/waveacross/recordings/<int:record_id>",
        type="http",
        auth="user",
        website=True,
        methods=["GET", "POST"],
        csrf=True,
        sitemap=False,
    )
    def recording(self, record_id, action="", **kw):
        if not 0 < record_id < 2**31:
            raise NotFound()
        item = request.env["waveacross.source.message"].sudo().browse(record_id).exists()
        if not item or not item.recording_title:
            raise NotFound()
        source = item.source_id
        org = source.organization_id
        member = ResearchWorkspace._trusted(request.env.uid, organization_id=org.id)
        if not member or not source._citation(item.id):
            raise NotFound()
        mine = member == source.membership_id
        reminders = request.env["waveacross.followup"]
        if request.httprequest.method == "POST":
            if action == "withdraw" and (mine or request.env.user == org.owner_id):
                org._lock()
                item._revise(False, item.revision)
                org._log(request.env.user, "撤下腾讯会议纪要", member, str(item.id))
                return request.redirect("/my/waveacross/sources?org=" + org.external_key, code=303)
            try:
                reminders._set(member, False, action, recording=item)
            except UserError:
                raise BadRequest() from None
            return request.redirect(f"/my/waveacross/recordings/{item.id}#followup", code=303)
        return request.render(
            "waveacross_workspace.recording",
            {
                "organization": org,
                "item": item,
                "can_withdraw": mine or request.env.user == org.owner_id,
                "reminder": reminders._mine(member, recordings=item.ids),
                "local_time": local_time,
            },
            headers=HEADERS,
        )
