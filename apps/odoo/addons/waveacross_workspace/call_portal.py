"""Keep meeting controls on the member portal, with native Discuss in the room."""

import re

from odoo import http
from odoo.exceptions import UserError
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound

from .portal import PRIVATE, ResearchWorkspace, citation_form, discussion_card, local_time, meeting_page, reminder_anchor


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
    def create(self, org, title="", topic="", version="", **kw):
        member = ResearchWorkspace._trusted(request.env.uid, **{"organization_id.external_key": org})
        if not member:
            raise NotFound()
        if topic and not re.fullmatch(r"[1-9][0-9]{0,8}", version):
            raise BadRequest()
        if topic and not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", topic):
            raise BadRequest()
        try:
            room = request.env["waveacross.call"]._start_room(
                member, title.strip() or "即时会议", topic=topic, version=int(version) if topic else 0)
        except UserError as exc:
            if not topic:
                raise
            request.session["waveacross_call_notice"] = str(exc)
            return request.redirect(f"/my/waveacross/meetings?org={member.organization_id.external_key}", code=303)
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
        discussion = discussion_card(room, member) if not inside else None
        notes, older = room._chat(int(before), history=True)
        card = room._card(notes) if not int(before) else {}
        reminder = request.env["waveacross.followup"]._mine(member, calls=room.ids) if room.ended_at else None
        start, end = local_time(room.create_date), local_time(room.ended_at)
        if end and end != start:
            if start[:10] == end[:10] and start[17:] == end[17:]:
                start, end = start[:16], end[11:]
            start += " – " + end
        values = {
            "room": room, "discussion": discussion, "meeting_time": start,
            "organization": room.organization_id, "inside": inside, "notes": notes,
            "older": older, "before": int(before), "card": card, "reminder": reminder,
            "recaps_enabled": room.recap_allowed and bool(room._recap_model()),
            "can_close": member == room.host_id or member.user_id == room.organization_id.owner_id,
            "local_time": local_time,
        }
        if not room.ended_at:
            values.update(count=len(room._participants()), live_stamp=None)
            return request.render("waveacross_workspace.call_room", values, headers=PRIVATE)
        ledger = request.env["waveacross.publication"]
        values["published_topic"] = ledger._published_from_meeting(member, room=room) if not discussion else None
        if card.get("ai") and not discussion and not values["published_topic"]:
            values["first_form"] = ledger._proposal(member, room=room)
        else:
            values["first_form"] = None
        values["request_rows"] = []
        if not int(before) and values["recaps_enabled"] and room.recap_refs:
            shared = [note for note in notes if note["text"]]
            values["request_rows"] = request.env["waveacross.followup"]._review(
                member, room._request_rows(shared), calls=room.ids,
            )
        # Group the selected request and its responses once. Keep the signed
        # model picks intact for publication, reminders and live revalidation.
        grouped = {line["id"] for entry in values["request_rows"] for line in [entry, *entry["answers"]]}
        values["summary_quotes"] = [
            row for row in [*card.get("points", []), card.get("follow")] if row and row["id"] not in grouped
        ]
        values.update(pending=card.get("pending"), retrying=card.get("retrying"))
        scope = ["call", member.id, room.id, room.name, room.host_id.user_id.name,
                 room.organization_id.name, int(before), older, notes, discussion and discussion["href"],
                 values["published_topic"]]
        return meeting_page("call_room", "call_card", scope, values)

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
        return citation_form(room, member, message_id, after, kw.get("revision"))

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
            on_map = kw.get("response") == "json"
            if on_map:
                if kw.get("org") != room.organization_id.external_key:
                    raise NotFound()
                if action != "clear" and kw.get("version"):
                    current = room._map_card(preview=True)
                    if not current or current["version"] != kw["version"]:
                        return request.make_json_response({"changed": True}, status=409, headers=PRIVATE)
            reminders = request.env["waveacross.followup"]
            key = kw.get("request_key", "all")
            try:
                reminders._set(member, False, action, call=room, request_key=key)
            except UserError:
                if "request_key" in kw:
                    return request.make_response("请求已更新，请重新查看。", status=409, headers=PRIVATE)
                raise
            if on_map:
                return request.make_json_response({"saved": True}, headers=PRIVATE)
            path += reminder_anchor(key)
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
                "retrying": bool(room.recap_retry_at),
                "count": len(partners),
                "joined": member.user_id.partner_id in partners,
            },
            headers=PRIVATE,
        )
