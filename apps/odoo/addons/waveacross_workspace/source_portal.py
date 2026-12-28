"""Owner consent and member reads use the existing Odoo session and organization roles."""
from urllib.parse import urlencode

from odoo import http
from odoo.exceptions import UserError
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound

from .portal import PRIVATE, local_time
from .telegram import Unavailable, configured_token


def organizations():
    visible = request.env["waveacross.membership"]._readable_organizations()
    managed = request.env["waveacross.organization"].sudo().search([
        ("state", "=", "approved"), ("owner_id", "=", request.env.uid)])
    return visible, managed, (visible | managed).sorted("name")


class SourcePortal(http.Controller):
    @http.route("/my/waveacross/sources", type="http", auth="user", website=True, methods=["GET"], sitemap=False)
    def sources(self, org="", before="0", **kw):
        visible, managed, groups = organizations()
        selected = groups.filtered(lambda row: row.external_key == org) if org else groups[:1]
        if org and not selected:
            raise NotFound()
        if not before.isdecimal() or len(before) > 10 or int(before) >= 2**31:
            raise BadRequest()
        model = request.env["waveacross.source"]
        owner = bool(selected and selected in managed)
        sources = model._current(selected) if owner else model.browse()
        messages = request.env["waveacross.source.message"]
        can_read = bool(selected and selected in visible)
        if can_read:
            domain = [("source_id", "in", model._visible(selected).ids), ("withdrawn", "=", False)]
            if int(before):
                domain.append(("id", "<", int(before)))
            messages = messages.sudo().search(domain, order="id desc", limit=31)
        return request.render("waveacross_workspace.sources", {
            "organization": selected if can_read else False, "selected": selected, "groups": groups,
            "can_read": can_read, "owner": owner, "configured": bool(configured_token()),
            "pending": sources.filtered(lambda row: row.state in ("waiting", "ready"))[:1],
            "active": sources.filtered(lambda row: row.state == "active"),
            "messages": messages[:30], "more": len(messages) > 30, "local_time": local_time,
            "notice": request.session.pop("wa_source_notice", None),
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
                if action == "begin":
                    model._begin(selected)
                else:
                    record = model._current(selected).filtered(lambda row: str(row.id) == source)
                    if not record:
                        raise NotFound()
                    if action == "approve":
                        record._approve()
                    elif action in ("disconnect", "withdraw"):
                        selected._lock()
                        model._require_owner(selected)
                        if action == "disconnect":
                            record._stop("负责人取消")
                        else:
                            if selected not in visible or record not in model._visible(selected):
                                raise NotFound()
                            item = request.env["waveacross.source.message"].sudo().search([
                                ("source_id", "=", record.id), ("id", "=", int(message))], limit=1)
                            if not item:
                                raise NotFound()
                            item.write({"withdrawn": True, "body": False})
                            record._messages_changed()
                            selected._log(request.env.user, "撤下共享消息", note=str(item.id))
                    else:
                        raise BadRequest()
        except (UserError, Unavailable) as exc:
            request.session["wa_source_notice"] = str(exc)
        except (ValueError, OverflowError):
            raise BadRequest() from None
        return request.redirect("/my/waveacross/sources?" + urlencode({"org": org}), code=303)
