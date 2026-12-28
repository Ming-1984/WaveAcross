"""Read Telegram Bot API updates for an operator-provisioned, dedicated bot."""
from contextlib import closing
from http.client import HTTPSConnection, HTTPException
import json
from pathlib import Path
import re


class Unavailable(Exception):
    """A diagnostic safe to show without a URL or provider response."""


class ChannelLost(Unavailable):
    """Telegram no longer allows the bot to check this group."""


def configured_token():
    try:
        token = Path("/run/secrets/telegram_bot").read_text(encoding="ascii").strip()
    except (OSError, UnicodeError):
        return ""
    return token if re.fullmatch(r"[1-9][0-9]{4,19}:[A-Za-z0-9_-]{20,128}", token) else ""


class Telegram:
    def __init__(self):
        self._token = configured_token()
        if not self._token:
            raise Unavailable("本机尚未配置 Telegram 机器人。")
        self.bot = self._token.split(":")[0]

    def call(self, method, **payload):
        # Bot API URLs carry the bot token. Never log the request or follow redirects.
        try:
            with closing(HTTPSConnection("api.telegram.org", timeout=6)) as client:
                client.request("POST", "/bot" + self._token + "/" + method, json.dumps(payload).encode(),
                               {"Content-Type": "application/json"})
                response = client.getresponse()
                if response.status in (401, 404):
                    raise Unavailable("部署者需要更新 Telegram 机器人凭据。")
                if response.status in (400, 403) and method in ("getChatMember", "getChatAdministrators"):
                    raise ChannelLost("无法再核对该群权限，请重新连接。")
                if response.status == 409:
                    raise Unavailable("此机器人已有其他收件服务，请使用专用机器人。")
                if response.status != 200:
                    raise Unavailable("Telegram 暂不可用，请检查机器人权限。")
                raw = response.read(2_000_001)
                if len(raw) <= 2_000_000:
                    data = json.loads(raw)
                    if isinstance(data, dict) and data.get("ok") is True:
                        return data["result"]
        except (OSError, HTTPException, ValueError, KeyError):
            pass
        raise Unavailable("暂时无法读取 Telegram，请稍后重试。")

    def identity(self):
        me = self.call("getMe")
        if not me.get("is_bot") or str(me.get("id")) != self.bot or not me.get("can_join_groups"):
            raise Unavailable("机器人不允许加入群组。")
        if self.call("getWebhookInfo").get("url"):
            raise Unavailable("此机器人已配置 Webhook，请使用其他专用机器人。")
        return me

    def updates(self, offset):
        return self.call("getUpdates", offset=offset, limit=50, timeout=0,
                         allowed_updates=["message", "edited_message", "my_chat_member"])

    def authorized(self, chat, actor):
        operators = self.call("getChatAdministrators", chat_id=chat)
        return any(str(entry["user"]["id"]) == actor and entry["status"] in ("creator", "administrator")
                   for entry in operators)


def group_start(text, username):
    match = re.fullmatch(r"/start@" + re.escape(username) + r" ([A-Za-z0-9_-]{32})", text, re.I)
    return match.group(1) if match else None
