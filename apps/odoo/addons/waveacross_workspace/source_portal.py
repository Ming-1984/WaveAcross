"""Owner consent and member reads use the existing Odoo session and organization roles."""
from urllib.parse import urlencode

from odoo import fields, http
from odoo.exceptions import UserError
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound

from .portal import PRIVATE, ResearchWorkspace, citation_form, evidence_check, local_time
from .verification import revision
from .telegram import Unavailable, configured_token
from . import feishu_minutes, slack, teams, zoom


def organizations():
    visible = request.env["waveacross.membership"]._readable_organizations()
    managed = request.env["waveacross.organization"].sudo().search([
        ("state", "=", "approved"), ("owner_id", "=", request.env.uid)])
    return visible, managed, (visible | managed).sorted("name")


class SourcePortal(http.Controller):
    @http.route("/my/waveacross/sources/cite/<int:message_id>", type="http", auth="user", website=True,
                methods=["GET", "POST"], csrf=True, sitemap=False)
    def cite(self, message_id, after="", **kw):
        if not 0 < message_id < 2**31:
            raise NotFound()
        item = request.env["waveacross.source.message"].sudo().browse(message_id).exists()
        if not item:
            raise NotFound()
        origin = item.source_id
        member = ResearchWorkspace._trusted(request.env.uid, organization_id=origin.organization_id.id)
        if not member:
            raise NotFound()
        passage = request.httprequest.args.get("passage", "")
        if passage:
            feishu_minutes.reviewed_passage(message_id, passage)
        return citation_form(origin, member, message_id, after, kw.get("revision"), source_message=item, passage=passage)

    @http.route("/my/waveacross/sources", type="http", auth="user", website=True, methods=["GET", "POST"], csrf=True, sitemap=False)
    def sources(self, org="", before="0", cursor="", **kw):
        visible, managed, groups = organizations()
        selected = groups.filtered(lambda row: row.external_key == org) if org else groups[:1]
        if org and not selected:
            raise NotFound()
        if not before.isdecimal() or len(before) > 10 or int(before) > 2**31:
            raise BadRequest()
        model = request.env["waveacross.source"]
        owner = bool(selected and selected in managed)
        sources = model._current(selected).filtered(lambda r: not r.membership_id) if owner else model.browse()
        picker = None
        if request.httprequest.method == "POST":
            if not owner:
                raise NotFound()
            try:
                picker = model._feishu_groups(selected, cursor)
            except UserError as exc:
                request.session["wa_source_notice"] = str(exc)
        messages = request.env["waveacross.source.message"]
        can_read = bool(selected and selected in visible)
        personal = {}
        if can_read:
            member = ResearchWorkspace._trusted(request.env.uid, organization_id=selected.id)
            personal = {row.provider: row for row in model._personal_meeting_connections(
                member, ("tencent", "zoom", "teams", "meet"))}
            domain = messages._shared_domain(model._visible(selected))
            if int(before):
                domain.append(("id", "<", int(before)))
            messages = messages.sudo().search(domain, order="id desc", limit=31)
        page = messages[:30]
        suggestions = messages._suggestions(selected, viewer=member, messages=page) if page else {}
        # Bound the check to the same visible slice. Later arrivals must not
        # interrupt someone reading a citation or managing a connection.
        scope = [request.env.uid, selected.id, owner] if can_read else []
        stamp = revision([*scope, [
            (item.id, item.edit_number, item.recording_title, bool(item.feishu_parent_key), item.source_id._group_name(),
             suggestions.get(item.id, {}).get("title")) for item in page
        ]]) if can_read else None
        fragment = request.httprequest.method == "GET" and "X-WaveAcross-Evidence" in request.httprequest.headers
        if fragment:
            if not can_read:
                raise NotFound()
            # Only an initially empty first page can grow in place. Readers
            # already inspecting records keep their pinned, versioned slice.
            if not page or int(before) or request.httprequest.headers["X-WaveAcross-Evidence"] != revision([*scope, []]):
                return evidence_check(stamp)
        slack_enabled = bool(not fragment and owner and slack.binding(selected))
        directory = slack_enabled and request.env["waveacross.slack.directory"]._current(selected)
        connected = set(sources.filtered(lambda r: r.provider == "slack").mapped("channel"))
        # Platform names are public. Read site configuration only for authorized members.
        meetings = [
            ("tencent", "腾讯会议", "云录制纪要与元宝笔记", can_read and model._tencent_enabled()),
            ("zoom", "Zoom", "我主持的会议与 AI 摘要", can_read and bool(zoom.config(request.env))),
            ("teams", "Microsoft Teams", "日历会议与转写摘录", can_read and bool(teams.config(request.env))),
            ("meet", "Google Meet", "我的会议与转写摘录", can_read and model._meet_enabled()),
        ]
        template = "shared_records" if fragment else "sources"
        return request.render("waveacross_workspace." + template, {
            "before": int(before),
            "slack_enabled": slack_enabled, "slack_directory": directory,
            "slack_groups": [c for c in directory._groups() if c["channel"] not in connected] if directory else [],
            "organization": selected if can_read else False, "selected": selected, "groups": groups,
            "matching": request.env["ir.config_parameter"].sudo().get_bool("waveacross.topic_matching"),
            "minute_links": {item.id: feishu_minutes.minute_keys(item.body) for item in page if item.source_id.provider == "feishu"}
                            if can_read and feishu_minutes.redirect_uri(request.env, selected) else {},
            "meetings": meetings, "personal": personal, "now": fields.Datetime.now(),
            "has_meetings": bool(personal) or any(enabled for _, _, _, enabled in meetings),
            "can_read": can_read, "owner": owner, "configured": bool(configured_token()),
            "feishu_enabled": bool(owner and model._feishu_app(selected)), "picker": picker,
            "pending": sources.filtered(lambda row: row.state in ("waiting", "ready"))[:1],
            "active": sources.filtered(lambda row: row.state == "active"),
            "automatic": bool(owner and request.env["waveacross.publication"].sudo()._owns(selected)),
            "suggestions": suggestions, "list_stamp": stamp,
            "messages": page, "more": len(messages) > 30, "local_time": local_time,
            "notice": None if fragment else request.session.pop("wa_source_notice", None),
        }, headers=PRIVATE + [("Referrer-Policy", "no-referrer")])

    @http.route("/my/waveacross/sources/status", type="http", auth="user", methods=["GET"], sitemap=False)
    def status(self, org, source, **kw):
        _, managed, _ = organizations()
        selected = managed.filtered(lambda row: row.external_key == org)
        if not selected:
            raise NotFound()
        rows = request.env["waveacross.source"]._current(selected)
        row = rows.filtered(lambda item: str(item.id) == source)
        return request.make_json_response({"waiting": bool(row and row.state == "waiting"),
                                           "problem": row.problem if row else False}, headers=PRIVATE)

    @http.route("/my/waveacross/sources/change", type="http", auth="user", methods=["POST"], csrf=True, sitemap=False)
    def change(self, org, action, source="", message="", **kw):
        visible, managed, _ = organizations()
        selected = managed.filtered(lambda row: row.external_key == org)
        if not selected:
            raise NotFound()
        model = request.env["waveacross.source"]
        try:
            with request.env.cr.savepoint():
                if action == "connect_feishu":
                    if not kw.get("choice"):
                        raise BadRequest()
                    model._feishu_groups(selected, kw.get("cursor", ""), kw["choice"], threads=kw.get("threads") == "yes")
                elif action == "connect_slack":
                    model._connect_slack(selected, kw.get("choice"), recover=kw.get("recover") == "yes")
                elif action == "begin":
                    model._begin(selected)
                else:
                    record = model._current(selected).filtered(lambda row: str(row.id) == source)
                    if not record or record.membership_id:
                        raise NotFound()
                    if action in ("slack_recover", "slack_live"):
                        record._set_slack_recovery(action == "slack_recover")
                    elif action in ("feishu_threads", "feishu_threads_stop"):
                        record._set_feishu_threads(action == "feishu_threads")
                    elif action == "approve":
                        record._approve()
                    elif action in ("disconnect", "withdraw", "allow_matching", "auto_matching", "disable_matching"):
                        selected._lock()
                        model._require_owner(selected)
                        if action == "disconnect":
                            record._stop("负责人取消")
                        elif action in ("allow_matching", "auto_matching", "disable_matching"):
                            if record not in model._visible(selected):
                                raise NotFound()
                            allow = action != "disable_matching"
                            automatic = action == "auto_matching"
                            if automatic and not request.env["waveacross.publication"].sudo()._owns(selected):
                                raise BadRequest()
                            if allow and not request.env["ir.config_parameter"].sudo().get_bool("waveacross.topic_matching"):
                                raise BadRequest()
                            record._set_matching(allow, automatic)
                            selected._log(request.env.user, "自动匹配新群消息" if automatic else
                                          "仅允许手动匹配" if allow else "停用群消息匹配议题", note=record.name)
                        else:
                            if selected not in visible or record not in model._visible(selected):
                                raise NotFound()
                            item = request.env["waveacross.source.message"].sudo().search([
                                ("source_id", "=", record.id), ("id", "=", int(message))], limit=1)
                            if not item:
                                raise NotFound()
                            item._revise(False, item.revision)
                            selected._log(request.env.user, "撤下共享消息", note=str(item.id))
                    else:
                        raise BadRequest()
        except (UserError, Unavailable) as exc:
            request.session["wa_source_notice"] = str(exc)
        except (ValueError, OverflowError):
            raise BadRequest() from None
        return request.redirect("/my/waveacross/sources?" + urlencode({"org": org}), code=303)
