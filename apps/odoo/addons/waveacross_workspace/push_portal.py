"""Browser-enrolled reminders are independent of Odoo backend notifications."""
from odoo import http, models
from odoo.addons.http_routing.controllers.main import SessionWebsite
from odoo.http import request
from odoo.tools import file_open
from werkzeug.exceptions import BadRequest, NotFound, ServiceUnavailable

from .portal import PRIVATE, device_identifier


class MemberSession(SessionWebsite):
    # Native logout is read-only by default. Detaching the device needs the primary.
    @http.route(readonly=False)
    def logout(self, redirect="/odoo"):
        return super().logout(redirect=redirect)


class DeviceSession(models.AbstractModel):
    _inherit = "ir.http"

    @classmethod
    def _post_logout(cls):
        super()._post_logout()
        if not request.env.cr.readonly:
            request.env["waveacross.push.device"].sudo().search([
                ("session_identifier", "=", device_identifier()),
            ]).unlink()


class PushPortal(http.Controller):
    @http.route("/my/waveacross/push-worker.js", type="http", auth="public", methods=["GET"],
                readonly=True, sitemap=False)
    def worker(self):
        with file_open("waveacross_workspace/static/app/push-worker.js") as source:
            return request.make_response(source.read(), [
                ("Content-Type", "text/javascript"), ("Cache-Control", "no-cache"),
                ("Service-Worker-Allowed", "/my/waveacross/"),
            ])

    @http.route("/my/waveacross/push", type="http", auth="user", methods=["POST"], csrf=True, sitemap=False)
    def push(self, action, subscription="", public_key="", **kw):
        devices = request.env["waveacross.push.device"]
        if action == "on" and public_key and public_key == devices._public_key():
            devices._enable(device_identifier(), subscription)
        elif action == "off":
            devices._current(device_identifier()).unlink()
        else:
            raise BadRequest()
        return request.make_json_response({"enabled": action == "on"}, headers=PRIVATE)

    @http.route("/my/waveacross/reminder", type="http", auth="user", methods=["GET"], sitemap=False)
    def open_reminder(self, **kw):
        device = request.env["waveacross.push.device"]._current(device_identifier())
        if device and device.last_id and device.last_id.due <= device.through:
            try:
                href = device._target(device.last_id)
            except (BadRequest, NotFound, ServiceUnavailable):
                href = None
            if href:
                return request.redirect(href + "#followup", code=303)
        return request.redirect("/my/waveacross/workspace", code=303)
