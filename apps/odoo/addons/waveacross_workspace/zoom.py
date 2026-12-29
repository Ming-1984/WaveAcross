"""Zoom user authorization and read-only AI Companion meeting summaries."""

import base64
import hashlib
import re
import secrets
from datetime import timedelta
from urllib.parse import quote, urlencode, urlsplit

import requests

from odoo import api, fields, models
from odoo.exceptions import UserError

from .meet import instant, excerpt
from .verification import revision

ROOT = "/my/waveacross/sources/zoom"
CALLBACK = ROOT + "/callback"
SCOPES = {"meeting:read:list_summaries", "meeting:read:summary"}


def config(env):
    settings = env["ir.config_parameter"].sudo()
    url = urlsplit(settings.get_str("web.base.url") or "")
    if url.scheme == "http" and url.hostname == "127.0.0.1":
        client, secret = settings.get_str("waveacross.zoom_public_id"), None
    elif url.scheme == "https" and url.hostname:
        client = settings.get_str("waveacross.zoom_client_id")
        secret = settings.get_str("waveacross.zoom_client_secret")
        if not secret:
            return
    else:
        return
    if client and not url.username and not url.password:
        return client, secret, f"{url.scheme}://{url.netloc}" + CALLBACK


def authorize(settings, pending):
    client, secret, redirect = settings
    params = dict(client_id=client, redirect_uri=redirect, response_type="code", state=pending["nonce"])
    pending.update(client=client, uri=redirect)
    if not secret:
        verifier = pending["verifier"] = secrets.token_urlsafe(48)
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
        params.update(code_challenge_method="S256", code_challenge=challenge)
    return "https://zoom.us/oauth/authorize?" + urlencode(params)


def exchange(settings, **data):
    client, secret, _ = settings
    if not secret:
        data["client_id"] = client
    response = requests.post("https://zoom.us/oauth/token", auth=(client, secret) if secret else None,
                             data=data, timeout=8, allow_redirects=False)
    payload = response.json()
    if not isinstance(payload, dict) or response.status_code != 200:
        if isinstance(payload, dict) and payload.get("error") in ("invalid_grant", "invalid_client"):
            raise PermissionError("Zoom authorization expired")
        raise OSError("Zoom authorization unavailable")
    if not all(isinstance(payload.get(k), str) and payload[k] for k in ("access_token", "refresh_token", "scope")):
        raise ValueError("Missing Zoom grant")
    if set(payload["scope"].split()) != SCOPES:
        raise PermissionError("Expected only the two user-level summary scopes")
    seconds = payload.get("expires_in")
    if not isinstance(seconds, int) or seconds <= 60:
        raise ValueError("Invalid Zoom expiry")
    return {"access": payload["access_token"], "refresh": payload["refresh_token"],
            "expires": fields.Datetime.now() + timedelta(seconds=seconds - 60)}


def meeting(row):
    if (not isinstance(row, dict) or not isinstance(row.get("meeting_uuid"), str)
            or not re.fullmatch(r"[A-Za-z0-9_+/=-]{1,128}", row["meeting_uuid"])):
        raise ValueError("Invalid Zoom meeting instance")
    start = instant(row.get("meeting_start_time"))
    end = instant(row.get("meeting_end_time"))
    created = instant(row.get("summary_created_time"))
    title = row.get("meeting_topic")
    if end < start or not isinstance(title, str) or not title.strip():
        raise ValueError("Incomplete Zoom meeting")
    return {"id": row["meeting_uuid"], "at": start.isoformat(), "title": title.strip(),
            "created": created.isoformat(), "end": end.isoformat(), "pending": False}


def notes(data):
    # Zoom's unified field supersedes both the original and edited legacy fields.
    # Keep source lines as plain text. Do not render third-party Markdown or HTML.
    content = data.get("summary_content")
    if not isinstance(content, str):
        raise ValueError("Missing Zoom summary")
    sections = [line.strip() for line in content.splitlines() if line.strip()]
    return [{"id": revision([i, text]), "text": text, "offset": ""} for i, text in enumerate(sections)]


class ZoomReader:
    def __init__(self, access):
        self.access = access

    def get(self, path, **params):
        response = requests.get("https://api.zoom.us/v2/" + path, params=params, timeout=8,
                                headers={"Authorization": "Bearer " + self.access}, allow_redirects=False)
        if response.status_code in (404, 410):
            raise FileNotFoundError("Zoom summary removed")
        if response.status_code in (401, 403):
            raise PermissionError("Zoom access denied")
        if response.status_code != 200:
            raise OSError("Zoom unavailable")
        data = response.json()
        if not isinstance(data, dict):
            raise ValueError("Invalid Zoom response")
        return data

    def conferences(self, token="", *, window=None, size=15):
        params = {"time_filter_field": "summary_created_time", "page_size": size}
        if window:
            params.update(zip(("from", "to"), (stamp.isoformat() + "Z" for stamp in window)))
        if token:
            params["next_page_token"] = token
        data = self.get("users/me/meeting_summaries", **params)
        cursor = data.get("next_page_token", "")
        if not isinstance(data.get("summaries"), list) or not isinstance(cursor, str) or (token and token == cursor):
            raise ValueError("Incomplete Zoom page")
        return {"items": [meeting(row) for row in data["summaries"]], "next": cursor}

    def transcript(self, record):
        key = record["id"]
        encoded = quote(key, safe="")
        if key.startswith("/") or "//" in key:
            encoded = quote(encoded, safe="")
        data = self.get(f"meetings/{encoded}/meeting_summary")
        current = meeting(data)
        if current["id"] != key or instant(current["at"]) != instant(record["at"]) or current["title"] != record["title"]:
            raise ValueError("Zoom meeting changed")
        return notes(data)


class ZoomGrant(models.Model):
    """One rotating grant per user and app. Never return tokens to the portal."""

    _name = "waveacross.zoom.grant"
    _description = "个人 Zoom 授权"
    _log_access = False

    user_id = fields.Many2one("res.users", required=True, ondelete="cascade")
    client = fields.Char(required=True)
    access = fields.Char(copy=False, prefetch=False, groups="base.group_system")
    refresh = fields.Char(copy=False, prefetch=False, groups="base.group_system")
    revoked = fields.Boolean(default=False, copy=False)
    expires = fields.Datetime(copy=False)
    _one = models.UniqueIndex("(user_id, client) WHERE revoked IS NOT TRUE", "此用户已经连接 Zoom。")

    @api.model
    def _current(self, client):
        return self.sudo().search([("user_id", "=", self.env.uid), ("client", "=", client), ("revoked", "=", False)], limit=1)

    def _token(self, settings):
        self.ensure_one()
        if not self.refresh or not settings or self.client != settings[0]:
            raise PermissionError("Zoom needs authorization")
        if self.expires > fields.Datetime.now():
            return self.access
        # Refresh is irreversible at the provider. Persist the rotated token
        # independently of the caller's page transaction and its savepoint.
        with self.env.registry.cursor() as cr:
            grant = self.with_env(self.env(cr=cr)).exists()
            if not grant:
                raise PermissionError("Disconnected Zoom account")
            grant.lock_for_update()
            if grant.refresh and grant.expires <= fields.Datetime.now():
                try:
                    grant.write(exchange(settings, grant_type="refresh_token", refresh_token=grant.refresh))
                except PermissionError:
                    grant.write({"revoked": True, "access": False, "refresh": False})
            access = grant.access
        if not access:
            raise PermissionError("Zoom needs authorization")
        return access


class ZoomSource(models.Model):
    _inherit = "waveacross.source"

    zoom_grant_id = fields.Many2one("waveacross.zoom.grant", copy=False, ondelete="set null", index=True)

    @api.model
    def _connect_zoom(self, member, settings, tokens=None):
        org = member.organization_id
        org._lock()
        member.invalidate_recordset()
        if self._personal_meetings(member, "zoom") or member.user_id.id != self.env.uid or config(self.env) != settings:
            raise UserError("连接已变化，请重新选择。")
        grants = self.env["waveacross.zoom.grant"]
        grant = grants._current(settings[0])
        if tokens and not grant:
            grant = grants.sudo().create(dict(tokens, user_id=self.env.uid, client=settings[0]))
        elif not grant or tokens or not grant.refresh:
            raise UserError("请先断开已失效的 Zoom 连接。")
        grant.lock_for_update()
        source = self.sudo().create({
            "provider": "zoom", "organization_id": org.id, "membership_id": member.id,
            "operator_id": member.user_id.id, "name": "Zoom", "state": "active",
            "account": settings[0], "zoom_grant_id": grant.id, "since": fields.Datetime.now(),
        })
        org._log(member.user_id, "连接个人 Zoom", member)
        return source

    def _zoom_reader(self):
        self.ensure_one()
        if (self.provider != "zoom" or self.state != "active" or not self.zoom_grant_id
                or self.zoom_grant_id.user_id != self.operator_id or self.zoom_grant_id.client != self.account):
            raise PermissionError("Invalid Zoom connection")
        return ZoomReader(self.zoom_grant_id._token(config(self.env)))

    def _stop(self, reason):
        grants = self.sudo().mapped("zoom_grant_id")
        super()._stop(reason)
        for grant in grants:
            grant.lock_for_update()
            if not self.sudo().search_count([("zoom_grant_id", "=", grant.id), ("state", "=", "active")]):
                grant.unlink()

    def _read_recording(self, item):
        if self.provider != "zoom":
            return super()._read_recording(item)
        row = {"id": item.external_id, "at": item.sent_at.isoformat() + "Z", "title": item.recording_title}
        try:
            current = self._zoom_reader().transcript(row)
        except FileNotFoundError:
            return ""
        ids = set(item.meet_entries or [])
        selected = [note for note in current if note["id"] in ids]
        return excerpt(selected) if len(selected) == len(ids) else ""
