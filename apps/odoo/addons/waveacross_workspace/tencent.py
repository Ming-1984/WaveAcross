"""Personal Tencent Meeting authorization and explicit, revocable minute sharing."""

import re
import secrets
import shutil
import threading
from datetime import UTC, datetime, timedelta
from pathlib import Path

from odoo import api, fields, models, tools
from odoo.exceptions import UserError
from waveacross_runtime.vendor_cli import ProviderCLI, TencentDailyLimit, identifier, login_url, moment

from .recordings import RateLimited

TOOL = Path("/opt/waveacross/tools/tmeet")
NOTE_PREFIX = "yuanbao:"


class Tencent(ProviderCLI):
    read_timeout = 15

    def run(self, *args, **kwargs):
        try:
            return super().run(*args, **kwargs)
        except TencentDailyLimit as exc:
            # The provider gives no reset timestamp. Recheck the next China calendar day.
            now = datetime.now(UTC)
            tomorrow = (now + timedelta(hours=8, days=1)).date()
            reset = datetime.combine(tomorrow, datetime.min.time(), UTC) - timedelta(hours=8)
            raise RateLimited(max(1, (reset - now).total_seconds())) from exc

    def executable(self, provider):
        return TOOL

    def environment(self, path):
        env = super().environment(path)
        env["HOME"] = str(path)
        return env

    @staticmethod
    def note_rows(notes, title="", meeting_at=""):
        for note in notes:
            if not isinstance(note, dict):
                continue
            try:
                key = identifier(note.get("minute_id"))
            except ValueError:
                continue
            yield {"id": NOTE_PREFIX + key, "title": str(note.get("subject") or title or "元宝笔记")[:160],
                   "at": moment(note.get("minute_start_time")) or meeting_at, "pending": False, "yuanbao": True}

    def notes(self, path, window, cursor=""):
        args = ["minutes", "search", "--start", window[0], "--end", window[1], "--page-size", "20"]
        if cursor:
            args.extend(["--page-token", cursor])
        data = self.run("tencent", path, args)
        return {"items": list(self.note_rows(self.items(data, "minutes"))), "next": self.next_cursor(data, cursor)}

    def minutes(self, path, key):
        if not key.startswith(NOTE_PREFIX):
            return super().minutes(path, key)
        note_id = identifier(key.removeprefix(NOTE_PREFIX))
        data = self.run("tencent", path, ["minutes", "get", "--minute-id", note_id, "--todos=false"])
        matches = [row for row in self.items(data, "minutes") if row.get("minute_id") == note_id]
        if len(matches) != 1:
            raise ValueError("腾讯会议未返回指定的元宝笔记。")
        fields_text = (matches[0].get("overview"), matches[0].get("summary_points"))
        body = "\n\n".join(dict.fromkeys(v.strip() for v in fields_text if isinstance(v, str) and v.strip()))
        if not body or len(body) > 150000:
            raise ValueError("暂时没有可读取的元宝笔记。")
        return {"minute": body, "todos": []}

    def ended_meetings(self, path, cursor=""):
        args = ["meeting", "list-ended", "--page-size", "20"]
        if cursor:
            args.extend(["--page-token", cursor])
        data = self.run("tencent", path, args)
        meetings = []
        for row in self.items(data, "meeting_info_list"):
            title = str(row.get("subject") or "腾讯会议")[:160]
            records = []
            supplied = row.get("records")
            for record in supplied if isinstance(supplied, list) else []:
                if not isinstance(record, dict) or record.get("permission_status") != "can_view":
                    continue
                if not str(record.get("state", "")).startswith("转码完成"):
                    continue
                try:
                    key = identifier(record.get("record_file_id"))
                except ValueError:
                    continue
                records.append({"id": key, "title": str(record.get("subject") or title)[:160],
                                "at": moment(record.get("media_start_time")), "pending": False})
            at = moment(row.get("start_time"))
            if isinstance(row.get("minutes"), list):
                records.extend(self.note_rows(row["minutes"], title, at))
            meetings.append({"title": title, "at": at, "records": records})
        return {"items": meetings, "next": self.next_cursor(data, cursor)}

    def preview(self, path, key):
        minutes = self.minutes(path, key)
        if key.startswith(NOTE_PREFIX):
            return {"minute": minutes["minute"], "tasks": [], "chapters": []}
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
        except RateLimited:
            raise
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
    cancelled = path / "cancelled"

    def observe(line):
        link = login_url(line, "tencent")
        if link and not links:
            links.append(link)
            ready.set()

    def run():
        try:
            cli.run("tencent", path, ["auth", "login", "--no-browser"], observe, cancelled=cancelled.exists)
            if not cancelled.exists():
                (path / "connected").touch()
        except (OSError, ValueError):
            (path / "failed").touch()
        finally:
            ready.set()

    threading.Thread(target=run, daemon=True).start()
    ready.wait(12)
    if not links:
        cancelled.touch()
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

    def _read_recording(self, item):
        if self.provider == "tencent":
            now = fields.Datetime.now()
            if self.read_after and self.read_after > now:
                raise RateLimited((self.read_after - now).total_seconds())
            return cli.minutes(profile(self.account), item.external_id)["minute"]
        return super()._read_recording(item)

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
