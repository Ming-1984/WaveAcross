"""Organization-approved channels and their current message revisions."""
from datetime import datetime, timedelta, timezone
import json
import secrets

from odoo import api, fields, models
from odoo.exceptions import AccessError, UserError

from .verification import revision as quote_revision
from .telegram import ChannelLost, Telegram, Unavailable, configured_token, group_start


class Organization(models.Model):
    _inherit = "waveacross.organization"

    def _transition(self, operation, *args, **kwargs):
        result = super()._transition(operation, *args, **kwargs)
        if operation in ("suspend", "handover"):
            self._refresh_maps()
            self.env["waveacross.source"]._current(self)._stop("组织暂停或负责人变更")
        return result


class Source(models.Model):
    _name = "waveacross.source"
    _description = "组织消息来源"
    _order = "id desc"

    organization_id = fields.Many2one("waveacross.organization", required=True, ondelete="restrict", index=True)
    operator_id = fields.Many2one("res.users", required=True, ondelete="restrict")
    provider = fields.Selection([("telegram", "Telegram"), ("feishu", "飞书"), ("slack", "Slack"), ("tencent", "腾讯会议"), ("meet", "Google Meet"), ("zoom", "Zoom"), ("teams", "Microsoft Teams")], required=True, default="telegram")
    account = fields.Char(required=True)
    membership_id = fields.Many2one("waveacross.membership", ondelete="restrict", index=True)
    _one_personal = models.UniqueIndex("(membership_id, provider) WHERE state = 'active' AND membership_id IS NOT NULL",
                                      "此账号已有连接。")
    username = fields.Char()
    nonce = fields.Char()
    expires = fields.Datetime()
    channel = fields.Char()
    name = fields.Char()
    approved_by = fields.Char()
    matching_allowed = fields.Boolean(copy=False)
    auto_matching = fields.Boolean(copy=False)
    partial = fields.Boolean(default=True)
    state = fields.Selection([("waiting", "等待选群"), ("ready", "等待确认"), ("active", "自动收取"),
                              ("stopped", "已断开")], required=True, default="waiting", index=True)
    since = fields.Datetime()
    sync_cursor = fields.Json(copy=False)
    checked_at = fields.Datetime()
    problem = fields.Char()
    message_revision = fields.Char(default=lambda self: secrets.token_hex(12))
    map_edits = fields.Json(copy=False, prefetch=False)
    last_message = fields.Integer()
    _unique_channel = models.UniqueIndex(
        "(provider, channel) WHERE state IN ('ready','active')", "该群已有连接。")
    _one_setup = models.UniqueIndex(
        "(organization_id, provider) WHERE state IN ('waiting','ready')", "请先完成或取消正在进行的连接。")

    def _group_name(self):
        return f"{self.name} · …{self.channel[-6:]}" if self.provider == "feishu" else self.name

    def _platform(self):
        return dict(self._fields["provider"].selection)[self.provider]

    @api.model
    def _require_owner(self, org):
        if not self.env.user.active or org.state != "approved" or org.owner_id != self.env.user:
            raise AccessError("仅获批组织的负责人可以管理消息来源。")

    @api.model
    def _current(self, org):
        return self.sudo().search([("organization_id", "=", org.id), ("state", "!=", "stopped")])

    @api.model
    def _begin(self, org):
        self._require_owner(org)
        client = Telegram()
        me = client.identity()
        org._lock()
        self._require_owner(org)
        now = fields.Datetime.now()
        for old in self._current(org).filtered(lambda row: row.provider == "telegram" and row.state != "active"):
            if old.expires > now:
                raise UserError("请先完成或取消正在进行的连接。")
            old._stop("选群已超时")
        self.sudo().create({"organization_id": org.id, "operator_id": self.env.uid,
                            "account": client.bot, "username": me["username"], "nonce": secrets.token_urlsafe(24),
                            "expires": now + timedelta(minutes=10), "partial": not me.get("can_read_all_group_messages")})
        org._log(self.env.user, "开始连接 Telegram")

    def _approve(self):
        self.ensure_one()
        org = self.organization_id
        self._require_owner(org)
        client = Telegram()
        if self.provider != "telegram" or self.state != "ready" or self.account != client.bot or self.operator_id != self.env.user:
            raise UserError("请重新选择 Telegram 群。")
        if not client.authorized(self.channel, self.approved_by):
            raise UserError("需要由群管理员选择群组。")
        org._lock()
        self.invalidate_recordset()
        self._require_owner(org)
        if self.state != "ready" or self.expires <= fields.Datetime.now():
            raise UserError("选群已失效，请重新连接。")
        self.write({"state": "active", "since": fields.Datetime.now(), "expires": False, "problem": False})
        org._log(self.env.user, "开启 Telegram 群文本收取", note=self.name)

    def _set_matching(self, allowed, automatic=False):
        self.ensure_one()
        self.write({"matching_allowed": allowed, "auto_matching": automatic})
        if not automatic:
            self.env["waveacross.source.message"].sudo().search([
                ("source_id", "=", self.id), "|", ("match_due", "!=", False),
                ("suggested_edition_id", "!=", False),
            ])._clear_match()

    def _stop(self, reason):
        for row in self.filtered(lambda item: item.state != "stopped"):
            if row.auto_matching:
                row._set_matching(False)
            if row.state == "active":
                row.organization_id._refresh_maps()
            row.write({"state": "stopped", "sync_cursor": False, "matching_allowed": False, "nonce": False, "expires": False, "problem": False})
            self.env["waveacross.verification"]._withdraw_source([("source_message_id.source_id", "=", row.id)])
            if row.membership_id:
                self.env["waveacross.followup"].sudo().search([("recording_id.source_id", "=", row.id)]).unlink()
            row.organization_id._log(self.env.user, "断开 " + row._platform(), note=reason + " · " + (row.name or "选群"))

    @api.model
    def _visible(self, org):
        # The caller must have checked the reader's current membership.
        if org.state != "approved" or not org.owner_id.active:
            return self.sudo().browse()
        active = self._current(org).filtered(lambda r: r.state == "active")
        visible = active.filtered(lambda r: (r.provider in ("tencent", "meet", "teams") or
                                   (r.provider == "zoom" and not r.zoom_grant_id.revoked
                                    and r.zoom_grant_id.user_id == r.operator_id))
                                   and r.membership_id.state == "trusted"
                                   and r.membership_id.kind == "internal" and r.membership_id.organization_id == org
                                   and r.membership_id.user_id == r.operator_id and r.operator_id.active)
        rows = active.filtered(lambda r: not r.membership_id and r.operator_id == org.owner_id)
        accounts = {"telegram": configured_token().partition(":")[0]}
        slack = rows.filtered(lambda r: r.provider == "slack")
        if slack:
            directory = self.env["waveacross.slack.directory"]._current(org)
            if directory:
                visible |= slack.filtered(lambda r: r.account == directory.account and r.username == directory.team
                                           and r.channel in directory.channels)
        if "feishu" in rows.mapped("provider"):
            accounts["feishu"] = self._feishu_app(org).get("binding")
        return visible | rows.filtered(lambda r: r.account == accounts.get(r.provider) and
                             (r.provider != "feishu" or not r.problem))

    def _matching_enabled(self):
        self.ensure_one()
        return self.matching_allowed and self.env["ir.config_parameter"].sudo().get_bool("waveacross.topic_matching")

    def _citation(self, message_id):
        """Resolve a local copy only while this exact connection remains shared."""
        self.ensure_one()
        org = self.organization_id
        if not 0 < message_id < 2**31 or self not in self._visible(org):
            return None
        messages = self.env["waveacross.source.message"].sudo()
        item = messages.search(messages._shared_domain(self) + [("id", "=", message_id)])
        return self._shared_quote(item)

    def _shared_quote(self, item):
        if not item or not item.body:
            return None
        note = {"id": item.id, "at": item.sent_at.isoformat() + "Z", "text": item.body}
        stamp = quote_revision([self.provider, self.id, item.edit_number, item.revision.isoformat(), note])
        return {
            **note,
            "room": f"{self._platform()} · {item.recording_title or self._group_name()}",
            "revision": stamp,
            "href": f"/my/waveacross/sources/cite/{item.id}?original={stamp}",
        }

    def _map_revision(self):
        # The poller is the only writer of new messages. Appends advance the
        # cursor, while edits, removals and scope changes invalidate cached text.
        if not self:
            return ""
        generation = ".".join(self.sorted("id").mapped("message_revision"))
        recaps = bool(self.env["waveacross.call"]._recap_model())
        return f"{generation}.{int(recaps)}:{max(self.mapped('last_message'))}"

    def _messages_changed(self, item=None):
        self.organization_id._refresh_maps()
        # Keep a bounded chain of prior versions and row IDs only. A withdrawal
        # or change in visibility breaks the chain and requires a new snapshot.
        for source in self:
            edits = []
            if item and item.source_id == source and not item.withdrawn:
                edits = (source.map_edits or [])[-63:] + [[source.message_revision, item.id]]
            source.write({"message_revision": secrets.token_hex(12), "map_edits": edits or False})

    def _map_changes(self, previous):
        """Caller supplies only sources currently visible to this member."""
        reset = {"reset": True}
        version, _, cursor = previous.partition(":")
        if not self or not cursor.isascii() or not cursor.isdecimal() or len(cursor) > 10:
            return reset
        current = self._map_revision()
        generation, end = current.split(":")
        versions = version.split(".")
        if len(versions) != len(self) + 1 or versions[-1] != generation.split(".")[-1] or int(cursor) > int(end):
            return reset
        changed = set()
        for source, token in zip(self.sorted("id"), versions[:-1]):
            if token == source.message_revision:
                continue
            edits = source.map_edits or []
            start = next((i for i, (key, _) in enumerate(edits) if token == key), None)
            if start is None:
                return reset
            changed.update(row for _, row in edits[start:])
            if len(changed) > 64:
                return reset

        messages = self.env["waveacross.source.message"].sudo()
        domain = messages._shared_domain(self) + [
            ("id", "<=", int(end)), "|", ("id", "in", list(changed)), ("id", ">", int(cursor))]
        batch = messages.search(domain, order="id", limit=65)
        if len(batch) > 64 or not changed.issubset(batch.ids):
            return reset
        page = batch._map_page(current, 64)
        return reset if page["next"] else page

    def _pair(self, client, message, nonce):
        row = self.filtered(lambda r: r.state == "waiting" and r.nonce == nonce)
        if not row or row.expires <= fields.Datetime.now():
            return
        chat, sender = message["chat"], message.get("from", {})
        if not sender.get("id") or sender.get("is_bot") or message.get("sender_chat"):
            return
        channel, actor = str(chat["id"]), str(sender["id"])
        if not client.authorized(channel, actor):
            row.problem = "请让群管理员使用选群链接。"
            return
        if self.filtered(lambda r: r.channel == channel and r.state in ("active", "ready")):
            row.problem = "这个群已有连接，请选择其他群。"
            return
        bot = client.call("getChatMember", chat_id=channel, user_id=int(client.bot))
        if bot["status"] not in ("member", "administrator"):
            return
        row.write({"state": "ready", "channel": channel, "approved_by": actor, "nonce": False,
                   "name": chat.get("title") or "Telegram 群", "problem": False,
                   "partial": row.partial and bot["status"] != "administrator"})

    def _check_authority(self, client):
        self.ensure_one()
        try:
            if not client.authorized(self.channel, self.approved_by):
                self._stop("授权人不再是群管理员")
                return False
        except ChannelLost as exc:
            self._stop(str(exc))
            return False
        self.write({"checked_at": fields.Datetime.now(), "problem": False})
        return True

    def _ingest(self, client, updates):
        rows = self.filtered(lambda row: row.account == client.bot)
        # Each owner signs off on one group. Never store private chats or arbitrary update bodies.
        verified = set()
        channels = {r.channel: r for r in rows if r.channel}
        for event in updates:
            change = event.get("my_chat_member")
            message = change or event.get("message") or event.get("edited_message") or {}
            chat = message.get("chat", {})
            if chat.get("type") not in ("group", "supergroup"):
                continue
            channel = str(chat["id"])
            row = channels.get(channel)
            if change:
                status = change["new_chat_member"]["status"]
                if row and status not in ("member", "administrator"):
                    row._stop("机器人不再是群成员")
                continue
            text = (message.get("text") or "").strip()
            if "message" in event and text.startswith("/start@"):
                if rows:
                    nonce = group_start(text, rows[0].username)
                    if nonce:
                        try:
                            rows._pair(client, message, nonce)
                        except ChannelLost as exc:
                            rows.filtered(lambda r: r.nonce == nonce).write({"problem": str(exc)})
                        channels = {r.channel: r for r in rows if r.channel and r.state != "stopped"}
                continue
            if not row or row.state != "active" or message.get("from", {}).get("is_bot"):
                continue
            if channel not in verified:
                if not row._check_authority(client):
                    continue
                verified.add(channel)
            self.env["waveacross.source.message"].sudo()._receive(row, message, text, "edited_message" in event)

    @api.model
    def _poll_telegram(self):
        rows = self.sudo().search([("provider", "=", "telegram"), ("state", "!=", "stopped")])
        if not rows:
            return
        now = fields.Datetime.now()
        account = configured_token().partition(":")[0]
        if not account:
            return
        expired = rows.filtered(lambda row: row.organization_id.state != "approved" or
                                row.operator_id != row.organization_id.owner_id or not row.operator_id.active or
                                row.account != account or (row.expires and row.expires <= now))
        expired._stop("授权失效或选群超时")
        rows -= expired
        if not rows:
            return
        settings = self.env["ir.config_parameter"].sudo()
        key = "waveacross.telegram.offset." + account
        offset = settings.get_int(key)
        try:
            client = Telegram()
            updates = client.updates(offset)
            with self.env.cr.savepoint():
                rows._ingest(client, updates)
                if updates:
                    settings.set_int(key, max(event["update_id"] for event in updates) + 1)
                # Quiet groups also lose administrators. Bound the extra API
                # work per tick and never roll back incoming updates on timeout.
                idle = rows.filtered(lambda r: r.state == "active" and
                                     (not r.checked_at or r.checked_at <= now - timedelta(minutes=5)))
                oldest = min(idle, key=lambda r: r.checked_at or datetime.min, default=None)
                if oldest:
                    try:
                        oldest._check_authority(client)
                    except Unavailable as exc:
                        oldest.write({"problem": str(exc), "checked_at": now})
                if len(updates) == 50:
                    self.env.ref("waveacross_workspace.cron_telegram")._trigger()
        except Unavailable as exc:
            rows.write({"problem": str(exc)})


class SourceMessage(models.Model):
    _name = "waveacross.source.message"
    _description = "组织共享消息"
    _order = "sent_at desc, id desc"

    source_id = fields.Many2one("waveacross.source", required=True, ondelete="cascade", index=True)
    external_id = fields.Char(required=True)
    recording_title = fields.Char()
    sent_at = fields.Datetime(required=True, index=True)
    revision = fields.Datetime(required=True)
    edit_number = fields.Integer(default=0)
    body = fields.Text()
    withdrawn = fields.Boolean()
    _unique_message = models.Constraint("UNIQUE(source_id, external_id)", "重复消息。")

    @api.model
    def _shared_domain(self, visible_sources):
        return [("source_id", "in", visible_sources.ids), ("withdrawn", "=", False),
                ("recording_paused", "=", False), ("slack_unverified", "=", False)]

    def _map_page(self, generation, limit):
        # The controller supplies a permission-filtered, ascending slice with one lookahead row.
        # Keep a large document intact and always advance, even if it needs a page of its own.
        recaps = bool(self.env["waveacross.call"]._recap_model())
        items = []
        remaining = 512 * 1024
        for start in range(0, min(limit, len(self)), 100):
            chunk = self[start:min(limit, start + 100)]
            for row in chunk.with_prefetch(chunk.ids):
                item = {"id": row.id, "name": row.recording_title or row.source_id._group_name(),
                        "recording": bool(row.recording_title), "body": row.body,
                        "at": row.sent_at.isoformat() + "Z", "platform": row.source_id._platform(),
                        "revision": row.revision.isoformat() + "Z", "edit": row.edit_number}
                if row.recording_title:
                    item["card"] = row._shared_card() if recaps else None
                    if item["card"]:
                        if count := row.card_refs.get("request_count"):
                            item["card"]["requestCount"] = count
                        item["original"] = row.source_id._shared_quote(row)["href"]
                    if row.recording_cities:
                        item["venues"] = row.recording_cities
                elif row.feishu_parent_key:
                    item["replyContext"] = row.source_id._shared_quote(row)["revision"]
                remaining -= len(json.dumps(item, ensure_ascii=False).encode("utf-8")) + 2
                if remaining < 0 and items:
                    return {"revision": generation, "next": items[-1]["id"], "items": items}
                items.append(item)
        cursor = items[-1]["id"] if len(self) > len(items) else None
        return {"revision": generation, "next": cursor, "items": items}

    def _revise(self, body, revision):
        self.ensure_one()
        self.write({"body": body, "withdrawn": not body, "revision": revision, "edit_number": self.edit_number + 1})
        self.source_id._messages_changed(self)
        if self.source_id.auto_matching:
            self._clear_match(due=self._match_time(self.source_id, body))
        if self.recording_title:
            self.write({"card_state": False, "card_refs": False})
            self.env["waveacross.followup"].sudo().search([("recording_id", "=", self.id)]).unlink()
        self.env["waveacross.verification"]._withdraw_source([("source_message_id", "=", self.id)])

    @api.model
    def _match_time(self, row, body):
        return fields.Datetime.now() if body and row.auto_matching and row._matching_enabled() else False

    @api.model
    def _append(self, row, external_id, body, sent_at, revision, **extra):
        # Both provider jobs share one ascending map cursor per organization.
        # Serialize ID allocation so a slower transaction cannot publish a lower ID later.
        row.organization_id._lock()
        item = self.create({"source_id": row.id, "external_id": external_id, "body": body,
                            "sent_at": sent_at, "revision": revision, "match_due": self._match_time(row, body), **extra})
        row.last_message = item.id
        row.organization_id._refresh_maps()
        return item

    @api.model
    def _receive(self, row, message, text, edited):
        sent = datetime.fromtimestamp(message["date"], timezone.utc).replace(tzinfo=None)
        if sent <= row.since or not message.get("message_id"):
            return
        external_id = str(message["message_id"])
        existing = self.search([("source_id", "=", row.id), ("external_id", "=", external_id)], limit=1)
        revision = datetime.fromtimestamp(message.get("edit_date", message["date"]), timezone.utc).replace(tzinfo=None)
        if not text or text.startswith("/") or message.get("has_protected_content"):
            if existing and edited and existing.revision <= revision:
                existing._revise(False, revision)
            return
        if existing:
            if edited and not existing.withdrawn and (revision > existing.revision or
                    (revision == existing.revision and existing.body != text)):
                existing._revise(text, revision)
        elif not edited:
            self._append(row, external_id, text, sent, revision)
