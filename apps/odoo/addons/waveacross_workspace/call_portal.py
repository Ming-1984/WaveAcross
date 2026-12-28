"""Keep meeting controls on the member portal, with native Discuss in the room."""

from odoo import http
from odoo.http import request
from odoo.tools import html2plaintext
from werkzeug.exceptions import BadRequest, NotFound

from .portal import PRIVATE, ResearchWorkspace, local_time


class CallPortal(http.Controller):
    @staticmethod
    def _room(room_id):
        room = request.env["waveacross.call"].sudo().browse(room_id).exists()
        if not room:
            raise NotFound()
        member = ResearchWorkspace._trusted(request.env.uid, organization_id=room.organization_id.id)
        if not member:
            raise NotFound()
        return room, member

    @http.route("/my/waveacross/calls", type="http", auth="user", methods=["POST"], csrf=True, sitemap=False)
    def create(self, org, title="", **kw):
        member = ResearchWorkspace._trusted(request.env.uid, **{"organization_id.external_key": org})
        if not member:
            raise NotFound()
        room = request.env["waveacross.call"]._start_room(member, title.strip() or "即时会议")
        return request.redirect(f"/my/waveacross/calls/{room.id}?enter=1", code=303)

    @http.route(
        "/my/waveacross/calls/<int:room_id>",
        type="http",
        auth="user",
        methods=["GET"],
        website=True,
        sitemap=False,
    )
    def room(self, room_id, enter="", **kw):
        room, member = self._room(room_id)
        channel = room.channel_id
        inside = bool(
            not room.ended_at
            and enter == "1"
            and member.user_id.partner_id in channel.channel_member_ids.partner_id
        )
        # Only organization members see the shared meeting record. Never publish RTC metadata or system posts.
        notes = []
        if room.ended_at:
            comments = (
                request.env["mail.message"]
                .sudo()
                .search(
                    [
                        ("model", "=", "discuss.channel"),
                        ("res_id", "=", channel.id),
                        ("message_type", "=", "comment"),
                        ("is_internal", "=", False),
                    ],
                    limit=30,
                    order="id desc",
                )
            )
            notes = [(local_time(m.date), html2plaintext(m.body)) for m in reversed(comments) if m.body]
        return request.render(
            "waveacross_workspace.call_room",
            {
                "room": room,
                "organization": room.organization_id,
                "inside": inside,
                "notes": notes,
                "can_close": member == room.host_id or member.user_id == room.organization_id.owner_id,
                "local_time": local_time,
                "count": len(room._participants()),
            },
            headers=PRIVATE,
        )

    @http.route(
        "/my/waveacross/calls/<int:room_id>/action",
        type="http",
        auth="user",
        methods=["POST"],
        csrf=True,
        sitemap=False,
    )
    def action(self, room_id, action, **kw):
        room, member = self._room(room_id)
        path = f"/my/waveacross/calls/{room.id}"
        if not room.ended_at:
            if action == "join":
                room._admit(member)
                path += "?enter=1"
            elif action == "end":
                room._end(member)
            elif action == "area":
                try:
                    room._share_area(member, int(kw["x"]), int(kw["y"]))
                except (KeyError, ValueError):
                    raise BadRequest() from None
                return request.make_json_response({"ok": True}, headers=PRIVATE)
            else:
                raise BadRequest()
        return request.redirect(path, code=303)

    @http.route(
        "/my/waveacross/calls/<int:room_id>/status", type="http", auth="user", methods=["GET"], sitemap=False
    )
    def status(self, room_id, **kw):
        room, member = self._room(room_id)
        partners = room._participants()
        return request.make_json_response(
            {
                "ended": bool(room.ended_at),
                "count": len(partners),
                "joined": member.user_id.partner_id in partners,
            },
            headers=PRIVATE,
        )
