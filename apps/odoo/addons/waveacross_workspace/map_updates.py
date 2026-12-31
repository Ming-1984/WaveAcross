"""Wake the existing portal reader. No record or organization identifiers travel on the bus."""

from odoo import Command, models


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

    def _channel_comments(self):
        return self.sudo().filtered(lambda m: m.model == "discuss.channel" and m.message_type == "comment")

    def _affected_calls(self):
        # Match the former audience before a public comment is removed or made private.
        public = self._channel_comments().filtered(lambda m: not m.is_internal)
        return self._calls_for_channels(public.mapped("res_id"))

    def _calls_for_channels(self, channels):
        if not channels:
            return self.env["waveacross.call"].sudo()
        return self.env["waveacross.call"].sudo().search([
            ("channel_id", "in", channels),
        ])

    def _mark_detached_replies(self):
        # Discuss sets parent_id to NULL on deletion, even when the meeting
        # is still live and no earlier recap can tell us this was a reply.
        by_channel = self._channel_comments().grouped("res_id")
        for room in self._calls_for_channels(list(by_channel)).filtered("recap_allowed"):
            replies = by_channel[room.channel_id.id]
            room.detached_reply_ids = [Command.link(reply.id) for reply in replies]

    def write(self, vals):
        visibility = {"is_internal", "subtype_id", "model", "res_id", "message_type"}
        if not vals.keys() & (visibility | {"body", "date", "author_id", "parent_id"}):
            return super().write(vals)
        affected = self._affected_calls()
        detached = self.sudo().filtered("parent_id") if "parent_id" in vals and not vals["parent_id"] else None
        result = super().write(vals)
        if detached:
            detached._mark_detached_replies()
        if vals.keys() & visibility:
            affected |= self._affected_calls()
        affected._comments_changed()
        return result

    def unlink(self):
        if not self:
            return super().unlink()
        affected = self._affected_calls()
        replies = self.sudo().search([
            ("parent_id", "in", self.ids), ("id", "not in", self.ids),
            ("model", "=", "discuss.channel"), ("message_type", "=", "comment"),
        ])
        result = super().unlink()
        if replies:
            replies._mark_detached_replies()
        affected._comments_changed()
        return result
