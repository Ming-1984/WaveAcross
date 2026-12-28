"""One organization binding per bot. The optional Socket Mode worker owns the credentials."""
from datetime import datetime, timedelta, timezone
import json
import os
import re
from secrets import token_hex
from time import time_ns

from odoo import api, fields, models
from odoo.exceptions import UserError

from .verification import revision

STAMP = re.compile(r"[0-9]{10}\.[0-9]{6}")


def binding(org):
    return json.loads(os.environ.get("WA_SLACK_BINDINGS") or "{}").get(org.external_key)


def stamp():
    seconds, micros = divmod(time_ns() // 1000, 1000000)
    return f"{seconds}.{micros:06d}"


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
    def _refresh(self, org, key, team, name, channels, *, reconnect=False):
        org._lock()
        if key != binding(org) or not key:
            return
        directory = self.search([("organization_id", "=", org.id)])
        if channels is None or org.state != "approved" or not org.owner_id.active:
            directory.unlink()
            return
        gap = reconnect or not directory or directory.checked <= fields.Datetime.now() - timedelta(seconds=120)
        data = dict(account=key, team=team, name=name, channels=channels, checked=fields.Datetime.now())
        if directory:
            directory.write(data)
        else:
            self.create(dict(data, organization_id=org.id))
        sources = self.env["waveacross.source"]._current(org).filtered(lambda r: r.provider == "slack")
        for row in sources:
            if row.account != key or row.username != team or row.channel not in channels:
                row._stop("Slack 工作区或频道权限已变更")
                continue
            if gap:
                row._slack_gap()
            if row.name != channels[row.channel]:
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
    slack_from = fields.Char(copy=False)
    slack_due = fields.Datetime(index=True, copy=False)

    @api.model
    def _connect_slack(self, org, choice, *, recover=False):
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
        row = self.sudo().create(dict(organization_id=org.id, operator_id=self.env.uid, provider="slack",
                                     account=directory.account, username=directory.team, channel=channel,
                                     name=selected["name"], state="active", since=fields.Datetime.now(),
                                     slack_after=stamp()))
        org._log(self.env.user, "开启 Slack 频道文字收取", note=row.name)
        if recover:
            row._recovery_since(row.slack_after)
        return row

    def _set_slack_recovery(self, enabled):
        self.ensure_one()
        org = self.organization_id
        self._require_owner(org)
        org._lock()
        self.invalidate_recordset()
        self._require_owner(org)
        if self.provider != "slack" or self.state != "active" or (enabled and self not in self._visible(org)):
            raise UserError("请先检查 Slack 频道授权。")
        if enabled != bool(self.slack_from):
            self._recovery_since(max(self.slack_after, stamp()) if enabled else False)

    def _recovery_since(self, start):
        self.write({"slack_from": start, "sync_cursor": False, "checked_at": False,
                    "slack_due": fields.Datetime.now() if start else False, "problem": False})
        self.organization_id._log(self.env.user, "开启 Slack 断线补收" if start else "关闭 Slack 断线补收",
                                  note=self.name)

    def _slack_gap(self):
        """Only revalidate messages covered by the owner's current recovery consent."""
        self.ensure_one()
        if not self.slack_from:
            return
        pending = self.env["waveacross.source.message"].search([
            ("source_id", "=", self.id), ("external_id", ">", self.slack_from),
            ("withdrawn", "=", False), ("slack_unverified", "=", False),
        ])
        if pending:
            pending.write({"slack_unverified": True})
            self._messages_changed()
        self.write({"slack_due": fields.Datetime.now(), "sync_cursor": False, "checked_at": False})

    @api.model
    def _slack_job(self, org, key, team):
        """Lease one page. No database cursor stays open during a Slack request."""
        if not self.env.su or not key or key != binding(org):
            return
        now = fields.Datetime.now()
        row = self.search([("organization_id", "=", org.id), ("provider", "=", "slack"),
                           ("state", "=", "active"), ("username", "=", team), ("account", "=", key),
                           ("slack_from", "!=", False), ("slack_due", "<=", now)],
                          order="slack_due, id", limit=1)
        if not row or row not in self._visible(org):
            return
        state = dict(row.sync_cursor or {})
        if not state.get("end"):
            # Overlap completed windows to cover late arrivals and recent edits.
            through = state.get("through", row.slack_from)
            oldest = max(row.slack_from, f"{int(through[:10]) - 600}.000000")
            end = stamp()
            if end <= oldest:
                return
            state = {"oldest": oldest, "end": end, "history": {"latest": end}}
        lease = state["lease"] = token_hex(12)
        row.write({"sync_cursor": state, "slack_due": now + timedelta(seconds=120)})
        threads = state.get("threads")
        if threads:
            params = {"ts": threads[0], "oldest": threads[0], "latest": state["end"], **state.get("reply", {})}
        else:
            params = {"oldest": state["oldest"], **state["history"]}
        return {"source": row.id, "lease": lease, "params": dict(params, channel=row.channel, limit=100)}

    def _slack_apply(self, job, result=None, error="", delay=60):
        """Commit rows and the cursor together, or discard an expired permission or lease."""
        self.ensure_one()
        if not self.env.su:
            return
        org = self.organization_id
        org._lock()
        self.invalidate_recordset()
        state = dict(self.sync_cursor or {})
        if (job["source"] != self.id or state.get("lease") != job["lease"] or not self.slack_from
                or self.state != "active" or self not in self._visible(org)):
            return
        state.pop("lease")
        now = fields.Datetime.now()
        threads = list(state.get("threads", []))
        if error in ("channel_not_found", "not_in_channel", "is_archived"):
            self._stop("Slack 频道已不可访问")
            return
        if error and threads and error in ("thread_not_found", "not_allowed_token_type", "missing_scope"):
            state["limited"] = True
            result = {"messages": []}
        elif error:
            if error == "invalid_cursor":
                state.get("reply" if threads else "history", {}).pop("cursor", None)
            self.write({"slack_due": now + timedelta(seconds=delay), "sync_cursor": state,
                        "problem": "Slack 限流，稍后自动重试。" if error == "ratelimited" else "补收中断，稍后自动重试。"})
            return

        params = job["params"]
        payloads = result["messages"]
        batch = []
        for message in payloads:
            ts = message.get("ts", "")
            if not isinstance(ts, str) or not STAMP.fullmatch(ts):
                raise ValueError("Invalid Slack message timestamp")
            if not params["oldest"] < ts < params["latest"]:
                continue
            if threads and message.get("thread_ts") != threads[0]:
                continue
            batch.append(message)
        # Never advance through an incomplete page or infer deletion from absence.
        cursor = (result.get("response_metadata") or {}).get("next_cursor")
        following = None
        if (cursor and (not isinstance(cursor, str) or cursor == params.get("cursor"))) or (
                not cursor and result.get("has_more") and not batch):
            self.write({"slack_due": now + timedelta(minutes=1), "sync_cursor": state,
                        "problem": "Slack 未返回下一页，稍后自动重试。"})
            return
        if cursor:
            bound = "oldest" if threads else "latest"
            following = {bound: params[bound], "cursor": cursor}
        elif result.get("has_more"):
            stamps = [m["ts"] for m in batch]
            following = {"oldest": max(stamps)} if threads else {"latest": min(stamps)}
        if result.get("is_limited"):
            state["limited"] = True
        if threads:
            if not following:
                threads.pop(0)
            state["reply"] = following or {}
        else:
            state["history"] = following
            threads = [m["ts"] for m in batch if m.get("reply_count") and m.get("thread_ts", m["ts"]) == m["ts"]]
        state["threads"] = threads
        for message in sorted(batch, key=lambda m: m["ts"]):
            self._receive_slack(message, history=True)
        values = {"sync_cursor": state, "slack_due": now, "problem": False}
        if not state["history"] and not threads:
            hidden = self.env["waveacross.source.message"].search_count([
                ("source_id", "=", self.id), ("slack_unverified", "=", True), ("withdrawn", "=", False)
            ], limit=1)
            values.update(sync_cursor={"through": state["end"]}, checked_at=now,
                          slack_due=now + timedelta(minutes=5))
            if hidden or state.get("limited"):
                values["problem"] = "部分记录无法核对，未核实的原文已隐藏。"
        self.write(values)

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
        row._receive_slack(event)

    def _receive_slack(self, event, *, history=False):
        self.ensure_one()
        team = self.username
        kind = event.get("subtype")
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
        if not self.slack_after or original <= self.slack_after or changed < original:
            return
        body = message.get("text")
        if history and (original <= self.slack_from or event.get("type") != "message"):
            return
        if not deleted:
            if (message.get("is_ext_shared_channel") or message.get("user_team", team) != team
                    or message.get("source_team", team) != team or not message.get("user") or message.get("bot_id") or message.get("app_id")
                    or message.get("subtype") not in (None, "thread_broadcast")
                    or message.get("team", team) != team or not isinstance(body, str)):
                return
            body = body.strip()[:40000]
            if not body and kind != "message_changed" and not (history and edited.get("ts")):
                return
        # Slack retries and edits can arrive out of order. A deletion (including
        # local withdrawal) is final even if the original arrives much later.
        messages = self.env["waveacross.source.message"]
        item = messages.search([("source_id", "=", self.id), ("external_id", "=", original)], limit=1)
        if item:
            if item.withdrawn:
                return
            if deleted or changed > item.slack_revision:
                item._revise(False if deleted else body, utc(changed))
                item.slack_revision = changed
                if item.slack_unverified and (item.withdrawn or history):
                    item.slack_unverified = False
            elif history and item.slack_unverified and body == item.body:
                item.slack_unverified = False
                self._messages_changed()
        else:
            messages._append(self, original, False if deleted else body, utc(original), utc(changed),
                             slack_revision=changed, withdrawn=deleted or not body)


class SlackMessage(models.Model):
    _inherit = "waveacross.source.message"

    # Odoo datetime fields round to seconds, while Slack orders edits within one second.
    slack_revision = fields.Char(copy=False)
    slack_unverified = fields.Boolean(copy=False)
