"""Local topic suggestions for explicitly authorized shared sources."""

from datetime import timedelta
from http.client import HTTPException
from time import monotonic

from odoo import Command, api, fields, models
from odoo.exceptions import UserError
from odoo.fields import Domain

from .measurement import compare, visible_comparison
from .topic_ranking import rank_evidence
from .verification import revision

REVIEW_LABELS = {"check": "核对条件", "challenge": "疑似反例", "review": "核对结果", "values": "核对数值"}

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
        """Prioritize up to three live matches for this member's active tasks or explicitly watched editions."""
        verification = self.env["waveacross.verification"]
        verification._check_current(member)
        if not self.env["ir.config_parameter"].sudo().get_bool("waveacross.topic_matching"):
            return []
        org = member.organization_id
        tasks = verification.sudo().search([
            ("membership_id", "=", member.id), ("source_revision", "=", False),
            ("state", "in", ("claimed", "pending", "returned")),
        ])
        watches = self.env["waveacross.publication"]._watched(member)
        if personal_only and not tasks and not watches:
            return []
        by_version = {(task.topic, task.version): task for task in tasks}
        editions = self.env["waveacross.publication"].sudo().search([
            ("organization_id", "=", org.id), ("current", "=", True), ("withdrawn", "=", False),
            ("topic", "in", tasks.mapped("topic")),
        ]).filtered(lambda row: (row.topic, row.version) in by_version)
        active = editions.filtered(lambda row: not by_version[row.topic, row.version].mute_challenges)
        queue = []
        if active or watches:
            matches = self._queue_matches(member, 3, [("suggested_edition_id", "in", (active | watches).ids)])
            watched = set(watches.mapped("topic"))
            queue.extend(dict(item, personal=True, watching=item["topic"] in watched) for item in matches)
        if not personal_only and len(queue) < 3:
            other = self._queue_matches(member, 3 - len(queue), [("suggested_edition_id", "not in", (editions | watches).ids)])
            queue.extend(dict(item, personal=False) for item in other)
        for item in queue:
            comparison = item["comparison"]
            item["review_label"] = REVIEW_LABELS.get(comparison["hint"]) if comparison else None
        return queue

    def _queue_matches(self, member, limit, extra):
        """Show distinct topics first within one priority tier, then fill with recent evidence."""
        recent = self._suggestions(member.organization_id, viewer=member, limit=limit, extra=extra)
        selected = {}
        remaining = limit
        batch = recent
        while batch:
            for row in batch.values():
                selected.setdefault(row["topic"], row)
            if len(selected) == limit or len(batch) < remaining:
                break
            remaining = limit - len(selected)
            batch = self._suggestions(member.organization_id, viewer=member, limit=remaining,
                                      extra=extra + [("suggested_edition_id.topic", "not in", list(selected))])
        rows = list(selected.values())
        rows.extend(row for row in recent.values() if selected[row["topic"]] is not row)
        return rows[:limit]

    def _original_review(self, member, parent_quote):
        """Bind an inline review to the suggestion, reply context and available claim the member saw."""
        self.ensure_one()
        if not self.suggested_edition_id or self.source_id.organization_id != member.organization_id:
            return None
        match = self._suggestions(member.organization_id, viewer=member, messages=self).get(self.id)
        if not match:
            return None
        claims = self.env["waveacross.verification"]._open_claims(member, [match["topic"]])
        claim = claims.filtered(lambda task: task.version == match["version"])[:1]
        stamp = revision([member.id, self.match_basis, match["comparison"],
                          parent_quote and parent_quote["revision"], claim.id])
        return dict(match, claim=claim.id, review_stamp=stamp)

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
    def _suggestions(self, org, *, viewer=None, messages=None, limit=None, extra=()):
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
        if viewer:
            domain.append(("ignored_by_ids", "not in", [viewer.id]))
        if messages is not None:
            domain.append(("id", "in", messages.ids))
        else:
            domain.append(("sent_at", ">=", fields.Datetime.now() - timedelta(days=7)))
        result = {}
        # Read a bounded window of candidates as some can fail live citation checks.
        for item in self.sudo().search(domain, limit=limit * 4 if limit else None):
            edition = item.suggested_edition_id
            if item.recording_title and (edition.seed_id or edition).seed_recording_id == item:
                continue
            card = edition._match_card()
            quote = item.source_id._shared_quote(item)
            if card and quote and revision([quote["revision"], card]) == item.match_basis:
                comparison = visible_comparison(quote["text"], card, item.match_comparison) if model else False
                result[item.id] = {**card, "message": item, "comparison": comparison,
                                   "original": quote["href"], "sent_at": quote["at"]}
                if limit and len(result) == limit:
                    break
        return result

    @api.model
    def _match_incoming(self):
        """One receipt per cron transaction. The original remains the queue entry."""
        if not self.env["ir.config_parameter"].sudo().get_bool("waveacross.topic_matching"):
            return
        now = fields.Datetime.now()
        # A revision can land while inference is running. Pick up outstanding
        # matches from superseded editions, including those written after publication.
        superseded = Domain([
            ("match_due", "=", False), ("suggested_edition_id", "!=", False),
            ("suggested_edition_id.current", "=", False), ("sent_at", ">=", now - timedelta(days=7)),
        ])
        enabled = Domain([("source_id.auto_matching", "=", True), ("source_id.state", "=", "active"),
                          ("recording_paused", "=", False)])
        domain = enabled & (Domain("match_due", "<=", now) | superseded)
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
        self.ensure_one()
        source = self.source_id
        org = source.organization_id
        quote = source._citation(self.id) if source.auto_matching and source._matching_enabled() else None
        if not quote:
            self._clear_match()
            return
        deadline = monotonic() + 35
        previous = self.suggested_edition_id
        topic = previous.topic if previous and not previous.current else None
        choices = self.env["waveacross.publication"]._match_choices(org)
        if topic and not any(row.topic == topic for row, _ in choices):
            self._clear_match()
            return
        # Retain competing topics when judging ambiguity. A revision can retire
        # the earlier suggestion, but cannot redirect it to a different topic.
        text = quote["text"]
        search = f"{self.recording_title}\n{text}" if self.recording_title else text
        index, _ = rank_evidence(org, search, [card for _, card in choices], deadline,
                                 recording=bool(self.recording_title))
        if index is None or (topic and choices[index][0].topic != topic):
            self._clear_match()
            return
        row, card = choices[index]
        if self.recording_title and (row.seed_id or row).seed_recording_id == self:
            self._clear_match()
            return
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

    watch_member_ids = fields.Many2many("waveacross.membership", "waveacross_edition_watch",
                                        "publication_id", "member_id", copy=False)

    @api.model
    def _watched(self, member):
        self.env["waveacross.verification"]._check_current(member)
        return self.sudo().search([("organization_id", "=", member.organization_id.id),
                                   ("current", "=", True), ("withdrawn", "=", False),
                                   ("watch_member_ids", "in", [member.id])])

    @api.model
    def _watch_state(self, member, data):
        """An existing watch can still be cancelled while matching or its source is offline."""
        if not data.get("plan_status") or data["version"] != data["current_version"]:
            return None
        if any(row.topic == data["topic"] and row.version == data["version"] for row in self._watched(member)):
            return "watching"
        return "available" if self._watchable(member, data["topic"], data["version"]) else None

    @api.model
    def _watchable(self, member, topic, version):
        org = member.organization_id
        row = self.sudo().search([("organization_id", "=", org.id), ("topic", "=", topic),
                                  ("current", "=", True), ("version", "=", version), ("withdrawn", "=", False)])
        if row and row.payload.get("plan_closed") and row._match_card():
            sources = self.env["waveacross.source"]._visible(org)
            if any(r.auto_matching and r._matching_enabled() for r in sources):
                return row
        return self.sudo().browse()

    @api.model
    def _set_watch(self, member, topic, version, enabled):
        member.organization_id._lock()
        member.invalidate_recordset()
        self.env["waveacross.verification"]._check_current(member)
        if enabled:
            row = self._watchable(member, topic, version)
            if not row:
                raise UserError("版本或群消息授权已变化，请重新打开议题。")
            row.write({"watch_member_ids": [Command.link(member.id)]})
        else:
            self._watched(member).filtered(lambda r: r.topic == topic and r.version == version).write(
                {"watch_member_ids": [Command.unlink(member.id)]})
        member.user_id._bus_send("waveacross/map_changed", {})

    @api.model
    def _match_choices(self, org):
        """All current, source-checked editions. An automatic job never enters the legacy reader."""
        editions = self.sudo().search([
            ("organization_id", "=", org.id), ("current", "=", True), ("withdrawn", "=", False),
        ], order="topic")
        return [(row, card) for row in editions if (card := row._match_card(for_ranking=True))]

    def _match_card(self, *, for_ranking=False):
        content, seed = self._content()
        root = self.seed_id or self
        if root.seed_revision or root.seed_call_id or root.seed_recording_id:
            if not seed or not all(seed["evidence"][i] for i in seed["finding_slots"]):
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
            # Earlier background may have been explicitly corrected.
            excerpt = seed["evidence"][seed["finding_slots"][0]]["excerpt"]
            if excerpt and excerpt not in card["finding"][:160]:
                card["meeting_excerpt"] = excerpt
        return card
