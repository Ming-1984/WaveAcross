"""Feishu custom-app access. The owner chooses from the bound bot's joined groups."""

from collections import Counter
from datetime import datetime, timedelta, timezone
from http.client import HTTPException
import json
import re
from pathlib import Path

from odoo import api, fields, models
from odoo.exceptions import UserError
from psycopg2.errors import SerializationFailure, UniqueViolation

from waveacross_runtime import source_readers as readers

from .verification import revision

APPS = Path("/run/secrets/feishu_apps")
API_ERRORS = (readers.SourceError, OSError, HTTPException, ValueError, KeyError, TypeError, OverflowError, AttributeError)


def epoch(value):
    return int(value.replace(tzinfo=timezone.utc).timestamp())


def utc(seconds):
    return datetime.fromtimestamp(seconds, timezone.utc).replace(tzinfo=None)


def token(app):
    return readers.feishu_auth(readers.api, app["id"], app["secret"])["tenant_access_token"]


class FeishuSource(models.Model):
    _inherit = "waveacross.source"

    recheck_after = fields.Integer(copy=False)
    feishu_event_at = fields.Datetime(copy=False)
    feishu_threads_since = fields.Datetime(copy=False)

    @api.model
    def _feishu_app(self, org):
        try:
            apps = json.loads(APPS.read_text(encoding="utf-8") or "{}")
            app = apps.get(org.external_key, {})
            if (all(isinstance(app.get(k), str) and app[k] for k in ("binding", "id", "secret"))
                    and sum(a["id"] == app["id"] for a in apps.values()) == 1):
                return app
        except (OSError, ValueError, AttributeError, KeyError, TypeError):
            pass
        return {}

    @api.model
    def _feishu_groups(self, org, cursor="", choice=None, *, threads=False):
        self._require_owner(org)
        app = self._feishu_app(org)
        if not app or not isinstance(cursor, str) or len(cursor) > 4096:
            raise UserError("请先为该组织配置飞书应用。")
        try:
            items, following = readers.feishu_page(token(app), "chats", {"page_size": 50}, cursor)
        except API_ERRORS:
            raise UserError("暂时无法读取飞书群，请检查应用授权后重试。") from None
        groups = []
        for item in items:
            channel, name = item.get("chat_id"), item.get("name")
            if not isinstance(channel, str) or not channel.startswith("oc_") or not isinstance(name, str) or not name:
                continue
            key = revision([org.id, app["binding"], channel, name])
            groups.append({"key": key, "name": name, "suffix": channel[-6:]})
            if choice == key:
                # Read the vendor page again on submit. Never accept a chat ID
                # or a display name supplied by the browser.
                org._lock()
                self._require_owner(org)
                if self._feishu_app(org).get("binding") != app["binding"]:
                    raise UserError("飞书应用已变更，请重新选择。")
                if self.sudo().search_count([("provider", "=", "feishu"), ("channel", "=", channel),
                                             ("state", "=", "active")], limit=1):
                    raise UserError("这个飞书群已有连接。")
                try:
                    with self.env.cr.savepoint():
                        since = fields.Datetime.now()
                        self.sudo().create({
                            "organization_id": org.id, "operator_id": self.env.uid, "provider": "feishu",
                            "account": app["binding"], "name": name, "channel": channel, "partial": False,
                            "state": "active", "since": since, "feishu_threads_since": since if threads else False,
                        })
                except UniqueViolation:
                    raise UserError("这个飞书群已有连接。") from None
                org._log(self.env.user, "开启飞书群文本及话题补收" if threads else "开启飞书群文本收取", note=name)
                self.env.ref("waveacross_workspace.cron_feishu").sudo()._trigger()
                return
        if choice is not None:
            raise UserError("群列表已变化，请重新选择。")
        return {"groups": groups, "cursor": cursor, "next": following}

    def _set_feishu_threads(self, enabled):
        self.ensure_one()
        org = self.organization_id
        org._lock()
        self._require_owner(org)
        if self.provider != "feishu" or self.state != "active" or (enabled and not self._authorized_feishu_app()):
            raise UserError("请重新检查飞书群授权。")
        if enabled != bool(self.feishu_threads_since):
            self.feishu_threads_since = fields.Datetime.now() if enabled else False
            org._log(self.env.user, "开启飞书话题回复补收" if enabled else "停止飞书话题回复补收", note=self.name)
            self.env.ref("waveacross_workspace.cron_feishu").sudo()._trigger()

    def _refresh_older(self, access, start):
        """Revisit a copy outside the overlapping list window, including older edits and recalls."""
        model = self.env["waveacross.source.message"].sudo()
        domain = [("source_id", "=", self.id), ("withdrawn", "=", False), ("sent_at", "<", utc(start))]
        # Walk backwards so a busy group cannot starve old evidence by
        # adding messages faster than the periodic check can visit them.
        item = model.search(domain + [("id", "<", self.recheck_after or 2**31)], order="id desc", limit=1)
        if not item and self.recheck_after:
            item = model.search(domain, order="id desc", limit=1)
        if not item:
            return
        try:
            event = readers.feishu_message(access, self.channel, item.external_id)
        except readers.SourceError as exc:
            if exc.provider_code not in (230050, 230110):
                raise
            item._revise(False, item.revision)
            self.recheck_after = item.id
            return
        if not event:
            raise readers.SourceError("飞书未返回指定群的消息。")
        model._receive_feishu(self, event, item)
        self.recheck_after = item.id

    def _sync_feishu(self, access, now):
        state = self.sync_cursor or {}
        start = max(epoch(self.since), state.get("through", 0) - 300)
        end = state.get("end", epoch(now))
        if end <= start:
            return
        events, next_token = readers.feishu_messages(access, self.channel, start, end, state.get("page"))
        messages = self.env["waveacross.source.message"].sudo()
        # A malformed page must not silently advance the cursor.
        for event in events:
            if event["chat_id"] != self.channel:
                continue
            messages._receive_feishu(self, event)
        # Recheck one older citation per page, even while this window is catching up.
        self._refresh_older(access, start)
        if next_token:
            self.sync_cursor = {"through": state.get("through", 0), "end": end, "page": next_token}
            self.env.ref("waveacross_workspace.cron_feishu").sudo()._trigger()
        else:
            self.sync_cursor = {"through": end}
        self.write({"problem": False, "checked_at": now})

    @api.model
    def _poll_feishu(self):
        rows = self.sudo().search([("provider", "=", "feishu"), ("state", "=", "active")],
                                  order="checked_at asc nulls first, id", limit=10)
        tokens = {}
        for index, row in enumerate(rows):
            # A live delivery can commit during the vendor request, after
            # this transaction took its snapshot. Retry that page on the
            # next pass without aborting unrelated groups or moving its cursor.
            try:
                with self.env.cr.savepoint():
                    row._poll_feishu_group(tokens)
            except SerializationFailure:
                pass
            except UniqueViolation as exc:
                if exc.diag.constraint_name != "waveacross_source_message_unique_message":
                    raise
            if self.env.context.get("ir_cron_progress_id"):
                remaining = len(rows) - index - 1
                if not self.env["ir.cron"]._commit_progress(1, remaining=remaining):
                    break

    def _authorized_feishu_app(self):
        org = self.organization_id
        app = self._feishu_app(org)
        if (self.state == "active" and org.state == "approved" and self.operator_id == org.owner_id
                and self.operator_id.active and app.get("binding") == self.account):
            return app
        return {}

    @api.model
    def _push_feishu(self, organization, app_id, binding, event):
        """Private SDK entry point. Push never grants access or moves the recovery cursor."""
        if not self.env.su or not event.get("chat_id") or not event.get("message_id"):
            return
        row = self.search([
            ("provider", "=", "feishu"), ("state", "=", "active"),
            ("organization_id.external_key", "=", organization), ("account", "=", binding),
            ("channel", "=", event["chat_id"]),
        ], limit=1)
        if not row or row._authorized_feishu_app().get("id") != app_id:
            return
        # Withdrawals still apply when a failing history check has paused sharing.
        if not event.get("deleted") and (row.problem or int(event["create_time"]) // 1000 <= epoch(row.since)):
            return
        row.organization_id._lock()
        self.env["waveacross.source.message"]._receive_feishu(row, event, live=True)
        row.feishu_event_at = fields.Datetime.now()

    def _poll_feishu_group(self, tokens):
        if self.state != "active":
            return
        app = self._authorized_feishu_app()
        if not app:
            self._stop("飞书应用或组织授权已变更")
            return
        now = fields.Datetime.now()
        thread = None
        try:
            with self.env.cr.savepoint():
                if self.account not in tokens:
                    tokens[self.account] = token(app)
                self._sync_feishu(tokens[self.account], now)
            if self.feishu_threads_since:
                thread = self.env["waveacross.source.message"].sudo().search([
                    ("source_id", "=", self.id), ("withdrawn", "=", False), ("feishu_thread_due", "<=", now),
                ], order="feishu_thread_due, id", limit=1)
                if thread:
                    with self.env.cr.savepoint():
                        thread._recover_feishu_replies(tokens[self.account], now)
        except API_ERRORS as exc:
            code = exc.provider_code if isinstance(exc, readers.SourceError) else None
            if code in (230002, 230006, 230027):
                self._stop("机器人已退群或应用权限已取消")
                return
            if code == 230001:
                if thread and (thread.feishu_thread_cursor or {}).get("page"):
                    thread.feishu_thread_cursor = {"through": thread.feishu_thread_cursor.get("through", 0)}
                elif not thread and (self.sync_cursor or {}).get("page"):
                    self.sync_cursor = {"through": self.sync_cursor.get("through", 0)}
            self.write({"checked_at": now, "problem": "同步中断，已暂停共享。将自动重试。"})


class FeishuMessage(models.Model):
    _inherit = "waveacross.source.message"

    # Odoo datetimes have second resolution. Compare the vendor millisecond
    # timestamp before accepting an edit from a replayed page.
    feishu_updated = fields.Char(copy=False)
    feishu_parent_key = fields.Char(copy=False)
    feishu_thread_key = fields.Char(copy=False)
    feishu_thread_due = fields.Datetime(copy=False, index="btree_not_null")
    feishu_thread_cursor = fields.Json(copy=False)

    def _recover_feishu_replies(self, access, now):
        """One newest-first history page from an already shared group root."""
        source = self.source_id
        since = epoch(source.feishu_threads_since)
        state = self.feishu_thread_cursor or {}
        if state.get("page") and state.get("since") != since:
            state = {}
        items, page = readers.feishu_page(access, "messages", {
            "container_id_type": "thread", "container_id": self.feishu_thread_key,
            "sort_type": "ByCreateTimeDesc", "page_size": 50,
        }, state.get("page"))
        through = state.get("through", 0)
        floor = max(since * 1000, through - 300_000)
        head = state.get("head", through)
        caught_up = False
        for event in items:
            if (event.get("chat_id") != source.channel or event.get("thread_id") != self.feishu_thread_key
                    or event.get("root_id") != self.external_id or event.get("message_id") == self.external_id):
                continue
            created = int(event["create_time"])
            if created < floor:
                caught_up = True
                continue
            if created // 1000 <= since:
                continue
            head = max(head, min(created, epoch(now) * 1000))
            self._receive_feishu(source, event)
        more = bool(page and not caught_up)
        self.write({
            "feishu_thread_cursor": {"page": page, "since": since, "head": head, "through": through} if more else {"through": head},
            "feishu_thread_due": now + (timedelta(seconds=1) if more else timedelta(minutes=5)),
        })

    def _feishu_parent_quote(self):
        """Resolve the direct reply target within the child's own live connection."""
        self.ensure_one()
        source = self.source_id
        if not self.feishu_parent_key or source not in source._visible(source.organization_id):
            return None
        parent = self.sudo().search(self._shared_domain(source) + [
            ("external_id", "=", self.feishu_parent_key),
        ], limit=1)
        return source._shared_quote(parent)

    @api.model
    def _receive_feishu(self, row, event, existing=None, *, live=False):
        mid = event["message_id"]
        if not isinstance(mid, str) or not mid or event["chat_id"] != row.channel:
            return
        if existing is None:
            existing = self.search([("source_id", "=", row.id), ("external_id", "=", mid)], limit=1)
        if existing and existing.withdrawn:
            return
        if event.get("deleted"):
            if existing:
                existing._revise(False, existing.revision)
            else:
                # A recall can precede the first delivery or a stale history page.
                # Retain only a withdrawn marker, never a map entry or a body.
                when = utc(int(event.get("recall_time") or event.get("create_time") or 0) // 1000)
                if when > row.since:
                    self.create({"source_id": row.id, "external_id": mid, "withdrawn": True,
                                 "sent_at": when, "revision": when})
            return
        if live and existing:
            # Only history can revise a copy. A delayed receive is never an edit.
            return
        sent = utc(int(event["create_time"]) // 1000)
        if sent <= row.since or (event.get("sender") or {}).get("sender_type") != "user":
            return
        stamp = int(event.get("update_time") or event["create_time"])
        if existing and int(existing.feishu_updated or 0) > stamp:
            return
        unavailable = {}
        parsed = readers.feishu_event(event, Counter(), Counter(), unavailable)
        if unavailable.get(mid) == "retry":
            raise readers.SourceError("暂时无法读取飞书消息。")
        body = parsed["body"].strip() if parsed else False
        parent = (parsed or {}).get("thread", {}).get("parent_id")
        if not isinstance(parent, str) or parent == mid or not re.fullmatch(r"om_[A-Za-z0-9_-]{1,128}", parent):
            parent = False
        updated = utc(stamp // 1000)
        thread = event.get("thread_id")
        root = (body and not event.get("parent_id") and event.get("root_id") in (None, "", mid)
                and isinstance(thread, str) and re.fullmatch(r"omt_[A-Za-z0-9_-]{1,128}", thread))
        if existing:
            if body and parent and not existing.feishu_parent_key:
                existing.feishu_parent_key = parent
                if existing.body == body:
                    row._messages_changed(existing)
            if existing.body != body:
                existing._revise(body, updated)
            if existing.feishu_updated != str(stamp):
                existing.feishu_updated = str(stamp)
        elif body:
            existing = self._append(row, mid, body, sent, updated, feishu_updated=str(stamp), feishu_parent_key=parent)
        if root and not existing.feishu_thread_key:
            existing.write({"feishu_thread_key": thread, "feishu_thread_due": fields.Datetime.now()})
