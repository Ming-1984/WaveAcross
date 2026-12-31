"""Official CLI process and read-only recording operations shared by the portal and workbench."""

import json
import os
import re
import subprocess
import threading
from contextlib import ExitStack
from tempfile import TemporaryFile
from datetime import UTC, datetime
from time import monotonic
from urllib.parse import urlsplit


def identifier(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.=-]{0,255}", value):
        raise ValueError("来源标识无效。")
    return value


def auth_url(value, provider):
    try:
        uri = urlsplit(value)
        domains = (
            ("meeting.tencent.com", "wemeet.qq.com")
            if provider == "tencent"
            else ("feishu.cn", "larksuite.com", "larkoffice.com")
        )
        if (
            uri.scheme == "https"
            and not uri.username
            and not uri.password
            and uri.port in (443, None)
            and any(uri.hostname == d or (uri.hostname or "").endswith("." + d) for d in domains)
        ):
            return value
    except (TypeError, ValueError):
        pass
    return ""


def moment(value):
    if value is None:
        return ""
    try:
        if str(value).isdigit():
            number = int(value)
            if number > 10**11:
                number /= 1000
            return datetime.fromtimestamp(number, UTC).isoformat()
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return dt.isoformat() if dt.tzinfo else ""
    except (OverflowError, ValueError, OSError):
        return ""


def login_url(line, p):
    value = ""
    if line.startswith("{"):
        try:
            value = json.loads(line).get("verification_uri_complete", "")
        except (ValueError, AttributeError):
            pass
    else:
        match = re.fullmatch(r"(?:authorize url:\s*)?(https://\S+)", line, re.IGNORECASE)
        if match:
            value = match.group(1)
    return auth_url(value, p)


class TencentDailyLimit(ValueError):
    """Tencent error 500246 applies to the account's daily CLI usage."""


class ProviderCLI:
    read_timeout = 40

    def environment(self, path):
        path.mkdir(parents=True, exist_ok=True, mode=0o700)
        # Do not inherit a host's personal tokens, app credentials, or agent configuration.
        env = {
            k: v
            for k, v in os.environ.items()
            if k.upper()
            in {
                "SYSTEMROOT",
                "WINDIR",
                "SYSTEMDRIVE",
                "PATH",
                "PATHEXT",
                "USERPROFILE",
                "LOCALAPPDATA",
                "APPDATA",
                "TEMP",
                "TMP",
                "HOME",
                "LANG",
                "LC_ALL",
                "HTTPS_PROXY",
                "HTTP_PROXY",
                "NO_PROXY",
                "SSL_CERT_FILE",
            }
        }
        env.update(
            TMEET_CLI_CONFIG_DIR=str(path / "config"),
            TMEET_CLI_DATA_DIR=str(path / "data"),
            LARKSUITE_CLI_CONFIG_DIR=str(path / "lark"),
            NO_COLOR="1",
        )
        return env

    def run(self, provider, path, args, observe=None, *, cancelled=None):
        exe = self.executable(provider)
        if not exe.is_file():
            raise ValueError("本机尚未安装此官方工具，请由本机管理员运行官方工具安装器。")
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        with ExitStack() as stack:
            diagnostics = stack.enter_context(TemporaryFile()) if provider == "tencent" and not observe else None
            error_output = diagnostics if diagnostics is not None else subprocess.DEVNULL
            process = stack.enter_context(subprocess.Popen(
                [str(exe), *args],
                cwd=path if path.exists() else None,
                env=self.environment(path),
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT if observe else error_output,
                creationflags=flags,
            ))
            # The CLI can be silent while waiting for consent. Observe a
            # cancellation even while stdout.readline is blocked.
            deadline = monotonic() + (330 if observe else self.read_timeout)
            finished = threading.Event()

            def watch():
                while not finished.is_set():
                    remaining = deadline - monotonic()
                    if remaining <= 0 or (cancelled and cancelled()):
                        process.kill()
                        return
                    finished.wait(min(remaining, 0.5) if cancelled else remaining)

            threading.Thread(target=watch, daemon=True).start()
            try:
                if observe:
                    for line in process.stdout:
                        observe(line.decode("utf-8", "replace").strip())
                    raw = b""
                else:
                    raw = process.stdout.read(4_000_001)
                    if len(raw) > 4_000_000:
                        process.kill()
                        raise ValueError("单次返回过大，请缩小选择范围。")
                failed = process.wait() != 0
                if failed and diagnostics is not None:
                    diagnostics.seek(0)
                    for packet in (raw, diagnostics.read(8192)):
                        if not packet or len(packet) > 8192:
                            continue
                        try:
                            error = json.loads(packet)
                        except (ValueError, UnicodeError):
                            continue
                        if isinstance(error, dict) and str(error.get("code")) == "500246":
                            raise TencentDailyLimit("腾讯会议今日 CLI 使用次数已达上限。")
                if failed:
                    raise ValueError("官方工具未完成操作。请检查网络、账号权限和授权状态后重试。")
            finally:
                finished.set()
        if raw:
            try:
                result = json.loads(raw)
                if provider == "tencent" and isinstance(result, dict) and str(result.get("code")) == "500246":
                    raise TencentDailyLimit("腾讯会议今日 CLI 使用次数已达上限。")
                if not isinstance(result, dict) or result.get("ok") is False or result.get("code", 0) != 0:
                    raise ValueError()
                payload = result.get("data", result)
                if not isinstance(payload, dict):
                    raise ValueError()
                return payload
            except TencentDailyLimit:
                raise
            except (ValueError, UnicodeError):
                raise ValueError("官方工具未返回有效资料。") from None
        return {}

    @staticmethod
    def items(data, field):
        if (
            not isinstance(data, dict)
            or not isinstance(data.get(field), list)
            or not all(isinstance(row, dict) for row in data[field])
        ):
            raise ValueError("官方工具返回了无法识别的资料列表。")
        return data[field]

    @staticmethod
    def next_cursor(data, current):
        token = data.get("next_page_token") or (data.get("page_token") if data.get("has_more") else "") or ""
        if (
            token
            and (not isinstance(token, str) or token == current or len(token) > 2048)
            or data.get("has_more")
            and not token
        ):
            raise ValueError("原厂分页无法继续，请刷新列表。")
        return token

    def recordings(self, path, cursor="", *, window=None, page_size=20):
        args = ["record", "search", "--page-size", str(page_size)]
        if window:
            args += ["--start", window[0], "--end", window[1]]
        if cursor:
            args += ["--page-token", cursor]
        data = self.run("tencent", path, args)
        rows = []
        for record in self.items(data, "records"):
            key = record.get("record_file_id")
            # Missing readiness flags allow a manual preview but never a background notification.
            if not key or (window and record.get("has_smart_minutes") is not True):
                continue
            title = (
                record.get("meeting_subject")
                or record.get("subject")
                or record.get("record_name")
                or record.get("file_name")
                or "会议录制"
            )
            rows.append(
                {
                    "id": identifier(key),
                    "title": str(title)[:160],
                    "at": moment(record.get("record_start_time") or record.get("start_time")),
                    "pending": record.get("has_smart_minutes") is False,
                }
            )
        return {"items": rows, "next": self.next_cursor(data, cursor)}

    def content(self, path, key, action):
        return self.run(
            "tencent", path, ["record", "content", "--action", action, "--record-file-id", identifier(key)]
        )

    def minutes(self, path, key):
        record = self.content(path, key, "minutes").get("meeting_minute")
        body = record.get("minute") if isinstance(record, dict) else None
        if not isinstance(body, str) or not body.strip() or len(body) > 150000:
            raise ValueError("暂时没有可读取的会议纪要。")
        return {"minute": body.strip(), "todos": record.get("todos")}
