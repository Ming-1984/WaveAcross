"""One organization binding per bot. The optional Socket Mode worker owns the credentials."""
from datetime import datetime, timedelta, timezone
import json
import os
import re
from time import time_ns

from odoo import api, fields, models
from odoo.exceptions import UserError

from .verification import revision

STAMP = re.compile(r"[0-9]{10}\.[0-9]{6}")


def binding(org):
    return json.loads(os.environ.get("WA_SLACK_BINDINGS") or "{}").get(org.external_key)


def utc(stamp):
    return datetime.fromtimestamp(int(stamp[:10]), timezone.utc).replace(tzinfo=None)


class Directory(models.Model):
    """Only the worker writes this short-lived view of joined public channels."""
    _name = "waveacross.slack.directory"
    _description = "Slack 频道权限快照"
    _log_access = False

    organization_id = fields.Many2one("waveacross.organization", required=True, ondelete="cascade")
    account = fields.Char(required=True)
    team = fields.Char(required=True)
    name = fields.Char(required=True)
    channels = fields.Json()
    checked = fields.Datetime(required=True)
    _one = models.Constraint("UNIQUE(organization_id)", "每个组织只能绑定一个 Slack 工作区。")

    @api.model
    def _current(self, org):
        key = binding(org)
        if not key or org.state != "approved" or not org.owner_id.active:
            return self.browse()
        return self.sudo().search([("organization_id", "=", org.id), ("account", "=", key),
                                   ("checked", ">", fields.Datetime.now() - timedelta(seconds=120))], limit=1)

    @api.model
    def _refresh(self, org, key, team, name, channels):
        org._lock()
        if key != binding(org) or not key:
            return
        directory = self.search([("organization_id", "=", org.id)])
        if channels is None or org.state != "approved" or not org.owner_id.active:
            directory.unlink()
            return
        data = dict(account=key, team=team, name=name, channels=channels, checked=fields.Datetime.now())
        if directory:
            directory.write(data)
        else:
            self.create(dict(data, organization_id=org.id))
        sources = self.env["waveacross.source"]._current(org).filtered(lambda r: r.provider == "slack")
        for row in sources:
            if row.account != key or row.username != team or row.channel not in channels:
                row._stop("Slack 工作区或频道权限已变更")
            elif row.name != channels[row.channel]:
                row.name = channels[row.channel]
                row._messages_changed()

    @api.model
    def _prune(self):
        """Retire obsolete installations on an explicit configuration change."""
        rows = self.env["waveacross.source"].search([("provider", "=", "slack"), ("state", "=", "active")])
        rows.filtered(lambda row: binding(row.organization_id) != row.account)._stop("Slack 应用绑定已更换或移除")
        self.search([]).filtered(lambda row: binding(row.organization_id) != row.account).unlink()

    def _groups(self):
        self.ensure_one()
        return [{"key": revision([self.organization_id.id, self.account, self.team, channel, name]),
                 "name": name, "channel": channel}
                for channel, name in sorted(self.channels.items(), key=lambda item: item[1])]


class SlackSource(models.Model):
    _inherit = "waveacross.source"

    slack_after = fields.Char(copy=False)

    @api.model
    def _connect_slack(self, org, choice):
        self._require_owner(org)
        org._lock()
        self._require_owner(org)
        directory = self.env["waveacross.slack.directory"]._current(org)
        selected = directory and next((c for c in directory._groups() if c["key"] == choice), None)
        if not selected:
            raise UserError("频道或授权已变更，请重新选择。")
        channel = selected["channel"]
        if self.sudo().search_count([("provider", "=", "slack"), ("channel", "=", channel),
                                     ("state", "=", "active")], limit=1):
            raise UserError("该频道已连接。")
        seconds, micros = divmod(time_ns() // 1000, 1000000)
        row = self.sudo().create(dict(organization_id=org.id, operator_id=self.env.uid, provider="slack",
                                     account=directory.account, username=directory.team, channel=channel,
                                     name=selected["name"], state="active", since=fields.Datetime.now(),
                                     slack_after=f"{seconds}.{micros:06d}"))
        org._log(self.env.user, "开启 Slack 频道文字收取", note=row.name)
        return row

    @api.model
    def _push_slack(self, org, key, team, event):
        if not self.env.su or not key or key != binding(org) or event.get("type") != "message":
            return
        if event.get("channel_type", "channel") != "channel":
            return
        channel = event.get("channel")
        if not isinstance(channel, str):
            return
        row = self.search([("provider", "=", "slack"), ("organization_id", "=", org.id),
                           ("account", "=", key), ("username", "=", team), ("channel", "=", channel),
                           ("state", "=", "active")], limit=1)
        if not row:
            return
        org._lock()
        row.invalidate_recordset()
        kind = event.get("subtype")
        if row.state != "active" or (kind != "message_deleted" and row not in self._visible(org)):
            return
        if kind not in (None, "message_changed", "message_deleted", "thread_broadcast"):
            return
        deleted = kind == "message_deleted"
        message = event.get("message") if kind == "message_changed" else event
        if not isinstance(message, dict):
            return
        original = message.get("deleted_ts" if deleted else "ts")
        edited = message.get("edited") or {}
        if not isinstance(edited, dict):
            return
        changed = edited.get("ts") or (event.get("event_ts") if kind else None) or original
        if not all(isinstance(s, str) and STAMP.fullmatch(s) for s in (original, changed)):
            return
        if not row.slack_after or original <= row.slack_after or changed < original:
            return
        body = message.get("text")
        if not deleted:
            if (not message.get("user") or message.get("bot_id") or message.get("app_id")
                    or message.get("subtype") not in (None, "thread_broadcast")
                    or message.get("team", team) != team or not isinstance(body, str)):
                return
            body = body.strip()[:40000]
            if not body and kind != "message_changed":
                return
        # Slack retries and edits can arrive out of order. A deletion (including
        # local withdrawal) is final even if the original arrives much later.
        messages = self.env["waveacross.source.message"]
        item = messages.search([("source_id", "=", row.id), ("external_id", "=", original)], limit=1)
        if item:
            if item.withdrawn or (not deleted and changed <= item.slack_revision):
                return
            item._revise(False if deleted else body, utc(changed))
            item.slack_revision = changed
        else:
            messages._append(row, original, False if deleted else body, utc(original), utc(changed),
                             slack_revision=changed, withdrawn=deleted or not body)


class SlackMessage(models.Model):
    _inherit = "waveacross.source.message"

    # Odoo datetime fields round to seconds, while Slack orders edits within one second.
    slack_revision = fields.Char(copy=False)
