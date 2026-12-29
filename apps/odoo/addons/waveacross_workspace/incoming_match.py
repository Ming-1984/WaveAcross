"""Local topic suggestions for groups that explicitly allow background matching."""

from datetime import timedelta
from http.client import HTTPException
from time import monotonic

from odoo import api, fields, models

from .measurement import compare, whole_numbers
from .verification import revision


class IncomingMatch(models.Model):
    _inherit = "waveacross.source.message"

    match_due = fields.Datetime(index="btree_not_null", copy=False)
    suggested_edition_id = fields.Many2one("waveacross.publication", index="btree_not_null", copy=False)
    match_basis = fields.Char(copy=False)
    match_comparison = fields.Json(copy=False)

    def _clear_match(self, *, due=False):
        self.write({"suggested_edition_id": False, "match_basis": False, "match_comparison": False, "match_due": due})

    @api.model
    def _suggestions(self, org, *, messages=None, limit=None):
        """The caller checks membership. Re-resolve both sides without copying text."""
        if not self.env["ir.config_parameter"].sudo().get_bool("waveacross.topic_matching"):
            return {}
        model = self.env["ir.config_parameter"].sudo().get_str("waveacross.summary_model")
        sources = self.env["waveacross.source"]._visible(org).filtered("auto_matching")
        if not sources:
            return {}
        domain = self._shared_domain(sources) + [
            ("suggested_edition_id.organization_id", "=", org.id),
            ("suggested_edition_id.current", "=", True),
            ("suggested_edition_id.withdrawn", "=", False),
        ]
        if messages is not None:
            domain.append(("id", "in", messages.ids))
        else:
            domain.append(("sent_at", ">=", fields.Datetime.now() - timedelta(days=7)))
        result = {}
        for item in self.sudo().search(domain, limit=limit):
            edition = item.suggested_edition_id
            card = edition._match_card()
            quote = item.source_id._shared_quote(item)
            if card and quote and revision([quote["revision"], card]) == item.match_basis:
                comparison = item.match_comparison if model else False
                # Recheck offsets generated before the numeric boundary guard.
                if comparison and not whole_numbers(quote["text"], comparison["condition"], comparison["result"]):
                    comparison = False
                if comparison and comparison.get("hint") == "support":
                    # Old automated suggestions only. Never alter submitted evidence.
                    comparison = dict(comparison, hint="review")
                result[item.id] = {**card, "message": item, "comparison": comparison,
                                   "href": f"/my/waveacross/sources/cite/{item.id}"}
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
        choices = [(row, card) for row in editions if (card := row._match_card())]
        deadline = monotonic() + 35
        index = related_topic(quote["text"], [card for _, card in choices], deadline=deadline) if choices else None
        if index is None:
            self._clear_match()
            return
        row, card = choices[index]
        model = self.env["ir.config_parameter"].sudo().get_str("waveacross.summary_model")
        comparison = compare(model, quote["text"], card, deadline)
        self.write({"suggested_edition_id": row.id, "match_due": False,
                    "match_comparison": comparison, "match_basis": revision([quote["revision"], card])})


class MatchEdition(models.Model):
    _inherit = "waveacross.publication"

    def _match_card(self):
        content, seed = self._content()
        if (self.seed_id or self).seed_revision and not seed:
            return None
        for row in self | self.scope_base_id:
            if row.citation_id and not (row._valid_link() and row.citation_id._live_quote()):
                return None
            if row.payload.get("finding", "") is None and not row.citation_id:
                return None
        return dict(topic=self.topic, version=self.version, title=content["title"],
                    finding=content["finding"], conditions=content["conditions"])
