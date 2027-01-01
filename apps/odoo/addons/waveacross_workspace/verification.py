import hashlib
import json

from odoo import Command, api, fields, models
from odoo.fields import Domain
from odoo.exceptions import AccessError, UserError
from psycopg2.errors import UniqueViolation


CITATION_LABELS = {"challenge": "反例", "support": "支持证据", "context": "补充材料", "conditions": "条件不同"}


# Reuse the per-task inbox and mute preference, but never promote a
# difference in conditions to a counterexample on the map or in a draft.
NOTICE_LISTS = {CITATION_LABELS["challenge"]: "challenges", CITATION_LABELS["conditions"]: "comparisons"}


def revision(notes):
    return hashlib.sha256(json.dumps(notes, ensure_ascii=False).encode()).hexdigest()


class Challenge(models.Model):
    """An unread reference, separate from the authorship and timestamp of each report."""
    _name = "waveacross.challenge"
    _description = "验证中的证据更新"
    _log_access = False
    _order = "id desc"

    task_id = fields.Many2one("waveacross.verification", required=True, ondelete="cascade")
    citation_id = fields.Many2one("waveacross.verification", required=True, index=True, ondelete="cascade")
    _unique = models.Constraint("UNIQUE(task_id, citation_id)", "已提醒该成员。")

    @api.model
    def _on_accept(self, citation):
        # Multiple members can cite one message. A second review of the
        # same observation should not reopen a notice already dismissed.
        if self.env["waveacross.verification"].sudo().search_count([
            ("organization_id", "=", citation.organization_id.id), ("topic", "=", citation.topic),
            ("version", "=", citation.version), ("state", "=", "accepted"),
            ("report", "=", citation.report), ("source_revision", "=", citation.source_revision),
            ("source_message_id", "=", citation.source_message_id.id), ("call_id", "=", citation.call_id.id),
            ("message_number", "=", citation.message_number), ("id", "!=", citation.id),
        ], limit=1):
            return
        tasks = self.env["waveacross.verification"].sudo().search([
            ("organization_id", "=", citation.organization_id.id), ("topic", "=", citation.topic),
            ("version", "=", citation.version), ("source_revision", "=", False),
            ("mute_challenges", "=", False), ("state", "in", ("claimed", "pending", "returned")),
            ("membership_id.state", "=", "trusted"), ("membership_id.kind", "=", "internal"),
            ("membership_id.user_id.active", "=", True),
            ("membership_id.user_id", "not in", (citation.membership_id.user_id.id, citation.reviewer_id.id)),
        ])
        self.sudo().create([{"task_id": task.id, "citation_id": citation.id} for task in tasks])

    @api.model
    def _mine(self, member, topics=None):
        self.env["waveacross.verification"]._check_current(member)
        domain = [
            ("task_id.membership_id", "=", member.id), ("task_id.mute_challenges", "=", False),
            ("task_id.state", "in", ("claimed", "pending", "returned")),
            ("citation_id.state", "=", "accepted"), ("citation_id.organization_id", "=", member.organization_id.id),
            ("citation_id.report", "in", list(NOTICE_LISTS)), ("citation_id.source_revision", "!=", False),
        ]
        if topics is not None:
            domain.append(("task_id.topic", "in", list(topics)))
        return self.sudo().search(domain).filtered(lambda n: (
            n.task_id.topic == n.citation_id.topic and n.task_id.version == n.citation_id.version
        ))

    @api.model
    def _pending(self, member, topic, version, values):
        ref = int(values.get("record_id", 0))
        notice = self._mine(member, [topic]).filtered(lambda n: n.citation_id.id == ref)
        row = notice.citation_id
        if (not row or row.version != version or row.source_revision != values.get("revision")
                or row.report != values.get("category", CITATION_LABELS["challenge"])
                or not row._live_quote()):
            raise UserError("证据已变化或已处理，请查看当前版本。")
        return notice


# A pending source is already the review item for this claim. On return,
# withdrawal or a source edit the original task becomes available immediately.
FREE_CLAIM = ("result_ids", "not any", [("state", "=", "pending")])


class Verification(models.Model):
    _name = "waveacross.verification"
    _description = "组织发布版本的成员验证报告"
    _order = "id desc"

    membership_id = fields.Many2one("waveacross.membership", required=True, ondelete="restrict", index=True)
    organization_id = fields.Many2one(related="membership_id.organization_id", store=True, index=True)
    topic = fields.Char(required=True)
    version = fields.Integer(required=True)
    report = fields.Text()
    locator = fields.Char()
    state = fields.Selection([("claimed", "正在验证"), ("released", "已交回"), ("pending", "待复核"), ("accepted", "已复核"),
                              ("returned", "待补充"), ("withdrawn", "已撤回")], required=True)
    reviewer_id = fields.Many2one("res.users", ondelete="restrict")
    note = fields.Char()
    lead = fields.Boolean()
    mute_challenges = fields.Boolean(copy=False)
    claim_id = fields.Many2one("waveacross.verification", ondelete="restrict", copy=False, index="btree_not_null")
    result_ids = fields.One2many("waveacross.verification", "claim_id")
    _one_result = models.UniqueIndex(
        "(claim_id) WHERE claim_id IS NOT NULL AND state = 'pending'", "已有复测结果待复核。",
    )
    # Discuss comments can be deleted, so retain their original number. Imported
    # messages keep a tombstone on withdrawal and can use a real foreign key.
    source_message_id = fields.Many2one("waveacross.source.message", ondelete="restrict", index=True)
    message_number = fields.Integer(required=True, default=0)
    call_id = fields.Many2one("waveacross.call", ondelete="restrict", index=True)
    source_revision = fields.Char()
    minute_passage = fields.Char()
    _one_per_member = models.Constraint(
        "UNIQUE NULLS NOT DISTINCT (membership_id, topic, version, message_number, source_message_id)",
        "已有相同的验证记录。",
    )
    _citation_target = models.Constraint(
        "CHECK ((message_number = 0 AND call_id IS NULL AND "
        "((source_message_id IS NULL) = (source_revision IS NULL))) OR "
        "(message_number > 0 AND call_id IS NOT NULL AND source_message_id IS NULL AND source_revision IS NOT NULL))",
        "每条引用需要一个明确的出处。",
    )
    _one_lead = models.UniqueIndex(
        "(organization_id, topic, version) WHERE lead IS TRUE AND state IN ('claimed','pending','returned')",
        "已有成员正在跟进；可以在页面上确认独立复测。",
    )

    @api.model
    def _may_review(self, member):
        actor, org = self.env.user, member.organization_id
        return actor == org.business_reviewer_id or (actor == org.reviewer_id and
            actor.has_group("waveacross_governance.group_platform_reviewer"))

    @api.model
    def _check_current(self, member):
        actor = self.env.user
        if (actor != member.user_id or not actor.active or member.state != "trusted" or member.kind != "internal"
                or member.organization_id.state != "approved"):
            raise AccessError("成员资格已变化，请重新打开组织研究。")

    @api.model
    def _to_review(self, member):
        self._check_current(member)
        if not self._may_review(member):
            return self.sudo().browse()
        return self.sudo().search([
            ("organization_id", "=", member.organization_id.id),
            ("membership_id.user_id", "!=", self.env.uid), ("state", "=", "pending"),
        ], order="write_date asc, id asc", limit=5)

    @api.model
    def _withdraw_source(self, domain):
        self.sudo().search(domain + [("state", "in", ("pending", "returned"))]).write({"state": "withdrawn"})

    @api.model
    def _map_origins(self, member, items, *, offers=()):
        """Project only current reviewed references. Read each source family as a batch."""
        self._check_current(member)
        topics = {item["topic"]: item for item in items}
        org = member.organization_id
        rows = self.sudo().search([
            ("organization_id", "=", org.id), ("state", "=", "accepted"),
            ("topic", "in", list(topics)), ("source_revision", "!=", False),
        ]).filtered(lambda r: r.version == topics[r.topic]["version"])
        ledger = self.env["waveacross.publication"].sudo()
        versions = {k: v["version"] for k, v in topics.items()}
        seen = set()
        for topic, selection in ledger._meeting_sources(org, versions):
            target = selection["target"]
            topics[topic].setdefault("origins", []).append(target)
            seen.add((topic, target.get("call", False), target.get("source", False)))
        rows |= ledger._linked(org, versions)
        if not rows:
            return
        unread = set(self.env["waveacross.challenge"]._mine(member, topics).citation_id.ids)
        origins = list(rows._current_origins(org))
        for edition in self.env["waveacross.publication"]._contributions(member, origins=origins):
            if versions.get(edition.topic) == edition.version:
                topics[edition.topic]["contribution"] = True
        suggestions = self.env["waveacross.contact"]._participants(
            member, [row for row, _, _ in origins if row.id in unread], offers=offers)
        for row, target, _ in origins:
            item = topics[row.topic]
            if row.id in unread and row.version == item["version"]:
                ref = {"report": row.id, **target}
                if row.id in suggestions:
                    role = suggestions[row.id][1]
                    ref["canDiscuss" if role == "contributor" else "reviewerAvailable"] = True
                item.setdefault(NOTICE_LISTS[row.report], []).append(ref)
            key = (row.topic, row.call_id.id, row.source_message_id.id)
            if key not in seen:
                item.setdefault("origins", []).append(target)
                seen.add(key)

    def _current_origins(self, org):
        """Recheck the original revision against the live source, including paused feeds."""
        rows = self
        messages = rows.mapped("source_message_id")
        calls = rows.mapped("call_id").filtered(lambda c: c.organization_id == org and c.ended_at)
        quotes = {}
        if messages:
            sources = self.env["waveacross.source"]._visible(org)
            for msg in messages.search(messages._shared_domain(sources) + [("id", "in", messages.ids)]):
                quotes[msg.id] = msg.source_id._shared_quote(msg)
        comments = {}
        if calls:
            domain = calls._comment_domain() & Domain("id", "in", rows.mapped("message_number"))
            comments = {m.id: m for m in self.env["mail.message"].sudo().search(domain)}
        for row in rows:
            if row.call_id:
                if row.call_id not in calls:
                    continue
                quote = row.call_id._shared_quote(comments.get(row.message_number))
                target = {"call": row.call_id.id}
            else:
                msg = row.source_message_id
                quote = quotes.get(msg.id)
                target = {"source": msg.id, "edit": msg.edit_number}
            if quote and quote["revision"] == row.source_revision:
                yield row, target, quote

    def _live_quote(self):
        self.ensure_one()
        origin = self.call_id or self.source_message_id.source_id
        if not origin or origin.organization_id != self.organization_id:
            return None
        quote = origin._citation(self.message_number or self.source_message_id.id)
        return quote if quote and quote["revision"] == self.source_revision else None

    @api.model
    def _open_claims(self, member, topics):
        self._check_current(member)
        return self.sudo().search([
            ("membership_id", "=", member.id), ("topic", "in", list(topics)),
            ("state", "=", "claimed"), FREE_CLAIM,
        ])

    @api.model
    def _cite(self, member, topic, version, values):
        """Run under the organization lock. Never persist chat text or accept a client locator."""
        org = member.organization_id
        call_id, number = int(values.get("call", 0)), int(values.get("message", 0))
        label = CITATION_LABELS.get(values.get("kind"))
        source_id = int(values.get("source", 0))
        if not label or bool(call_id) == bool(source_id) or not 0 < (call_id or source_id) < 2**31:
            raise UserError("请选择一条原文和证据类型。")
        origin = self.env["waveacross.call" if call_id else "waveacross.source"].sudo().search([
            ("id", "=", call_id or source_id), ("organization_id", "=", org.id),
        ])
        quote = origin._citation(number) if origin else None
        if not quote or quote["revision"] != values.get("revision"):
            raise UserError("发言已变化或无法读取，请返回会议重新选择。" if call_id else "群消息已变化或无法读取，请重新选择。")
        passage = False
        if values.get("passage"):
            from .feishu_minutes import reviewed_passage
            if not source_id or origin.provider != "feishu":
                raise UserError("只能给飞书分享消息附上妙记段落。")
            passage = reviewed_passage(number, values["passage"])
        model = self.sudo()
        if values.get("discussion"):
            link = origin._discussion_origin(member) if call_id else None
            if not link or (link.topic, link.version) != (topic, version):
                raise UserError("会议关联已变化，请返回原文重新选择议题。")
        existing = model.search([
            ("membership_id", "=", member.id), ("topic", "=", topic),
            ("version", "=", version), ("message_number", "=", number if call_id else 0),
            ("source_message_id", "=", number if source_id else False),
        ], limit=1)
        claim_id = int(values.get("claim", 0))
        if existing and existing.state in ("pending", "accepted") and existing._live_quote():
            if existing.report == label and (existing.claim_id.id or 0) == claim_id and existing.minute_passage == passage:
                return
            raise UserError("这条原文已经提交，请先查看复核状态。")
        if existing and existing.claim_id and existing.state == "pending":
            raise UserError("请先撤回待复核的复测结果，再选择新原文。")
        if "original_review" in values:
            item = self.env["waveacross.source.message"].sudo().browse(number) if source_id else None
            review = item._original_review(member, item._feishu_parent_quote()) if item else None
            if (not review or review["review_stamp"] != values["original_review"]
                    or (review["topic"], review["version"]) != (topic, version)):
                raise UserError("原文上下文或建议已变化，请重新打开原文核对。")
        if claim_id:
            claim = self._open_claims(member, [topic]).filtered(
                lambda task: task.id == claim_id and task.version == version)
            if not claim:
                raise UserError("验证任务已变化，请重新核对本版认领。")
        fields_to_write = {
            "claim_id": claim_id or False, "call_id": call_id or False, "message_number": number if call_id else 0,
            "source_message_id": number if source_id else False, "source_revision": quote["revision"],
            "minute_passage": passage,
            "report": label, "state": "pending", "note": False, "reviewer_id": False,
        }
        if existing:
            self.env["waveacross.challenge"].sudo().search([("citation_id", "=", existing.id)]).unlink()
            existing.write(fields_to_write)
        else:
            existing = model.create({**fields_to_write, "membership_id": member.id, "topic": topic, "version": version})
        if source_id and (existing.source_message_id.match_due or existing.source_message_id.suggested_edition_id):
            existing.source_message_id._clear_match()
        org._log(self.env.user, "提交会议证据" if call_id else "提交群聊证据", member,
                 f"{topic} v{version} · #{existing.id} · {origin.id}/{number}")
        if claim_id:
            org._log(self.env.user, "引用原文提交复测", member, f"{topic} v{version} · #{claim_id} → #{existing.id}")

    @api.model
    def _for_version(self, member, topic, version):
        self._check_current(member)
        review = self._may_review(member)
        records = self.sudo().search([
            ("membership_id.organization_id", "=", member.organization_id.id), ("topic", "=", topic),
            ("version", "=", version), "|", ("membership_id", "=", member.id),
            ("state", "in", ["claimed", "pending", "returned", "accepted"]),
        ])
        output = []
        hidden_claims = {r.claim_id.id for r in records if r.claim_id and (
            (r.state == "pending" and r.claim_id.state == "claimed")
            or (r.state == "accepted" and r.claim_id.state == "released"))}
        for r in records:
            mine = r.membership_id == member
            if (mine or review) and r.id in hidden_claims:
                continue
            if r.state in ("claimed", "returned") and (r.membership_id.state != "trusted" or not r.membership_id.user_id.active):
                continue
            visible = mine or (review and r.state in ("pending", "returned")) or r.state == "accepted"
            if r.source_revision and not visible:
                continue
            quote = r._live_quote() if r.source_revision and r.state != "withdrawn" else None
            stale = bool(r.source_revision and r.state != "withdrawn" and not quote)
            if stale or (r.source_revision and r.state == "withdrawn"):
                visible = False
            pending_result = bool(r.claim_id and r.state == "pending")
            output.append({
                "retest": bool(r.claim_id), "pending_result": pending_result,
                "unverified": bool(stale and r.source_message_id and r.source_message_id.slack_unverified),
                "muted": mine and (r.claim_id if pending_result else r).mute_challenges,
                "citation": bool(r.source_revision), "quote": quote, "stale": stale,
                "minute_passage": r.minute_passage if visible and quote else False,
                "id": r.id, "author": r.membership_id.user_id.display_name,
                "report": r.report if visible else "", "locator": r.locator if visible else "",
                "state": r.state, "note": r.note if visible else "", "mine": mine,
                "reviewer": r.reviewer_id.display_name if visible and r.reviewer_id else "", "updated": r.write_date,
                "reviewable": review and r.state == "pending" and r.membership_id.user_id != self.env.user})
        return output

    @api.model
    def _prior_claim(self, member, topic, version):
        """Only unsubmitted work can move. Reports stay on the edition reviewed."""
        self._check_current(member)
        prior = self.sudo().search([
            ("membership_id", "=", member.id), ("topic", "=", topic), ("version", "<", version),
            ("source_revision", "=", False), ("state", "=", "claimed"), FREE_CLAIM,
        ], order="version desc", limit=1)
        if prior:
            # Keep older work in history. A new plan after a completed one
            # needs a fresh owner, even when the same person returns.
            head = self.env["waveacross.publication"].sudo().search([
                ("organization_id", "=", member.organization_id.id), ("topic", "=", topic),
                ("version", "=", version),
            ], limit=1)
            if head and prior.version <= (head.payload or {}).get("last_completed", 0):
                return self.browse()
        return prior

    @api.model
    def _continue_claim(self, member, data, values):
        # Caller reads the latest edition under the organization lock. Reuse
        # normal claim/release guards and audit both transitions atomically.
        topic, version = data["topic"], data["version"]
        previous = self._prior_claim(member, topic, version)
        if (not previous or str(previous.id) != values.get("previous")
                or version != data["current_version"]
                or self.env["waveacross.publication"]._stamp(data) != values.get("expected")):
            raise UserError("认领、版本或出处已变化，请核对后再继续。")
        with self.env.cr.savepoint():
            self._decide(member, topic, version, "claim", values)
            self._decide(member, topic, previous.version, "release", {})
            if values.get("remind") == "day":
                reminders = self.env["waveacross.followup"]
                if not reminders._mine(member, [topic]):
                    reminders._set(member, topic, "day")

    @api.model
    def _decide(self, member, topic, version, action, values):
        org = member.organization_id
        org._lock()
        member.invalidate_recordset()
        actor = self.env.user
        self._check_current(member)
        domain = [("topic", "=", topic), ("version", "=", version)]
        model = self.with_context({}).sudo()
        if action == "cite":
            return self._cite(member, topic, version, values)
        challenges = self.env["waveacross.challenge"]
        if action == "read_challenge":
            return challenges._pending(member, topic, version, values).unlink()
        if action in ("mute_challenges", "resume_challenges"):
            task = model.search(domain + [
                ("id", "=", int(values.get("record_id", 0))), ("membership_id", "=", member.id),
                ("state", "in", ("claimed", "pending", "returned")),
            ], limit=1)
            if task and task.source_revision:
                task = task.claim_id if task.state == "pending" else None
            if not task or task.membership_id != member or task.state not in ("claimed", "pending", "returned"):
                raise UserError("验证任务已变化，请重新查看。")
            task.mute_challenges = action == "mute_challenges"
            if task.mute_challenges:
                challenges.sudo().search([("task_id", "=", task.id)]).unlink()
            return
        if action in ("claim", "release", "submit", "withdraw"):
            target = [("source_revision", "=", False)]
            if action == "withdraw" and values.get("record_id"):
                target = [("id", "=", int(values["record_id"]))]
            record = model.search(domain + target + [("membership_id", "=", member.id)], limit=1)
            if record and record.state == "claimed" and any(item.state == "pending" for item in record.result_ids):
                raise UserError("复测结果待复核，请先撤回再修改。")
            if action == "claim":
                edition = self.env["waveacross.publication"].sudo().search([
                    ("organization_id", "=", org.id), ("topic", "=", topic), ("version", "=", version),
                ], limit=1)
                if edition and (edition.payload or {}).get("plan_closed"):
                    raise UserError("本版没有待认领的验证计划。")
                if record and any(item.state == "accepted" and item._live_quote() for item in record.result_ids):
                    raise UserError("本版复测结果已通过复核。")
                if record and record.state == "claimed":
                    return
                if record and record.state not in ("released", "withdrawn"):
                    raise UserError("已有该版本的验证记录，请查看处理状态。")
                abandoned = model.search(domain + [("organization_id", "=", org.id),
                    ("state", "in", ["claimed","returned"]), "|",
                    ("membership_id.state", "!=", "trusted"), ("membership_id.user_id.active", "=", False)])
                if abandoned:
                    abandoned.write({"state":"released"})
                    abandoned.flush_recordset(["state"])
                other_work = model.search_count(domain + target + [
                    ("membership_id.organization_id", "=", org.id), ("membership_id", "!=", member.id),
                    ("state", "in", ["claimed", "pending", "returned"]),
                ])
                if other_work and values.get("independent") != "yes":
                    raise UserError("已有成员在跟进。若确需独立复测，请确认后再认领。")
                update = {"state": "claimed", "lead": values.get("independent") != "yes"}
                try:
                    with self.env.cr.savepoint():
                        if record:
                            record.write({**update, "report": False, "locator": False, "note": False, "reviewer_id": False})
                        else:
                            record = model.create({**update, "membership_id": member.id, "topic": topic, "version": version})
                        record.flush_recordset()
                except UniqueViolation:
                    raise UserError("本版认领状态刚刚更新，请重新查看负责人。")
                org._log(actor, "成员认领版本验证", member, f"{topic} v{version} · #{record.id}")
                return
            if action == "release":
                if record and record.state == "released":
                    return
                if not record or record.state != "claimed":
                    raise UserError("仅能交回本人正在进行的验证。")
                record.write({"state": "released"})
                challenges.sudo().search([("task_id", "=", record.id)]).unlink()
                org._log(actor, "成员交回版本验证", member, f"{topic} v{version} · #{record.id}")
                return
            if action == "withdraw":
                if not record or record.state not in ("pending", "returned"):
                    raise UserError("这份报告已经处理，请重新查看。")
                record.write({"state": "withdrawn"})
                challenges.sudo().search([("task_id", "=", record.id)]).unlink()
                org._log(actor, "成员撤回验证报告", member, f"{topic} v{version} · #{record.id}")
                return
            report, locator = values.get("report", "").strip(), values.get("locator", "").strip()
            if not report or len(report) > 1500 or not locator or len(locator) > 260:
                raise UserError("请填写验证结果和定位信息。")
            if record and record.state in ("pending", "accepted"):
                if record.report == report and record.locator == locator:
                    return
                raise UserError("已有报告正在复核或已批准。")
            update = {"report": report, "locator": locator, "state": "pending", "note": False, "reviewer_id": False}
            if not record or record.state not in ("claimed", "returned"):
                raise UserError("请先在本版本认领验证。")
            record.write(update)
            org._log(actor, "成员提交验证报告", member, f"{topic} v{version} · #{record.id}")
            return
        if action not in ("accept", "return") or not self._may_review(member):
            raise AccessError("需要本组织的独立业务或权限审核人。")
        record = model.search(domain + [("id", "=", int(values.get("record_id", 0))),
                              ("membership_id.organization_id", "=", org.id)], limit=1)
        note = values.get("note", "").strip()
        if not record or record.state != "pending" or record.membership_id.user_id == actor:
            raise UserError("此报告不可复核。")
        if bool(record.claim_id) != (values.get("retest") == "yes"):
            raise UserError("复测关联已变化，请重新复核。")
        if record.source_revision and action == "accept":
            if record.claim_id and (record.claim_id.state != "claimed"
                    or record.claim_id.membership_id != record.membership_id
                    or record.claim_id.topic != topic or record.claim_id.version != version
                    or record.membership_id.state != "trusted" or not record.membership_id.user_id.active):
                raise UserError("认领或成员资格已变化，请退回补充。")
            if values.get("category") != record.report:
                raise UserError("证据类型已变化，请重新复核。")
            if record.source_message_id and record.source_message_id.slack_unverified:
                raise UserError("暂时无法核对 Slack 原文，请稍后重试。")
            if values.get("revision") != record.source_revision or not record._live_quote():
                raise UserError("原文已变化或撤回，请退回补充。")
        if not note or len(note) > 260:
            raise UserError("请填写复核依据。")
        record.write({"state": "accepted" if action == "accept" else "returned", "reviewer_id": actor.id, "note": note})
        if action == "accept":
            org._refresh_maps()
            if record.claim_id:
                record.claim_id.write({"state": "released"})
                challenges.sudo().search([("task_id", "=", record.claim_id.id)]).unlink()
                org._log(actor, "复测通过并结束认领", record.membership_id,
                         f"{topic} v{version} · #{record.claim_id.id} → #{record.id}")
            if record.source_revision and record.report in NOTICE_LISTS:
                challenges._on_accept(record)
            elif not record.source_revision:
                challenges.sudo().search([("task_id", "=", record.id)]).unlink()
        org._log(actor, "通过验证报告" if action == "accept" else "退回验证报告", record.membership_id,
                 f"{topic} v{version} · #{record.id}")


class Membership(models.Model):
    _inherit = "waveacross.membership"

    def _transition(self, operation, **kwargs):
        result = super()._transition(operation, **kwargs)
        if operation in ("leave", "revoke"):
            self.sudo().user_id._bus_send("waveacross/map_changed", {})
            self.sudo().organization_id._refresh_maps()
            self.env["waveacross.publication"].sudo().search([("watch_member_ids", "in", [self.id])]).write(
                {"watch_member_ids": [Command.unlink(self.id)]})
            self.env["waveacross.challenge"].sudo().search([("task_id.membership_id", "=", self.id)]).unlink()
            self.env["waveacross.publication"].sudo().search([
                ("citation_id.membership_id", "=", self.id), ("contribution_unread", "=", True),
            ]).write({"contribution_unread": False})
            self.env["waveacross.verification"].sudo().search([
                ("membership_id", "=", self.id), ("state", "=", "claimed"),
            ]).write({"state": "released"})
            self.env["waveacross.verification"].sudo().search([
                ("membership_id", "=", self.id), "|", ("state", "=", "returned"),
                "&", ("state", "=", "pending"), ("source_revision", "!=", False),
            ]).write({"state": "withdrawn"})
        return result
