"""Wake the existing portal reader. No record or organization identifiers travel on the bus."""

from odoo import models


class Organization(models.Model):
    _inherit = "waveacross.organization"

    def _refresh_maps(self):
        if not self:
            return
        # Resolve the audience once per flush, even on a batch of edits.
        hooks = self.env.cr.precommit
        key = "waveacross.map.organizations"
        if key not in hooks.data:
            hooks.data[key] = set()

            @hooks.add
            def notify():
                members = self.env["waveacross.membership"].sudo().search([
                    ("organization_id", "in", list(hooks.data.pop(key))),
                    ("kind", "=", "internal"), ("state", "=", "trusted"), ("user_id.active", "=", True),
                ])
                members.user_id._bus_send("waveacross/map_changed", {})

        hooks.data[key].update(self.ids)


class DiscussEvidence(models.Model):
    _inherit = "mail.message"

    def _affected_calls(self):
        # Match the former audience before a public comment is removed or made private.
        channels = self.sudo().filtered(
            lambda m: m.model == "discuss.channel" and m.message_type == "comment" and not m.is_internal
        ).mapped("res_id")
        if not channels:
            return self.env["waveacross.call"].sudo()
        return self.env["waveacross.call"].sudo().search([
            ("channel_id", "in", channels),
        ])

    def write(self, vals):
        visibility = {"is_internal", "subtype_id", "model", "res_id", "message_type"}
        if not vals.keys() & (visibility | {"body", "date", "author_id", "parent_id"}):
            return super().write(vals)
        affected = self._affected_calls()
        result = super().write(vals)
        if vals.keys() & visibility:
            affected |= self._affected_calls()
        affected._comments_changed()
        return result

    def unlink(self):
        affected = self._affected_calls()
        result = super().unlink()
        affected._comments_changed()
        return result
