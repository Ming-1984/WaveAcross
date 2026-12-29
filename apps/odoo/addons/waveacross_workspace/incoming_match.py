"""Local topic suggestions for groups that explicitly allow background matching."""

from datetime import timedelta
from http.client import HTTPException
from time import monotonic

from odoo import Command, api, fields, models

from .measurement import compare, visible_comparison
from .verification import revision


class IncomingMatch(models.Model):
    _inherit = "waveacross.source.message"

    match_due = fields.Datetime(index="btree_not_null", copy=False)
    suggested_edition_id = fields.Many2one("waveacross.publication", index="btree_not_null", copy=False)
    match_basis = fields.Char(copy=False)
    match_comparison = fields.Json(copy=False)
    ignored_by_ids = fields.Many2many("waveacross.membership", "waveacross_ignored_match",
                                      "message_id", "member_id", copy=False)

    def _clear_match(self, *, due=False):
        self.filtered("suggested_edition_id").source_id.organization_id._refresh_maps()
        self.write({"suggested_edition_id": False, "match_basis": False, "match_comparison": False,
                    "match_due": due, "ignored_by_ids": [Command.clear()]})

    @api.model
    def _review_queue(self, member, *, personal_only=False):
        """Prioritize up to three live matches for this member's active verification work."""
        verification = self.env["waveacross.verification"]
        verification._check_current(member)
        if not self.env["ir.config_parameter"].sudo().get_bool("waveacross.topic_matching"):
            return []
        org = member.organization_id
        tasks = verification.sudo().search([
            ("membership_id", "=", member.id), ("source_revision", "=", False),
            ("state", "in", ("claimed", "pending", "returned")),
        ])
        if personal_only and not tasks:
            return []
        by_version = {(task.topic, task.version): task for task in tasks}
        editions = self.env["waveacross.publication"].sudo().search([
            ("organization_id", "=", org.id), ("current", "=", True), ("withdrawn", "=", False),
            ("topic", "in", tasks.mapped("topic")),
        ]).filtered(lambda row: (row.topic, row.version) in by_version)
        active = editions.filtered(lambda row: not by_version[row.topic, row.version].mute_challenges)
        visible = [("ignored_by_ids", "not in", [member.id])]
        queue = []
        if active:
            matches = self._suggestions(org, limit=3, extra=visible + [("suggested_edition_id", "in", active.ids)])
            queue.extend(dict(item, personal=True) for item in matches.values())
        if not personal_only and len(queue) < 3:
            other = self._suggestions(org, limit=3 - len(queue),
                                      extra=visible + [("suggested_edition_id", "not in", editions.ids)])
            queue.extend(dict(item, personal=False) for item in other.values())
        return queue

    def _ignore_match(self, member, basis):
        """An old tab must not silence a corrected message, or affect anyone else's queue."""
        self.ensure_one()
        self.env["waveacross.verification"]._check_current(member)
        org = member.organization_id
        org._lock()
        if self.id not in self._suggestions(org, messages=self):
            return
        current = self.sudo().try_lock_for_update()
        if current and current.match_basis == basis:
            current.write({"ignored_by_ids": [Command.link(member.id)]})
            member.sudo().user_id._bus_send("waveacross/map_changed", {})

    @api.model
    def _suggestions(self, org, *, messages=None, limit=None, extra=()):
        """The caller checks membership. Re-resolve both sides without copying text."""
        if not self.env["ir.config_parameter"].sudo().get_bool("waveacross.topic_matching"):
            return {}
        model = self.env["ir.config_parameter"].sudo().get_str("waveacross.summary_model")
        sources = self.env["waveacross.source"]._visible(org).filtered("auto_matching")
        if not sources:
            return {}
        domain = self._shared_domain(sources) + list(extra) + [
            ("suggested_edition_id.organization_id", "=", org.id),
            ("suggested_edition_id.current", "=", True),
            ("suggested_edition_id.withdrawn", "=", False),
        ]
        if messages is not None:
            domain.append(("id", "in", messages.ids))
        else:
            domain.append(("sent_at", ">=", fields.Datetime.now() - timedelta(days=7)))
        result = {}
        # Read a bounded window of candidates as some can fail live citation checks.
        for item in self.sudo().search(domain, limit=limit * 4 if limit else None):
            edition = item.suggested_edition_id
            card = edition._match_card()
            quote = item.source_id._shared_quote(item)
            if card and quote and revision([quote["revision"], card]) == item.match_basis:
                comparison = visible_comparison(quote["text"], card, item.match_comparison) if model else False
                result[item.id] = {**card, "message": item, "comparison": comparison,
                                   "href": f"/my/waveacross/sources/cite/{item.id}"}
                if limit and len(result) == limit:
                    break
        return result

    @api.model
    def _match_incoming(self):
        """One receipt per cron transaction. The original remains the queue entry."""
        if not self.env["ir.config_parameter"].sudo().get_bool("waveacross.topic_matching"):
            return
        now = fields.Datetime.now()
        domain = [("match_due", "<=", now), ("source_id.auto_matching", "=", True),
                  ("source_id.state", "=", "active")]
        item = self.sudo().search(domain, order="match_due,id", limit=1)
        if not item:
            return
        try:
            item._suggest_topic()
        except (HTTPException, OSError, KeyError, ValueError, TypeError, OverflowError):
            item.match_due = fields.Datetime.now() + timedelta(minutes=5)
        if self.env.context.get("ir_cron_progress_id"):
            self.env["ir.cron"]._commit_progress(1, remaining=self.sudo().search_count(domain, limit=1))

    def _suggest_topic(self):
        from answers import related_topic

        self.ensure_one()
        source = self.source_id
        org = source.organization_id
        quote = source._citation(self.id) if source.auto_matching and source._matching_enabled() else None
        if not quote or self.recording_title:
            self._clear_match()
            return
        # Never call the legacy publication service or rank just the first page.
        editions = self.env["waveacross.publication"].sudo().search([
            ("organization_id", "=", org.id), ("current", "=", True), ("withdrawn", "=", False),
        ], order="topic")
        choices = [(row, card) for row in editions if (card := row._match_card(for_ranking=True))]
        deadline = monotonic() + 35
        index = related_topic(quote["text"], [card for _, card in choices], deadline=deadline) if choices else None
        if index is None:
            self._clear_match()
            return
        row, card = choices[index]
        # The published excerpt is only a retrieval hint. Neither the comparison
        # model nor the suggestion record gets an extra copy of its text.
        card.pop("meeting_excerpt", None)
        model = self.env["ir.config_parameter"].sudo().get_str("waveacross.summary_model")
        comparison = compare(model, quote["text"], card, deadline)
        self.write({"suggested_edition_id": row.id, "match_due": False,
                    "match_comparison": comparison, "match_basis": revision([quote["revision"], card])})
        org._refresh_maps()


class MatchEdition(models.Model):
    _inherit = "waveacross.publication"

    def _match_card(self, *, for_ranking=False):
        content, seed = self._content()
        if (self.seed_id or self).seed_revision and not seed:
            return None
        for row in self | self.scope_base_id:
            if row.citation_id and not (row._valid_link() and row.citation_id._live_quote()):
                return None
            if row.payload.get("finding", "") is None and not row.citation_id:
                return None
        card = dict(topic=self.topic, version=self.version, title=content["title"],
                    finding=content["finding"], conditions=content["conditions"])
        # A later edition can supersede the original observation. Only enrich
        # a first edition, using the same live excerpt a member can open.
        if for_ranking and self.version == 1 and seed:
            excerpt = next((ref["excerpt"] for ref in seed["evidence"] if ref), "")
            if excerpt and excerpt not in card["finding"][:160]:
                card["meeting_excerpt"] = excerpt
        return card
