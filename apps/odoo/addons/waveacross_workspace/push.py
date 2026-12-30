"""Opt-in member reminders. Never register a portal device as an Odoo inbox."""
import json
import re
from datetime import timedelta

import requests
from cryptography.hazmat.primitives.asymmetric import ec
from werkzeug.exceptions import BadRequest, NotFound, ServiceUnavailable

from odoo import api, fields, models
from odoo.addons.mail.tools.jwt import base64_decode_with_padding, generate_vapid_keys
from odoo.addons.mail.tools.web_push import DeviceUnreachableError, push_to_end_point
from odoo.exceptions import AccessError
from odoo.http.session import session_store
from odoo.tools import SQL

from .portal import published, reminder_target, resolve_topics

PUBLIC = "waveacross.push_public"
PRIVATE = "waveacross.push_private"
# Browser delivery services only. Redirects must stay disabled.
ENDPOINT = re.compile(
    r"https://(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|"
    r"(?:[a-z0-9-]+\.)?push\.apple\.com|(?:[a-z0-9-]+\.)?notify\.windows\.com)"
    r"/[a-zA-Z0-9_./:=-]{1,1800}"
)


def subscription_data(raw):
    if not isinstance(raw, str) or len(raw) > 2500:
        raise BadRequest()
    try:
        sub = json.loads(raw)
        endpoint = sub["endpoint"]
        key, auth = sub["keys"]["p256dh"], sub["keys"]["auth"]
        if not (ENDPOINT.fullmatch(endpoint) and re.fullmatch(r"[A-Za-z0-9_-]{87}", key)
                and re.fullmatch(r"[A-Za-z0-9_-]{22}", auth)):
            raise BadRequest()
        ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), base64_decode_with_padding(key))
    except (ValueError, TypeError, KeyError, RecursionError) as exc:
        raise BadRequest() from exc
    return {"endpoint": endpoint, "keys": json.dumps({"p256dh": key, "auth": auth})}


class PushSession(requests.Session):
    """Odoo signs and encrypts. Intercept rejected deliveries before its URL logger."""

    def post(self, url, **kwargs):
        if not ENDPOINT.fullmatch(url):
            raise DeviceUnreachableError()
        response = super().post(url, allow_redirects=False, **kwargs)
        if response.status_code in (404, 410):
            raise DeviceUnreachableError()
        if response.status_code != 201:
            raise requests.RequestException()
        return response


class PushDevice(models.Model):
    _name = "waveacross.push.device"
    _description = "成员设备提醒"
    _log_access = False

    user_id = fields.Many2one("res.users", required=True, index=True, ondelete="cascade")
    session_identifier = fields.Char(required=True)
    endpoint = fields.Char(required=True)
    keys = fields.Char(required=True)
    through = fields.Datetime(required=True)
    retry_at = fields.Datetime()
    last_id = fields.Many2one("waveacross.followup", ondelete="set null", index="btree_not_null")
    _session = models.Constraint("UNIQUE(session_identifier)", "当前设备已开启提醒。")
    _endpoint = models.Constraint("UNIQUE(endpoint)", "此浏览器已开启提醒。")

    @api.model
    def _init_push_keys(self):
        params = self.env["ir.config_parameter"].sudo()
        if not params.get_str(PUBLIC):
            private, public = generate_vapid_keys()
            params.set_str(PRIVATE, private)
            params.set_str(PUBLIC, public)

    @api.model
    def _public_key(self):
        return self.env["ir.config_parameter"].sudo().get_str(PUBLIC)

    @api.model
    def _current(self, identifier):
        return self.sudo().search([("session_identifier", "=", identifier), ("user_id", "=", self.env.uid)])

    @api.model
    def _enable(self, identifier, raw):
        if not self.env["waveacross.membership"]._readable_organizations():
            raise AccessError("请先加入组织。")
        values = subscription_data(raw)
        previous = self.sudo().search([("endpoint", "=", values["endpoint"])])
        if previous and previous.keys != values["keys"]:
            raise BadRequest()
        current = self._current(identifier)
        if current and current == previous:
            return
        (current | previous).unlink()
        self.sudo().create(dict(values, user_id=self.env.uid, session_identifier=identifier, through=fields.Datetime.now()))

    def _target(self, row):
        """Resolve both before delivery and on click, without keeping a title or URL."""
        if not row or row.due > fields.Datetime.now():
            return
        member = row.membership_id
        org = member.organization_id
        try:
            self.env["waveacross.verification"].with_user(self.user_id)._check_current(member)
        except AccessError:
            return
        topics = {}
        if row.topic:
            data = published(org, "findings", {"topics": row.topic})
            topics = {card["topic"]: card for card in data["items"]}
        if target := reminder_target(row, topics):
            return target[1]

    def _open_target(self):
        """Keep single clicks direct, but expose other due work in this organization."""
        self.ensure_one()
        row = self.last_id
        if not row or row.due > self.through or not (href := self._target(row)):
            return None
        org = row.membership_id.organization_id
        others = self.env["waveacross.followup"].sudo().search([
            ("membership_id", "=", row.membership_id.id), ("id", "!=", row.id),
            ("due", ">=", self.through - timedelta(days=1)), ("due", "<=", self.through),
        ])
        if others:
            topics = resolve_topics(org, others)
            if any(reminder_target(other, topics) for other in others):
                return f"/my/waveacross/workspace?org={org.external_key}#my-reminders"
        return href + "#followup"

    def _deliver(self, now):
        self.ensure_one()
        if (not self.user_id.active or
                session_store().get_missing_session_identifiers([self.session_identifier])):
            return self.unlink()
        rows = self.env["waveacross.followup"].sudo().search([
            ("membership_id.user_id", "=", self.user_id.id),
            ("due", ">", self.through), ("due", ">=", now - timedelta(days=1)), ("due", "<=", now),
        ], order="due desc, id desc")
        # One generic alert for a burst of reminders, across all the member's groups.
        pending = False
        for row in rows:
            try:
                if self._target(row):
                    break
            except (ServiceUnavailable, NotFound, BadRequest):
                pending = True
        else:
            if pending:
                self.retry_at = now + timedelta(minutes=5)
            else:
                self.through = now
            return
        params = self.env["ir.config_parameter"].sudo()
        try:
            with PushSession() as transport:
                push_to_end_point(
                    base_url=self.get_base_url(), device={"endpoint": self.endpoint, "keys": self.keys},
                    payload="followup", vapid_private_key=params.get_str(PRIVATE),
                    vapid_public_key=params.get_str(PUBLIC), session=transport,
                )
        except DeviceUnreachableError:
            self.unlink()
        except requests.RequestException:
            self.retry_at = now + timedelta(minutes=5)
        else:
            self.write({"through": now, "retry_at": now + timedelta(minutes=5), "last_id": row.id})

    @api.model
    def _notify_due(self):
        now = fields.Datetime.now()
        self.flush_model(["through", "retry_at", "user_id"])
        self.env["waveacross.followup"].flush_model(["membership_id", "due"])
        self.env["waveacross.membership"].flush_model(["user_id"])
        ids = self.env.execute_query(SQL("""
            SELECT d.id FROM waveacross_push_device d
            WHERE (d.retry_at IS NULL OR d.retry_at <= %s) AND EXISTS (
                SELECT 1 FROM waveacross_followup f
                JOIN waveacross_membership m ON m.id = f.membership_id
                WHERE m.user_id = d.user_id AND f.due > d.through AND f.due BETWEEN %s AND %s
            ) ORDER BY d.id LIMIT 51
        """, now, now - timedelta(days=1), now))
        for index, (device_id,) in enumerate(ids[:50], 1):
            device = self.sudo().browse(device_id).try_lock_for_update()
            if device and not (device.retry_at and device.retry_at > now):
                device._deliver(now)
            if self.env.context.get("ir_cron_progress_id"):
                if not self.env["ir.cron"]._commit_progress(1, remaining=len(ids) - index):
                    break

    @api.autovacuum
    def _expire(self):
        devices = self.sudo().search([])
        missing = session_store().get_missing_session_identifiers(devices.mapped("session_identifier"))
        devices.filtered(lambda d: not d.user_id.active or d.session_identifier in missing).unlink()
