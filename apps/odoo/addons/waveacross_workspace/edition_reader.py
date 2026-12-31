"""Portal projections for organizations whose editions have moved to PostgreSQL."""
import re

from odoo import api, models
from werkzeug.exceptions import BadRequest, NotFound

from .revision_draft import SECTIONS


def changed_fields(prior, current):
    """Use live projections only, including the human-readable status of a closed plan."""
    def display(item, key):
        return item.get("plan_status", item[key]) if key == "next" else item[key]

    return [{"field": key, "label": label, "before": display(prior, key), "after": display(current, key)}
            for key, label, _ in SECTIONS if key != "change" and display(prior, key) != display(current, key)]


class EditionReader(models.Model):
    _inherit = "waveacross.publication"

    @api.model
    def _owns(self, org):
        # Tombstones remain in the ledger even if every topic has been withdrawn.
        return org.native_editions or bool(self.search_count([("organization_id", "=", org.id)], limit=1))

    @api.model
    def _directory(self, org, params):
        domain = [("organization_id", "=", org.id), ("current", "=", True), ("withdrawn", "=", False)]
        if "topics" in params:
            keys = params["topics"].split(",")
            if len(keys) > 30 or not all(re.fullmatch(r"[A-Za-z0-9_-]{1,100}", k) for k in keys):
                raise BadRequest()
            rows = self.search(domain + [("topic", "in", keys)], order="topic")
            return {"items": [dict(topic=r.topic, version=r.version, title=r._content()[0]["title"]) for r in rows]}
        after = params.get("after", "")
        if not re.fullmatch(r"[A-Za-z0-9_-]{0,100}", after):
            raise BadRequest()
        rows = self.search(domain + [("topic", ">", after)], order="topic", limit=31)
        first = dict(self._read_group(
            [("organization_id", "=", org.id), ("topic", "in", rows.mapped("topic"))],
            groupby=["topic"], aggregates=["version:min"]))
        items = []
        for row in rows[:30]:
            card, seed = row._content()
            card.pop("change")
            states = [e.get("share_status") or e.get("source_status", "") for e in row._evidence(seed)]
            if any(states):
                card["source_states"] = ",".join(states)
            items.append(dict(card, topic=row.topic, version=row.version, at=row.published_at, first_version=first[row.topic]))
        return {"items": items, "bound": True, "next": items[-1]["topic"] if len(rows) > 30 else None}

    @api.model
    def _read_topic(self, org, topic, params):
        try:
            version, before = (int(params.get(key, 0)) for key in ("version", "before"))
        except (ValueError, TypeError) as exc:
            raise BadRequest() from exc
        if not 0 <= version < 2**31 or not 0 <= before < 2**31:
            raise BadRequest()
        result = self._edition(org, topic, version, before)
        if not result:
            raise NotFound()
        return result

    @api.model
    def _previous_changes(self, org, data):
        """The caller has opened this edition. Resolve its predecessor under the same scope."""
        if data["version"] <= 1:
            return None
        previous = self.search([
            ("organization_id", "=", org.id), ("topic", "=", data["topic"]),
            ("version", "=", data["version"] - 1), ("withdrawn", "=", False),
        ], limit=1)
        if not previous:
            return None
        # The payload may contain an inherited field, or an expired reference.
        # Use the same live projection as the edition page, never the stored text.
        prior, _ = previous._content()
        return [(field["label"], field["before"], field["after"]) for field in changed_fields(prior, data)]

    @api.model
    def _digest(self, org, topic, start, until):
        domain = [("organization_id", "=", org.id), ("topic", "=", topic), ("withdrawn", "=", False)]
        if not self.search_count(domain + [("current", "=", True)], limit=1):
            raise NotFound()
        recent = self.search(domain + [("published_at", ">=", start), ("published_at", "<", until)],
                             order="version desc", limit=7)
        baseline = self.search(domain + [("published_at", "<", start)], order="version desc", limit=1) if recent else self
        records = []
        for row in baseline | recent[:6].sorted("version"):
            content, seed = row._content()
            evidence = [{k: e[k] for k in ("name", "locator", "excerpt")} for e in row._evidence(seed) if e.get("excerpt")]
            records.append(dict(content, evidence=evidence, version=row.version, at=row.published_at, baseline=row == baseline))
        return {"records": records, "clipped": len(recent) > 6}
