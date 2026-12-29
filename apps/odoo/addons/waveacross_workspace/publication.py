"""Organization-owned editions. Import into an empty ledger only, with no public ORM access."""
from odoo import api, fields, models
from odoo.exceptions import AccessError, ValidationError


class Publication(models.Model):
    _name = "waveacross.publication"
    _description = "组织议题版本"
    _order = "topic, version desc"

    organization_id = fields.Many2one("waveacross.organization", required=True, ondelete="restrict")
    topic = fields.Char(required=True)
    version = fields.Integer(required=True)
    current = fields.Boolean(required=True)
    withdrawn = fields.Boolean(required=True)
    # The exact ISO timestamp, including microseconds and offset, is a revision precondition.
    published_at = fields.Char(required=True)
    payload = fields.Json()
    legacy_audit = fields.Json()
    _identity = models.Constraint("UNIQUE(organization_id,topic,version)", "议题版本重复。")
    _head = models.UniqueIndex("(organization_id,topic) WHERE current IS TRUE", "当前版本重复。")
    _valid = models.Constraint(
        "CHECK (version > 0 AND ((withdrawn AND current AND payload IS NULL AND legacy_audit IS NULL) "
        "OR (NOT withdrawn AND payload IS NOT NULL)))", "撤回的议题只能保留版本标记。",
    )

    @api.model
    def _load_editions(self, org, rows):
        """Private migration primitive. Never merge snapshots or resurrect a withdrawn edition."""
        if not self.env.is_superuser():
            raise AccessError("仅允许在迁移期间导入。")
        org.ensure_one()
        org._lock()
        if self.search_count([("organization_id", "=", org.id)], limit=1):
            raise ValidationError("目标组织已有版本。")
        heads, latest, withdrawn = {}, {}, set()
        for row in rows:
            topic, version = row["topic"], row["version"]
            if row["org"] != org.external_key:
                raise ValidationError("来源组织与目标组织不一致。")
            if row["current"]:
                if topic in heads:
                    raise ValidationError("议题有多个当前版本。")
                heads[topic] = version
            if row["withdrawn"]:
                if topic in latest or row["payload"] or row["legacy_audit"]:
                    raise ValidationError("撤回记录含有历史内容。")
                withdrawn.add(topic)
            elif topic in withdrawn:
                raise ValidationError("不能恢复已撤回议题的旧版本。")
            else:
                for item in row["payload"].get("evidence", []):
                    if "journal_seq" in item or (item.get("share_status") == "withheld" and
                                                 (item.get("excerpt") or item.get("locator"))):
                        raise ValidationError("需要先核对来源状态。")
            latest[topic] = max(latest.get(topic, 0), version)
        if heads != latest:
            raise ValidationError("议题缺少当前版本或存在更新的记录。")
        return self.create([{
            "organization_id": org.id, **{key: value for key, value in row.items() if key != "org"},
        } for row in rows])

    def _snapshot(self):
        """Private round-trip check. Includes legacy task metadata, never a member response."""
        if not self.env.is_superuser():
            raise AccessError("仅允许在迁移期间核对。")
        return [dict(org=r.organization_id.external_key, topic=r.topic, version=r.version, current=r.current,
                     withdrawn=r.withdrawn, published_at=r.published_at, payload=r.payload or False,
                     legacy_audit=r.legacy_audit or False) for r in self]

    @api.model
    def _edition(self, org, topic, version=0, before=0):
        """Project the approved fields only. Consumers must verify membership before use."""
        scope = [("organization_id", "=", org.id), ("topic", "=", topic), ("withdrawn", "=", False)]
        head = self.search(scope + [("current", "=", True)], limit=1)
        if not head:
            return None
        row = self.search(scope + [("version", "=", version)], limit=1) if version else head
        if not row:
            return None
        recent = self.search(scope + ([("version", "<", before)] if before else []), order="version desc", limit=31)
        return {
            "topic": topic, "version": row.version, "current_version": head.version, "at": row.published_at,
            **{k: row.payload.get(k, "") for k in ("title", "finding", "conditions", "next", "change")},
            "evidence": [{k: e[k] for k in ("name", "locator", "excerpt", "share_status") if k in e}
                         for e in row.payload.get("evidence", [])],
            "versions": [{"version": r.version, "at": r.published_at, "change": r.payload.get("change", "")}
                         for r in recent[:30]],
            "next_before": recent[29].version if len(recent) > 30 else None,
        }
