"""Personal Tencent Meeting authorization and explicit, revocable minute sharing."""

import re
import secrets
import shutil
import threading
from datetime import UTC, datetime, timedelta
from pathlib import Path

from odoo import api, fields, models, tools
from odoo.exceptions import UserError
from vendor_cli import ProviderCLI, login_url

TOOL = Path("/opt/waveacross/tools/tmeet")


class Tencent(ProviderCLI):
    read_timeout = 15

    def executable(self, provider):
        return TOOL

    def environment(self, path):
        env = super().environment(path)
        env["HOME"] = str(path)
        return env

    def preview(self, path, key):
        minutes = self.minutes(path, key)
        tasks = minutes["todos"]
        if tasks is None:
            tasks = self.optional(path, key, "todos").get("todos")
        todos = []
        for task in tasks if isinstance(tasks, list) else []:
            if isinstance(task, dict) and isinstance(task.get("content"), str) and task["content"].strip():
                people = task.get("executorList") or []
                names = [p["nick"] for p in people if isinstance(p, dict) and isinstance(p.get("nick"), str)]
                todos.append({"text": task["content"], "names": "、".join(names)})
        timeline = self.optional(path, key, "timeline")
        parts = timeline.get("timeline") or timeline.get("chapters") or timeline.get("timeline_list")
        chapters = []
        for part in parts if isinstance(parts, list) else []:
            if not isinstance(part, dict):
                continue
            title = part.get("title") or part.get("summary")
            when = part.get("start_time")
            if isinstance(title, str) and isinstance(when, (str, int)):
                chapters.append({"time": str(when), "title": title})
        return {"minute": minutes["minute"], "tasks": todos, "chapters": chapters}

    def optional(self, path, key, action):
        try:
            return self.content(path, key, action)
        except (OSError, ValueError):
            return {}


cli = Tencent()


def profile(key):
    if not re.fullmatch("[0-9a-f]{48}", key):
        raise ValueError("Invalid CLI profile")
    return Path(tools.config["data_dir"]) / "waveacross-tmeet" / key


def forget(key):
    path = profile(key)
    if not path.is_dir():
        return
    try:
        cli.run("tencent", path, ["auth", "logout"], lambda line: None)
    except (OSError, ValueError):
        pass
    shutil.rmtree(path, ignore_errors=True)


def begin_login():
    # Only the official CLI sees the vendor tokens. No Odoo cursor crosses threads.
    key = secrets.token_hex(24)
    path = profile(key)
    path.mkdir(parents=True, mode=0o700)
    ready = threading.Event()
    links = []

    def observe(line):
        link = login_url(line, "tencent")
        if link and not links:
            links.append(link)
            ready.set()

    def run():
        try:
            cli.run("tencent", path, ["auth", "login", "--no-browser"], observe)
            (path / "connected").touch()
        except (OSError, ValueError):
            (path / "failed").touch()
        finally:
            ready.set()

    threading.Thread(target=run, daemon=True).start()
    ready.wait(12)
    if not links:
        raise UserError("无法打开腾讯会议授权，请稍后重试。")
    return key, links[0]


class RecordingSource(models.Model):
    _inherit = "waveacross.source"

    @api.model
    def _tencent_enabled(self):
        try:
            return TOOL.is_file()
        except PermissionError:
            return False

    @api.model
    def _personal_meetings(self, member):
        self.env["waveacross.verification"]._check_current(member)
        return self.sudo().search(
            [
                ("provider", "=", "tencent"),
                ("membership_id", "=", member.id),
                ("operator_id", "=", member.user_id.id),
                ("state", "=", "active"),
                ("organization_id", "=", member.organization_id.id),
            ],
            limit=1,
        )

    @api.model
    def _connect_meetings(self, member, key):
        org = member.organization_id
        org._lock()
        member.invalidate_recordset()
        if self._personal_meetings(member) or not (profile(key) / "connected").is_file():
            raise UserError("请重新检查腾讯会议连接。")
        self.sudo().create(
            {
                "organization_id": org.id,
                "operator_id": member.user_id.id,
                "membership_id": member.id,
                "provider": "tencent",
                "account": key,
                "name": "腾讯会议",
                "state": "active",
                "since": fields.Datetime.now(),
            }
        )
        org._log(member.user_id, "连接个人腾讯会议", member)

    def _share_minutes(self, member, record, body):
        org = member.organization_id
        org._lock()
        member.invalidate_recordset()
        if self != self._personal_meetings(member):
            raise UserError("连接已变更，请重新预览。")
        at = datetime.fromisoformat(record["at"]).astimezone(UTC).replace(tzinfo=None)
        messages = self.env["waveacross.source.message"].sudo()
        previous = messages.search([("source_id", "=", self.id), ("external_id", "=", record["id"])], limit=1)
        now = fields.Datetime.now()
        if previous:
            if (
                previous.recording_paused
                or previous.body != body
                or previous.recording_title != record["title"]
                or previous.sent_at != at
            ):
                previous._revise(body, now)
            previous.write(
                {
                    "recording_paused": False,
                    "recording_title": record["title"],
                    "sent_at": at,
                    "verified_at": now,
                }
            )
            item = previous
        else:
            item = messages._append(
                self, record["id"], body, at, now, recording_title=record["title"], verified_at=now
            )
        org._log(member.user_id, "共享腾讯会议纪要", member, str(item.id))
        return item

    def _stop(self, reason):
        keys = self.filtered(lambda r: r.provider == "tencent" and r.state != "stopped").mapped("account")
        super()._stop(reason)
        for key in keys:
            self.env.cr.postcommit.add(
                lambda key=key: threading.Thread(target=forget, args=(key,), daemon=True).start()
            )

    @api.autovacuum
    def _clean_tencent(self):
        base = profile("0" * 48).parent
        if not base.is_dir():
            return
        active = set(
            self.sudo().search([("provider", "=", "tencent"), ("state", "=", "active")]).mapped("account")
        )
        for folder in base.iterdir():
            if (
                re.fullmatch("[0-9a-f]{48}", folder.name)
                and folder.name not in active
                and datetime.fromtimestamp(folder.stat().st_mtime, UTC)
                < datetime.now(UTC) - timedelta(hours=1)
            ):
                forget(folder.name)


class Recording(models.Model):
    _inherit = "waveacross.source.message"

    recording_paused = fields.Boolean(copy=False)
    verified_at = fields.Datetime(index=True, copy=False)

    @api.model
    def _check_recordings(self):
        # Re-read only previously shared summaries. Never publish changed text silently.
        due = self.sudo().search(
            [
                ("source_id.provider", "=", "tencent"),
                ("source_id.state", "=", "active"),
                ("withdrawn", "=", False),
                ("verified_at", "<", fields.Datetime.now() - timedelta(minutes=15)),
            ],
            order="verified_at, id",
            limit=5,
        )
        for index, item in enumerate(due):
            source = item.source_id
            if source in source._visible(source.organization_id):
                try:
                    body = cli.minutes(profile(source.account), item.external_id)["minute"]
                except (OSError, ValueError):
                    body = None
                if body is not None and body != item.body:
                    item._revise(False, fields.Datetime.now())
                elif item.recording_paused != (body is None):
                    item.recording_paused = body is None
                    source._messages_changed()
                item.verified_at = fields.Datetime.now()
            else:
                source._stop("成员授权已失效")
            if self.env.context.get("ir_cron_progress_id"):
                if not self.env["ir.cron"]._commit_progress(1, remaining=len(due) - index - 1):
                    break


class Membership(models.Model):
    _inherit = "waveacross.membership"

    def _transition(self, operation, **kwargs):
        result = super()._transition(operation, **kwargs)
        if self.sudo().state in ("revoked", "left"):
            self.env["waveacross.source"].sudo().search(
                [
                    ("membership_id", "=", self.id),
                    ("state", "=", "active"),
                ]
            )._stop("成员已离开组织")
        return result
