"""Shared meeting lifecycle, source rechecks and private reminders."""
import base64
import hashlib
from datetime import UTC, datetime, timedelta
from http.client import HTTPException
from urllib.parse import urlencode

from odoo import api, fields, http, models
from odoo.exceptions import UserError
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound
from urllib3.exceptions import InvalidHeader
from urllib3.util.retry import Retry

from .recap import PAGE, review_requests, select_messages
from .verification import revision
from .portal import PRIVATE, ResearchWorkspace, local_time, meeting_page, reminder_anchor

HEADERS = PRIVATE + [("Referrer-Policy", "no-referrer")]


def pkce_challenge(verifier):
    return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")


class RateLimited(OSError):
    def __init__(self, seconds):
        super().__init__("Please retry later")
        self.delay = timedelta(seconds=seconds)

    @classmethod
    def from_response(cls, response):
        try:
            delay = Retry().get_retry_after(response)
        except (InvalidHeader, ValueError, OverflowError):
            delay = None
        return cls(60 if delay is None else max(1, min(delay, 2**31 - 1)))


class ConsentExpired(PermissionError):
    """The provider explicitly rejected a stored grant."""


class RecordingSource(models.Model):
    _inherit = "waveacross.source"

    def _check_read_after(self):
        self.ensure_one()
        now = fields.Datetime.now()
        if self.read_after and self.read_after > now:
            raise RateLimited((self.read_after - now).total_seconds())

    @api.model
    def _personal_meetings(self, member, provider="tencent"):
        return self._personal_meeting_connections(member, [provider], limit=1)

    @api.model
    def _personal_meeting_connections(self, member, providers, limit=None):
        self.env["waveacross.verification"]._check_current(member)
        return self.sudo().search(
            [
                ("provider", "in", providers),
                ("membership_id", "=", member.id),
                ("operator_id", "=", member.user_id.id),
                ("state", "=", "active"),
                ("organization_id", "=", member.organization_id.id),
            ],
            limit=limit,
        )

    def _read_recording(self, item):
        raise ValueError("Unsupported meeting provider")

    def _can_match_recordings(self):
        self.ensure_one()
        return (self.env["ir.config_parameter"].sudo().get_bool("waveacross.topic_matching")
                and self.env["waveacross.publication"].sudo()._owns(self.organization_id))

    def _share_minutes(self, member, record, body, *, recap=False):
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
        item._set_card(recap)
        org._log(member.user_id, "共享" + self._platform() + "纪要", member, str(item.id))
        return item


class Recording(models.Model):
    _inherit = "waveacross.source.message"

    recording_cities = fields.Json(copy=False)
    recording_paused = fields.Boolean(copy=False)
    verified_at = fields.Datetime(index=True, copy=False)

    card_state = fields.Selection([("pending", "待整理"), ("ready", "已整理"), ("failed", "整理失败")],
                                  index="btree_not_null", copy=False)
    card_refs = fields.Json(copy=False)

    def _set_card(self, requested):
        self.ensure_one()
        if requested and self.env["waveacross.call"]._recap_model():
            if self.card_state not in ("pending", "ready"):
                self.write({"card_state": "pending", "card_refs": False})
                self.env.ref("waveacross_workspace.cron_recording_cards").sudo()._trigger()
        elif self.card_state:
            self.write({"card_state": False, "card_refs": False})
            self.source_id._messages_changed(self)

    def _card_lines(self):
        # Use the confirmed body only. The worker does not read the provider preview.
        lines = (self.body or "").split("\n")
        return [{"id": i, "text": line.strip()} for i, line in enumerate(lines) if line.strip()][-PAGE:]

    def _request_rows(self, quote=None):
        self.ensure_one()
        if not (self.card_state == "ready" and self.card_refs and self.env["waveacross.call"]._recap_model()):
            return []
        quote = quote or self.source_id._citation(self.id)
        lines = self._card_lines()
        if not quote or self.card_refs["revision"] != revision(lines):
            return []

        def original(line, _parent):
            number = line["id"] + 1
            return f"{quote['href']}&line={number}#line-{number}"

        return review_requests(lines, self.card_refs, original)

    def _shared_card(self):
        # Called after the same visibility check as the underlying excerpt.
        if self.card_state != "ready" or self.withdrawn or self.recording_paused or not self.card_refs:
            return None
        lines = self._card_lines()
        if self.card_refs["revision"] != revision(lines):
            return None
        if not self.card_refs["points"] and self.card_refs["follow"] is None:
            return None
        return {"points": self.card_refs["points"], "follow": self.card_refs["follow"]}

    @api.model
    def _generate_recording_cards(self):
        # Inference runs outside the organization lock. Edits invalidate the selection.
        queued = self.sudo().search([("card_state", "=", "pending")], order="id", limit=2)
        if not queued:
            return
        item = queued[0]
        model = self.env["waveacross.call"]._recap_model()
        source = item.source_id
        refs = False
        if model and item.recording_title and source._citation(item.id):
            lines = item._card_lines()
            if lines:
                try:
                    refs = select_messages(model, lines)
                except (OSError, HTTPException, ValueError, TypeError, KeyError):
                    pass
        item.write({"card_state": "ready" if refs else "failed", "card_refs": refs})
        if refs:
            source._messages_changed(item)
        if len(queued) > 1:
            self.env.ref("waveacross_workspace.cron_recording_cards").sudo()._trigger()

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
            item._recheck_recording()
            if self.env.context.get("ir_cron_progress_id"):
                if not self.env["ir.cron"]._commit_progress(1, remaining=len(due) - index - 1):
                    break

    def _recheck_recording(self):
        self.ensure_one()
        source = self.source_id
        if source not in source._visible(source.organization_id):
            source._stop("成员授权已失效")
            return
        try:
            body = source._read_recording(self)
        except ConsentExpired:
            source._stop("个人授权已失效")
            return
        except RateLimited as exc:
            source._defer_reads(exc.delay)
            body = None
        except (OSError, ValueError):
            body = None
        now = fields.Datetime.now()
        if body is not None and body != self.body:
            self._revise(False, now)
            if body:
                self.env["waveacross.recording.alert"]._changed_recording(self, now)
        elif self.recording_paused != (body is None):
            self.recording_paused = body is None
            source._messages_changed()
        self.verified_at = now


class Membership(models.Model):
    _inherit = "waveacross.membership"

    def _transition(self, operation, **kwargs):
        result = super()._transition(operation, **kwargs)
        if self.sudo().state in ("revoked", "left"):
            self.env["waveacross.followup"].sudo().search([("membership_id", "=", self.id)]).unlink()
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
    @http.route("/my/waveacross/recordings/matching", type="http", auth="user", methods=["POST"],
                csrf=True, sitemap=False)
    def matching(self, org, provider, binding_id, enabled):
        if provider not in ("tencent", "meet", "teams", "zoom") or enabled not in ("yes", "no"):
            raise BadRequest()
        member = ResearchWorkspace._trusted(request.env.uid, **{"organization_id.external_key": org})
        if not member:
            raise NotFound()
        member.organization_id._lock()
        source = request.env["waveacross.source"]._personal_meetings(member, provider)
        if not source or str(source.id) != binding_id:
            raise NotFound()
        allow = enabled == "yes"
        if allow and not source._can_match_recordings():
            raise BadRequest()
        if source.auto_matching != allow:
            source._set_matching(allow, allow)
            member.organization_id._log(member.user_id, "开启共享纪要议题匹配" if allow else "关闭共享纪要议题匹配",
                                        member, source._platform())
            member.organization_id._refresh_maps()
        return request.redirect(f"/my/waveacross/sources/{provider}?" + urlencode({"org": org}), code=303)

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
        quote = source._citation(item.id) if member else None
        if not quote:
            raise NotFound()
        mine = member == source.membership_id
        reminders = request.env["waveacross.followup"]
        enabled = bool(request.env["waveacross.call"]._recap_model())
        if request.httprequest.method == "POST":
            ajax = kw.get("response") == "json"
            if ajax and (action not in ("day", "clear") or kw.get("org") != org.external_key or not kw.get("edit")):
                raise BadRequest()
            if "edit" in kw and kw["edit"] != str(item.edit_number):
                return request.make_response("纪要已更新，请重新查看。", status=409, headers=HEADERS)
            if action == "recap" and mine and enabled and item.card_state == "failed":
                item._set_card(True)
                return request.redirect(f"/my/waveacross/recordings/{item.id}", code=303)
            if action == "withdraw" and (mine or request.env.user == org.owner_id):
                org._lock()
                item._revise(False, item.revision)
                org._log(request.env.user, "撤下" + source._platform() + "纪要", member, str(item.id))
                return request.redirect("/my/waveacross/sources?org=" + org.external_key, code=303)
            try:
                key = kw.get("request_key", "all")
                reminders._set(member, False, action, recording=item, request_key=key)
            except UserError:
                if "request_key" in kw:
                    return request.make_response("请求已更新，请重新查看。", status=409, headers=HEADERS)
                raise BadRequest() from None
            if ajax:
                return request.make_json_response({"saved": True}, headers=HEADERS)
            return request.redirect(f"/my/waveacross/recordings/{item.id}" + reminder_anchor(key), code=303)
        card = item._shared_card() if enabled else None
        if kw.get("section") == "card":
            if kw.get("edit") != str(item.edit_number):
                return request.make_response("", status=409, headers=HEADERS)
            if enabled and item.card_state == "pending":
                return request.make_response("", status=202, headers=HEADERS)
        request_rows = reminders._review(member, item._request_rows(quote), recordings=item.ids)
        ledger = request.env["waveacross.publication"]
        published_topic = ledger._published_from_meeting(member, item=item)
        template = "recording_card" if kw.get("section") == "card" else "recording"
        scope = ["recording", member.id, quote["revision"], item.recording_title, item.recording_cities,
                 org.name, mine, request.env.user == org.owner_id, published_topic]
        return meeting_page(template, "recording_card", scope, {
            "request_rows": request_rows,
            "card": card, "lines": item.body.split("\n") if card else [],
            "published_topic": published_topic,
            "first_form": ledger._proposal(member, item=item) if card and not published_topic else None,
            "pending": enabled and item.card_state == "pending",
            "retry": enabled and mine and item.card_state == "failed",
            "organization": org,
            "item": item,
            "can_withdraw": mine or request.env.user == org.owner_id,
            "reminder": reminders._mine(member, recordings=item.ids),
            "local_time": local_time,
        })
