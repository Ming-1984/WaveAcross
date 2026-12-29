"""Shared meeting lifecycle, source rechecks and private reminders."""
from datetime import UTC, datetime, timedelta

from odoo import api, fields, http, models
from odoo.exceptions import UserError
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound

from .portal import PRIVATE, ResearchWorkspace, local_time

HEADERS = PRIVATE + [("Referrer-Policy", "no-referrer")]


class RateLimited(OSError):
    def __init__(self, seconds):
        super().__init__("Please retry later")
        self.delay = timedelta(seconds=seconds)


class ConsentExpired(PermissionError):
    """The provider explicitly rejected a stored grant."""


class RecordingSource(models.Model):
    _inherit = "waveacross.source"

    @api.model
    def _personal_meetings(self, member, provider="tencent"):
        self.env["waveacross.verification"]._check_current(member)
        return self.sudo().search(
            [
                ("provider", "=", provider),
                ("membership_id", "=", member.id),
                ("operator_id", "=", member.user_id.id),
                ("state", "=", "active"),
                ("organization_id", "=", member.organization_id.id),
            ],
            limit=1,
        )

    def _read_recording(self, item):
        raise ValueError("Unsupported meeting provider")

    def _share_minutes(self, member, record, body):
        org = member.organization_id
        org._lock()
        member.invalidate_recordset()
        if self != self._personal_meetings(member, self.provider):
            raise UserError("连接已变更，请重新预览。")
        at = datetime.fromisoformat(record["at"]).astimezone(UTC).replace(tzinfo=None)
        messages = self.env["waveacross.source.message"].sudo()
        previous = messages.search([("source_id", "=", self.id), ("external_id", "=", record["id"])], limit=1)
        now = fields.Datetime.now()
        cities = record.get("venues") or False
        if previous:
            if (
                previous.recording_paused
                or previous.body != body
                or previous.recording_title != record["title"]
                or previous.sent_at != at
                or previous.recording_cities != cities
            ):
                previous._revise(body, now)
            previous.write(
                {
                    "recording_paused": False,
                    "recording_title": record["title"],
                    "recording_cities": cities,
                    "sent_at": at,
                    "verified_at": now,
                }
            )
            item = previous
        else:
            item = messages._append(
                self, record["id"], body, at, now, recording_title=record["title"], recording_cities=cities,
                verified_at=now
            )
        org._log(member.user_id, "共享" + self._platform() + "纪要", member, str(item.id))
        return item


class Recording(models.Model):
    _inherit = "waveacross.source.message"

    recording_cities = fields.Json(copy=False)
    recording_paused = fields.Boolean(copy=False)
    verified_at = fields.Datetime(index=True, copy=False)

    @api.model
    def _check_recordings(self):
        # Re-read only previously shared summaries. Never publish changed text silently.
        due = self.sudo().search(
            [
                ("source_id.provider", "in", ["tencent", "meet", "zoom", "teams"]),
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
                    body = source._read_recording(item)
                except ConsentExpired:
                    source._stop("个人授权已失效")
                    continue
                except RateLimited as exc:
                    source._defer_reads(exc.delay)
                    body = None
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


def check_current(member, source):
    # Do not display a slow provider result to a member disconnected during the read.
    with request.env.registry.cursor() as cursor:
        env = request.env(cr=cursor)
        current = ResearchWorkspace._trusted(env.uid, env=env, id=member.id)
        if not current or not current.organization_id.owner_id.active or (source and env["waveacross.source"]._personal_meetings(current, source.provider).id != source.id):
            raise NotFound()


class RecordingPortal(http.Controller):
    @http.route(
        "/my/waveacross/recordings/<int:record_id>",
        type="http",
        auth="user",
        website=True,
        methods=["GET", "POST"],
        csrf=True,
        sitemap=False,
    )
    def recording(self, record_id, action="", **kw):
        if not 0 < record_id < 2**31:
            raise NotFound()
        item = request.env["waveacross.source.message"].sudo().browse(record_id).exists()
        if not item or not item.recording_title:
            raise NotFound()
        source = item.source_id
        org = source.organization_id
        member = ResearchWorkspace._trusted(request.env.uid, organization_id=org.id)
        if not member or not source._citation(item.id):
            raise NotFound()
        mine = member == source.membership_id
        reminders = request.env["waveacross.followup"]
        if request.httprequest.method == "POST":
            if action == "withdraw" and (mine or request.env.user == org.owner_id):
                org._lock()
                item._revise(False, item.revision)
                org._log(request.env.user, "撤下" + source._platform() + "纪要", member, str(item.id))
                return request.redirect("/my/waveacross/sources?org=" + org.external_key, code=303)
            try:
                reminders._set(member, False, action, recording=item)
            except UserError:
                raise BadRequest() from None
            return request.redirect(f"/my/waveacross/recordings/{item.id}#followup", code=303)
        return request.render(
            "waveacross_workspace.recording",
            {
                "organization": org,
                "item": item,
                "can_withdraw": mine or request.env.user == org.owner_id,
                "reminder": reminders._mine(member, recordings=item.ids),
                "local_time": local_time,
            },
            headers=HEADERS,
        )
