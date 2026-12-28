from odoo import api, fields, models
from odoo.exceptions import AccessError, UserError
from psycopg2.errors import UniqueViolation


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
    _one_per_member = models.Constraint("UNIQUE(membership_id, topic, version)", "此版本已有你的报告。")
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
    def _for_version(self, member, topic, version):
        self._check_current(member)
        review = self._may_review(member)
        records = self.sudo().search([
            ("membership_id.organization_id", "=", member.organization_id.id), ("topic", "=", topic),
            ("version", "=", version), "|", ("membership_id", "=", member.id),
            ("state", "in", ["claimed", "pending", "returned", "accepted"]),
        ])
        output = []
        for r in records:
            mine = r.membership_id == member
            if r.state in ("claimed", "returned") and (r.membership_id.state != "trusted" or not r.membership_id.user_id.active):
                continue
            visible = mine or (review and r.state in ("pending", "returned")) or r.state == "accepted"
            output.append({"id": r.id, "author": r.membership_id.user_id.display_name,
                "report": r.report if visible else "", "locator": r.locator if visible else "",
                "state": r.state, "note": r.note if visible else "", "mine": mine,
                "reviewer": r.reviewer_id.display_name if visible and r.reviewer_id else "", "updated": r.write_date,
                "reviewable": review and r.state == "pending" and r.membership_id.user_id != self.env.user})
        return output

    @api.model
    def _decide(self, member, topic, version, action, values):
        org = member.organization_id
        org._lock()
        member.invalidate_recordset()
        actor = self.env.user
        self._check_current(member)
        domain = [("topic", "=", topic), ("version", "=", version)]
        model = self.with_context({}).sudo()
        if action in ("claim", "release", "submit", "withdraw"):
            record = model.search(domain + [("membership_id", "=", member.id)], limit=1)
            if action == "claim":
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
                other_work = model.search_count(domain + [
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
                record.write({"state":"released"})
                org._log(actor, "成员交回版本验证", member, f"{topic} v{version} · #{record.id}")
                return
            if action == "withdraw":
                if not record or record.state not in ("pending", "returned"):
                    raise UserError("这份报告已经处理，请重新查看。")
                record.write({"state": "withdrawn"})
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
        if not note or len(note) > 260:
            raise UserError("请填写复核依据。")
        record.write({"state": "accepted" if action == "accept" else "returned", "reviewer_id": actor.id, "note": note})
        org._log(actor, "通过验证报告" if action == "accept" else "退回验证报告", record.membership_id,
                 f"{topic} v{version} · #{record.id}")


class Membership(models.Model):
    _inherit = "waveacross.membership"

    def _transition(self, operation, **kwargs):
        result = super()._transition(operation, **kwargs)
        if operation in ("leave", "revoke"):
            self.env["waveacross.verification"].sudo().search([
                ("membership_id", "=", self.id), ("state", "=", "claimed"),
            ]).write({"state": "released"})
            self.env["waveacross.verification"].sudo().search([
                ("membership_id", "=", self.id), ("state", "=", "returned"),
            ]).write({"state": "withdrawn"})
        return result
