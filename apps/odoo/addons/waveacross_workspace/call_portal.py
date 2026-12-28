"""Keep meeting controls on the member portal, with native Discuss in the room."""

import re
from http.client import HTTPException

from odoo import http
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound, ServiceUnavailable

from .portal import PRIVATE, ResearchWorkspace, cards, local_time
from .verification import CITATION_LABELS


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
    def room(self, room_id, enter="", before="0", **kw):
        room, member = self._room(room_id)
        channel = room.channel_id
        inside = bool(
            not room.ended_at
            and enter == "1"
            and member.user_id.partner_id in channel.channel_member_ids.partner_id
        )
        if not re.fullmatch(r"[0-9]{1,10}", before) or int(before) > 2**31:
            raise BadRequest()
        notes, older = room._chat(int(before))
        card = room._card(notes) if not int(before) else {}
        reminder = request.env["waveacross.followup"]._mine(member, calls=room.ids) if room.ended_at else None
        start, end = local_time(room.create_date), local_time(room.ended_at)
        if end and end != start:
            if start[:10] == end[:10] and start[17:] == end[17:]:
                start, end = start[:16], end[11:]
            start += " – " + end
        return request.render(
            "waveacross_workspace.call_room",
            {
                "room": room,
                "meeting_time": start,
                "organization": room.organization_id,
                "inside": inside,
                "notes": notes,
                "older": older,
                "before": int(before),
                "card": card,
                "reminder": reminder,
                "recaps_enabled": room.recap_allowed and bool(room._recap_model()),
                "can_close": member == room.host_id or member.user_id == room.organization_id.owner_id,
                "local_time": local_time,
                "count": len(room._participants()),
            },
            headers=PRIVATE,
        )

    @http.route(
        "/my/waveacross/calls/<int:room_id>/cite/<int:message_id>",
        type="http",
        auth="user",
        methods=["GET", "POST"],
        csrf=True,
        website=True,
        sitemap=False,
    )
    def cite(self, room_id, message_id, after="", **kw):
        room, member = self._room(room_id)
        quote = room._citation(message_id)
        if not quote:
            raise NotFound()
        org = member.organization_id
        try:
            entries = cards(org, after)
        except ServiceUnavailable:
            entries = None
        enabled = entries and len(entries["items"]) > 1 and room._matching_enabled()
        match, notice = None, ""
        if request.httprequest.method == "POST" and entries and entries["items"]:
            if not enabled or kw.get("revision") != quote["revision"]:
                return request.redirect(request.httprequest.path, code=303)
            from answers import related_topic

            try:
                index = related_topic(quote["text"], entries["items"])
                if index is not None:
                    match = entries["items"][index]
                else:
                    notice = "本页没有明显匹配的议题。"
            except (HTTPException, OSError, KeyError, ValueError, TypeError, OverflowError):
                notice = "本地匹配暂时不可用，可以手动选择。"
            # The model can take several seconds. Re-read permissions and originals
            # outside the initial request snapshot before showing any suggestion.
            with request.env.registry.cursor() as cursor:
                fresh = request.env(cr=cursor)
                current = ResearchWorkspace._trusted(request.env.uid, env=fresh, organization_id=org.id)
                if not current:
                    raise NotFound()
                live = room.with_env(fresh).sudo()
                if (
                    not live._matching_enabled()
                    or live._citation(message_id) != quote
                    or cards(current.organization_id, after) != entries
                ):
                    return request.redirect(request.httprequest.path, code=303)
            if match:
                entries["items"].insert(0, entries["items"].pop(index))
        return request.render(
            "waveacross_workspace.cite",
            {
                "room": room,
                "quote": quote,
                "organization": org,
                "entries": entries,
                "labels": CITATION_LABELS,
                "matching": enabled,
                "match": match,
                "notice": notice,
                "local_time": local_time,
            },
            headers=PRIVATE,
            status=200 if entries is not None else 503,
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
        if room.ended_at and action == "recap":
            room.organization_id._lock()
            room.invalidate_recordset()
            member.invalidate_recordset()
            room._require(member, room.organization_id)
            if not room._card(room._chat()[0]).get("ai"):
                room._queue_recap()
        elif room.ended_at and action in {"hour", "day", "week", "clear"}:
            request.env["waveacross.followup"]._set(member, False, action, call=room)
            path += "#followup"
        elif not room.ended_at:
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
                "pending": room.recap_pending,
                "count": len(partners),
                "joined": member.user_id.partner_id in partners,
            },
            headers=PRIVATE,
        )
