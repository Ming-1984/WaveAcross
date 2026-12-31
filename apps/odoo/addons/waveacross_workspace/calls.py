"""Organization meeting lifecycle. Discuss owns the media, chat and RTC presence."""

from datetime import timedelta

from odoo import api, fields, models
from odoo.addons.waveacross_governance.models.governance import checked_text
from odoo.exceptions import AccessError, UserError

# Only the portal's explicit join action provisions a Discuss member.
_JOIN = object()


class Call(models.Model):
    _name = "waveacross.call"
    _description = "组织通话"
    _order = "id desc"

    host_id = fields.Many2one("waveacross.membership", required=True, ondelete="restrict")
    organization_id = fields.Many2one(related="host_id.organization_id", store=True, index=True)
    channel_id = fields.Many2one("discuss.channel", required=True, ondelete="restrict")
    name = fields.Char(required=True)
    # Only explicit organization-wide meetings have a public agenda. Contact
    # invitations keep their own two-party association on waveacross.contact.
    agenda_id = fields.Many2one("waveacross.publication", index="btree_not_null", ondelete="restrict")
    ended_at = fields.Datetime(index=True)
    areas = fields.Json(default=list)
    _room = models.Constraint("UNIQUE(channel_id)", "该频道已关联会议。")
    _one_host = models.UniqueIndex("(host_id) WHERE ended_at IS NULL", "请先结束正在主持的会议。")

    @api.model
    def _require(self, member, org):
        member.ensure_one()
        if (
            member.user_id != self.env.user
            or not self.env.user.active
            or member.organization_id != org
            or member.state != "trusted"
            or member.kind != "internal"
            or org.state != "approved"
        ):
            raise AccessError("仅本组织正式成员可使用会议。")

    @api.model
    def _start_room(self, member, title, *, topic="", version=0):
        org = member.organization_id
        org._lock()
        member.invalidate_recordset()
        self._require(member, org)
        existing = self.sudo().search([("host_id", "=", member.id), ("ended_at", "=", False)], limit=1)
        agenda = self.env["waveacross.publication"].sudo()
        if topic:
            agenda = agenda.search([
                ("organization_id", "=", org.id), ("topic", "=", topic), ("version", "=", version),
                ("current", "=", True), ("withdrawn", "=", False),
            ], limit=1)
            if not org.native_meetings or not agenda:
                raise UserError("议题已变化，请刷新后重试。")
            # Keep the meeting title independent of the retractable publication.
            title = "议题讨论"
        if existing:
            if topic and existing.agenda_id != agenda:
                raise UserError("请先结束正在主持的会议。")
            return existing
        name = checked_text(title, "会议名称", 100)
        channel = (
            self.env["discuss.channel"]
            .sudo()
            ._create_group(self.env.user, default_display_mode="video_full_screen", name=name)
        )
        room = self.sudo().create(
            {
                "host_id": member.id,
                "agenda_id": agenda.id,
                "channel_id": channel.id,
                "name": name,
                "recap_allowed": bool(self._recap_model()),
            }
        )
        org._refresh_maps()
        org._log(self.env.user, "发起站内会议", member, str(room.id))
        return room

    def _discussion_origin(self, member):
        """An explicit agenda is shared. Only the two parties can follow an accepted invitation."""
        self.ensure_one()
        self._require(member, self.organization_id)
        agenda = self.agenda_id
        if agenda:
            return agenda if agenda.organization_id == self.organization_id and not agenda.withdrawn else None
        return self.env["waveacross.contact"]._visible(member, call=self, limit=1)

    def _authorize(self, member):
        self.ensure_one()
        org = self.organization_id
        org._lock()
        self.invalidate_recordset()
        member.invalidate_recordset()
        self._require(member, org)
        if self.ended_at:
            raise UserError("这场会议已结束。")

    def _admit(self, member):
        self._authorize(member)
        partner = member.user_id.partner_id
        if partner not in self.channel_id.channel_member_ids.partner_id:
            self.env["discuss.channel.member"].sudo().with_context(wa_join=_JOIN).create(
                {"channel_id": self.channel_id.id, "partner_id": partner.id}
            )
            self.organization_id._log(self.env.user, "进入站内会议", member, str(self.id))

    def _participants(self):
        return self.channel_id.rtc_session_ids.partner_id

    def _share_area(self, member, x, y):
        self._authorize(member)
        session = self.channel_id.rtc_session_ids.filtered(lambda r: r.partner_id == member.user_id.partner_id)
        if not session or session[0].wa_located:
            return
        if not (0 <= x <= 3600 and 0 <= y <= 1800):
            raise UserError("无法识别该地区。")
        session[0].wa_located = True
        point = [x, y]
        if point not in (self.areas or []):
            self.areas = [*(self.areas or []), point]

    def _finish(self, reason):
        for room in self.filtered(lambda r: not r.ended_at):
            # Native unlink broadcasts session-ended events and closes call history.
            room.channel_id.channel_member_ids.unlink()
            room.ended_at = fields.Datetime.now()
            room._queue_recap()
            room.organization_id._refresh_maps()
            room.organization_id._log(self.env.user, "结束站内会议", room.host_id, f"{room.id} · {reason}")

    def _end(self, member):
        self._authorize(member)
        if self.host_id != member and self.organization_id.owner_id != self.env.user:
            raise AccessError("仅主持人或本组织负责人可以结束会议。")
        self._finish("手动结束")

    @api.model
    def _active_for(self, org):
        return self.sudo().search([("organization_id", "=", org.id), ("ended_at", "=", False)])

    @api.model
    def _history(self, org, before, size, *, include_active=False):
        domain = [("organization_id", "=", org.id)]
        if not include_active:
            domain.append(("ended_at", "!=", False))
        if before:
            domain.append(("id", "<", before))
        rooms = self.sudo().search(domain, order="id desc", limit=size + 1)
        return rooms[:size], rooms[size - 1].id if len(rooms) > size else None

    @api.model
    def _agenda_links(self, org, items):
        # Callers supply only current, readable topics, not invitation metadata.
        topics = {item["topic"]: item for item in items}
        if not org.native_meetings or not topics:
            return
        rooms = self.sudo().search([
            ("organization_id", "=", org.id), ("agenda_id.organization_id", "=", org.id),
            ("agenda_id.topic", "in", list(topics)),
        ])
        for room in rooms:
            topics[room.agenda_id.topic].setdefault("discussions", []).append(room.id)

    @api.model
    def _weekly(self, member, topic, start, until):
        # Use the same membership and live source checks as the map. Never join
        # by name, include unrelated recordings or reveal a private invitation.
        org = member.organization_id
        head = self.env["waveacross.publication"].sudo()._directory(org, {"topics": topic})["items"]
        if not head:
            return {"meetings": [], "more_meetings": False}
        self.env["waveacross.verification"]._map_origins(member, head)
        self.env["waveacross.contact"]._summaries(member, head, include_calls=True)
        links = head[0].get("origins", [])
        window = [("create_date", ">=", start), ("create_date", "<", until)]
        rooms = self.sudo().search([
            ("organization_id", "=", org.id), *window,
            "|", ("id", "in", [r["call"] for r in links if r.get("call")]),
            "&", ("agenda_id.organization_id", "=", org.id), ("agenda_id.topic", "=", topic),
        ], order="create_date desc, id desc", limit=9)
        rows = [(r.create_date, {"call": r.id, "title": r.name}) for r in rooms]
        sources = [r["source"] for r in links if r.get("source")]
        if sources:
            visible = self.env["waveacross.source"]._visible(org)
            messages = self.env["waveacross.source.message"].sudo()
            recordings = messages.search(messages._shared_domain(visible) + [
                ("id", "in", sources), ("recording_title", "!=", False),
                ("sent_at", ">=", start), ("sent_at", "<", until),
            ], order="sent_at desc, id desc", limit=9)
            rows.extend((r.sent_at, {"recording": r.id, "title": r.recording_title}) for r in recordings)
        rows.sort(key=lambda item: item[0], reverse=True)
        return {"meetings": [entry for _, entry in rows[:8]], "more_meetings": len(rows) > 8}

    def _snapshot(self):
        self.ensure_one()
        participants = self._participants() if not self.ended_at else self.env["res.partner"]
        return {
            "id": self.id,
            "title": self.name,
            "recaps": bool(not self.ended_at and self.recap_allowed and self._recap_model()),
            "count": len(participants),
            "attending": self.env.user.partner_id in participants,
            "areas": self.areas or [],
            "at": self.create_date.isoformat() + "Z",
            "ended": self.ended_at.isoformat() + "Z" if self.ended_at else None,
        }

    @api.model
    def _expire_empty(self):
        now = fields.Datetime.now()
        for room in self.sudo().search(
            [("ended_at", "=", False), ("create_date", "<", now - timedelta(minutes=2))]
        ):
            if room._participants():
                continue
            room.organization_id._lock()
            room.invalidate_recordset()
            history = room.channel_id.call_history_ids
            cutoff = (
                max(history.mapped("end_dt")) + timedelta(minutes=2)
                if history and all(history.mapped("end_dt"))
                else room.create_date + timedelta(minutes=10)
            )
            if not room._participants() and cutoff <= now:
                room._finish("空会议自动结束")


class RtcSession(models.Model):
    _inherit = "discuss.channel.rtc.session"

    wa_located = fields.Boolean(groups="base.group_system")


class ChannelMember(models.Model):
    _inherit = "discuss.channel.member"

    @api.constrains("channel_id", "partner_id", "guest_id")
    def _check_room_entry(self):
        if self.env.context.get("wa_join") is _JOIN:
            return
        channels = self.sudo().channel_id
        if self.env["waveacross.call"].sudo().search_count([("channel_id", "in", channels.ids)], limit=1):
            raise AccessError("请从组织会议页加入。")

    def _rtc_join_call(self, *args, **kwargs):
        room = self.env["waveacross.call"].sudo().search([("channel_id", "=", self.channel_id.id)], limit=1)
        if room:
            member = (
                self.env["waveacross.membership"]
                .sudo()
                .search(
                    [
                        ("organization_id", "=", room.organization_id.id),
                        ("user_id", "=", self.env.uid),
                        ("state", "=", "trusted"),
                        ("kind", "=", "internal"),
                    ],
                    limit=1,
                )
            )
            if not member or self.partner_id != self.env.user.partner_id:
                raise AccessError("请使用本组织的正式成员账号。")
            room._authorize(member)
        return super()._rtc_join_call(*args, **kwargs)


class Membership(models.Model):
    _inherit = "waveacross.membership"

    def _transition(self, operation, **kwargs):
        result = super()._transition(operation, **kwargs)
        if operation in ("leave", "revoke"):
            member = self.sudo()
            rooms = self.env["waveacross.call"]._active_for(member.organization_id)
            hosted = rooms.filtered(lambda r: r.host_id == member)
            hosted._finish("主持人离开组织")
            (rooms - hosted).channel_id.channel_member_ids.filtered(
                lambda m: m.partner_id == member.user_id.partner_id
            ).unlink()
        return result


class Organization(models.Model):
    _inherit = "waveacross.organization"

    def _transition(self, operation, *args, **kwargs):
        result = super()._transition(operation, *args, **kwargs)
        if operation == "suspend":
            self.env["waveacross.call"]._active_for(self)._finish("组织暂停")
        return result
