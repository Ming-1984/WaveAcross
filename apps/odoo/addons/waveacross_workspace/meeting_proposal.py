"""Turn an approved recap into a reviewable edition without copying its lines."""
from odoo import api, fields, models
from odoo.exceptions import UserError

from .revision_draft import reviewed_changes
from .verification import CITATION_LABELS, revision


def _verbatim(points, finding):
    """Find an ordered excerpt without enumerating subsets of a transcript."""
    prefixes = {0: []}
    for i, text in enumerate(points):
        for start, path in list(prefixes.items()):
            fragment = ("\n" if start else "") + text
            if finding.startswith(fragment, start):
                end = start + len(fragment)
                if end == len(finding):
                    return [*path, i]
                prefixes.setdefault(end, [*path, i])
    return None


def _other_lines(notes, ids, excluded, replies):
    from .recap import message_choices

    try:
        choices, actions = message_choices(notes, replies=replies)
    except ValueError:  # An older receipt may predate stricter fragment checks.
        return []
    return [note for i, note in enumerate(notes, 1)
            if str(i) in choices and str(i) not in actions and note["id"] not in ids
            and note["id"] not in excluded and len(note["text"]) <= 1500]


class MeetingProposal(models.Model):
    _inherit = "waveacross.publication"

    # The first edition owns the receipt. Revisions reference that same row.
    seed_call_id = fields.Many2one("waveacross.call", ondelete="restrict", copy=False)
    seed_recording_id = fields.Many2one("waveacross.source.message", ondelete="restrict", copy=False)
    seed_revision = fields.Char(copy=False)
    seed_id = fields.Many2one("waveacross.publication", ondelete="restrict", copy=False)
    _one_call = models.Constraint("UNIQUE(seed_call_id)", "会议已有议题。")
    _one_recording = models.Constraint("UNIQUE(seed_recording_id)", "纪要已有议题。")

    @api.model
    def _selection(self, org, room, item, reviewer=None, *, slots=None, finding_slots=None, extra=()):
        """Bind new reviews to every point. Older publications approved only the first."""
        from .recap import PAGE

        # Only an existing edition supplies slots. Its live receipt and source
        # permissions determine validity, independently of future inference.
        if slots is None and not self.env["waveacross.call"]._recap_model():
            return None
        # Before paired reviews the form only displayed the first point,
        # even if the recap itself contained two observations.
        count = len(slots) if slots is not None else PAGE
        excluded = set()
        if room:
            if room.organization_id != org or room.agenda_id or not room.ended_at:
                return None
            notes = room._chat()[0]
            card = room._selected_notes([note for note in notes if note["text"]])
            if not card or not card["points"]:
                return None
            points, follow = card["points"], card.get("follow")
            ids = [p["id"] for p in points[:count]]
            if extra:
                ids = sorted([*ids, *extra])
            by_id = {note["id"]: note for note in notes}
            if not set(ids) <= by_id.keys():
                return None
            if reviewer:
                messages = self.env["mail.message"].sudo().browse(list(by_id))
                excluded = {m.id for m in messages if m.author_id == reviewer.user_id.partner_id}
                if room.host_id == reviewer or excluded.intersection(ids) or (follow and follow["id"] in excluded):
                    return None
            # _chat already applied the share domain to this exact page.
            quotes = [room._note_quote(by_id[i]) for i in ids]
            if not all(quotes):
                return None
            title, refs = room.name, room.recap_refs
            action = follow["text"] if follow else ""
            target = {"call": room.id}
        else:
            if not item or not item.recording_title or item.source_id.organization_id != org:
                return None
            if reviewer and item.source_id.operator_id == reviewer.user_id:
                return None
            card = item._shared_card()
            quote = item.source_id._citation(item.id) if card else None
            if not quote or not card["points"]:
                return None
            lines = item.body.split("\n")
            title, refs = item.recording_title, item.card_refs
            notes = item._card_lines()
            ids = card["points"][:count]
            if extra:
                ids = sorted([*ids, *extra])
            if not set(ids) <= {note["id"] for note in notes}:
                return None
            quotes = [dict(quote, text=lines[i].strip(), href=f"{quote['href']}&line={i + 1}#line-{i + 1}")
                      for i in ids]
            action = lines[card["follow"]].strip() if card["follow"] is not None else ""
            target = {"source": item.id, "edit": item.edit_number}

        if slots is None:
            slots = [True] * len(quotes)
        if not 1 <= len(slots) == len(quotes) <= PAGE or not any(slots):
            return None
        texts = [q["text"] for q in quotes]
        if (not all(texts) or (not extra and len("\n".join(texts)) > 1500)
                or len(action) > 300 or len(title) > 120):
            return None
        # The original receipt stored a single index when a reviewer kept
        # only one line. Never let withdrawal silently shrink a joint finding.
        if finding_slots is None:
            finding_slots = list(range(len(texts)))
        elif isinstance(finding_slots, int):
            finding_slots = [finding_slots]
        if not finding_slots or not all(0 <= i < len(slots) for i in finding_slots):
            return None
        finding = "\n".join(texts[i] for i in finding_slots) if all(slots[i] for i in finding_slots) else ""
        defaults = dict(title=title.strip(), finding=finding,
                        conditions="仅限本次会议记录，适用范围待验证。",
                        next=action or "核对原始记录，确认适用范围。")
        evidence = [dict(excerpt=q["text"][:240], href=q["href"], name=q["room"],
                         locator=q["at"], source_status="observed") if visible else None
                    for q, visible in zip(quotes, slots)]
        # Append rather than replace the original revision so a previously
        # issued one-point review token cannot publish a second observation.
        fingerprint = [refs["revision"], refs["points"], refs.get("follow"), *[q["revision"] for q in quotes]]
        if refs.get("replies"):
            fingerprint.append(sorted(refs["replies"].items()))
        if extra:
            fingerprint.append(list(extra))
        return dict(defaults=defaults, evidence=evidence, target=target, finding_slots=finding_slots,
                    ids=ids, other=_other_lines(notes, ids, excluded, refs.get("replies")) if reviewer and not extra else [],
                    points=texts if reviewer else [],
                    stamp=revision([org.id, target, title, fingerprint]))

    @api.model
    def _published_from_meeting(self, member, *, room=None, item=None):
        """Resolve the edition reviewed from this meeting and its current opt-in contacts."""
        self.env["waveacross.verification"]._check_current(member)
        org = member.organization_id
        field, origin = ("seed_call_id", room) if room else ("seed_recording_id", item)
        if not origin:
            return None
        ledger = self.sudo()
        root = ledger.search([("organization_id", "=", org.id), (field, "=", origin.id)], limit=1)
        if not root or root.withdrawn:
            return None
        head = root if root.current else ledger.search([
            ("organization_id", "=", org.id), ("topic", "=", root.topic), ("seed_id", "=", root.id),
            ("current", "=", True), ("withdrawn", "=", False),
        ], limit=1)
        if not head:
            return None
        content, source = head._content()
        if not source:
            return None
        result = dict(topic=head.topic, version=head.version, title=content["title"], finding=content["finding"])
        self.env["waveacross.contact"]._summaries(member, [result])
        result["available"] = result.pop("contact", {}).get("available", 0)
        return result

    @api.model
    def _proposal(self, member, *, room=None, item=None):
        from .recap import is_correction

        org = member.organization_id
        if not org.native_editions or not self._can_manage(member):
            return None
        field, origin = ("seed_call_id", room) if room else ("seed_recording_id", item)
        if not origin or self.sudo().search_count([(field, "=", origin.id)], limit=1):
            return None
        selected = self._selection(org, room, item, member)
        if not selected:
            return None
        points = selected["points"]
        other = selected["other"]
        if any(is_correction(text) for text in points[1:]) or (other and (
                is_correction(points[0]) or any(is_correction(row["text"]) for row in other))):
            selected["correction"] = True
        return dict(self._new_form(), **selected, kind="call" if room else "recording", origin=origin.id)

    @api.model
    def _review_proposal(self, member, values):
        """Resolve a review choice against the current quotes under the organization lock."""
        kept = {key for key in values if key.startswith(("adopt_", "include_"))}
        if not kept and not {"stamp", "kind", "origin", "choose_lines"}.intersection(values):
            return None, values
        kind, ref = values.get("kind"), int(values.get("origin", 0))
        if kind not in ("call", "recording") or not 0 < ref < 2**31:
            raise UserError("请重新打开会议。")
        call = kind == "call"
        source = self.env["waveacross.call" if call else "waveacross.source.message"].sudo().browse(ref).exists()
        proposal = self._proposal(member, **({"room": source} if call else {"item": source}))
        if not proposal or proposal["stamp"] != values.get("stamp"):
            raise UserError("会后要点已变化或已有议题，请重新核对。")
        choices = proposal.get("correction") or proposal["other"]
        if proposal.get("correction") or kept or "choose_lines" in values:
            allowed = {f"adopt_{i}": key for i, key in enumerate(proposal["ids"])}
            additional = {f"include_{row['id']}": row["id"] for row in proposal["other"]}
            allowed.update(additional)
            if not choices or not kept <= allowed.keys() or any(values[k] != "yes" for k in kept):
                raise UserError("请重新核对更正记录。")
            if not kept:
                raise UserError("请核对更正，至少选择一条仍然有效的记录。" if proposal.get("correction") else "请至少选择一条记录。")
            extra = sorted(additional[k] for k in kept if k in additional)
            if extra:
                resolved = self._selection(member.organization_id, source if call else None,
                                           None if call else source, member, extra=extra)
                if not resolved:
                    raise UserError("会议原文已变化，请重新核对。")
                proposal.update(resolved, extra=extra)
            adopted = {allowed[k] for k in kept}
            proposal["adopted"] = [i for i, key in enumerate(proposal["ids"]) if key in adopted]
            if not values.get("finding", "").strip():
                selected = "\n".join(proposal["points"][i] for i in proposal["adopted"])
                values = dict(values, finding=selected)
        return proposal, values

    @api.model
    def _bind_proposal(self, proposal, payload):
        # Empty slots are live references. The reviewer may publish their own
        # wording separately but verbatim defaults never become a second copy.
        points = proposal["points"]
        if len(points) > 1:
            payload["seed_slots"] = [True] * len(points)
            adopted = proposal.get("adopted", list(range(len(points))))
            # A verbatim rewrite must not detach even a subset of the quotes
            # from withdrawal checks, or contradict the reviewer's selection.
            if proposal.get("extra"):
                payload["seed_extra"] = proposal["extra"]
            if payload["finding"] == "\n".join(points[i] for i in adopted):
                payload["finding"] = ""
            elif matched := _verbatim(points, payload["finding"]):
                if "adopted" in proposal:
                    raise UserError("改写内容与勾选的原文不一致，请重新核对。")
                adopted = matched
                payload["finding"] = ""
            if len(adopted) < len(points):
                payload["seed_finding"] = adopted[0] if len(adopted) == 1 else adopted
        for key, text in proposal["defaults"].items():
            if payload[key] == text:
                payload[key] = ""
        field = "seed_call_id" if proposal["kind"] == "call" else "seed_recording_id"
        return {field: proposal["origin"], "seed_revision": proposal["stamp"]}

    def _seed(self):
        self.ensure_one()
        root = self.seed_id or self
        if not root.seed_revision or root.organization_id != self.organization_id or root.topic != self.topic:
            return None
        selected = self._selection(self.organization_id, root.seed_call_id, root.seed_recording_id,
                                   slots=root.payload.get("seed_slots", [True]),
                                   finding_slots=root.payload.get("seed_finding"), extra=root.payload.get("seed_extra", ()))
        return selected if selected and root.seed_revision == selected["stamp"] else None

    @api.model
    def _meeting_sources(self, org, versions):
        heads = self.search([("organization_id", "=", org.id), ("topic", "in", list(versions)),
                             ("current", "=", True), ("withdrawn", "=", False),
                             "|", ("seed_id", "!=", False), ("seed_revision", "!=", False)])
        for row in heads:
            if row.version == versions[row.topic] and (selection := row._seed()):
                yield row.topic, selection

    def _content(self):
        """Project editorial fields and resolve any live slots in one pass."""
        self.ensure_one()
        source = self._seed()
        defaults = source["defaults"] if source else {}
        content = {}
        for key in ("title", "finding", "next", "conditions"):
            value = self.payload.get(key)
            # Only empty strings inherit the first meeting. An expired
            # correction (null) must never revert to the original finding.
            if value == "":
                value = defaults.get(key)
            content[key] = value or "来源已变化，待重新核对"
        content["change"] = self.payload.get("change") or ""
        base = self.scope_base_id
        if (base and not base.scope_base_id and not base.withdrawn and base.version < self.version
                and base.organization_id == self.organization_id and base.topic == self.topic):
            previous, _ = base._content()
            for key in ("finding", "conditions"):
                content[key] = previous[key]
        reviewed = self._reviewed_fields()
        content.update(reviewed)
        if self.payload.get("plan_closed") is True:
            # A copied change note is not proof. Recheck the same revision even
            # when the reviewer supplied every field in their own words.
            live = bool(reviewed) or (self._valid_link() and self.citation_id._live_quote())
            content["plan_status"] = "本次验证已完成" if live else "完成依据待核对"
            content["next"] = ""
        return content, source

    def _reviewed_fields(self):
        candidates = ("next", "change") if self.scope_base_id else ("finding", "change")
        keys = [key for key in candidates if self.payload.get(key, "") is None]
        if not keys or not self._valid_link() or not self.citation_id._live_quote():
            return {}
        changes = reviewed_changes(self.citation_id.note, scope=bool(self.scope_base_id),
                                   supplement=self.citation_id.report == CITATION_LABELS["context"])
        return {key: changes[key] for key in keys}
