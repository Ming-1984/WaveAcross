import uuid
from datetime import timedelta
from markupsafe import Markup

from odoo import api, fields, models
from odoo.exceptions import AccessError, UserError, ValidationError


POLICY_VERSION = "WA-1"
POLICY_TEXT = "仅在获准组织和项目内使用资料，遵守保密约定。会议记录、摘要、转发和向 AI 提供资料须有来源授权。离组后停止访问与转发。"
ORG_STATES = [
    ("pending", "待平台审核"), ("changes", "待补件"), ("approved", "已批准"),
    ("rejected", "已拒绝"), ("suspended", "已暂停"),
]
MEMBER_STATES = [
    ("invited", "待本人认领"), ("business", "待业务审核"),
    ("security", "待权限审核"), ("rules", "待签收规则"),
    ("trial", "L1 · 试用"), ("trusted", "L2 · 正式成员"),
    ("external", "LX · 限定项目"), ("revoked", "已撤销"),
    ("left", "已退出"), ("declined", "已拒绝"), ("expired", "已到期"),
]
CLOSED = {"revoked", "left", "declined", "expired"}


def signed_user(env):
    if not env.user.active or env.user._is_public():
        raise AccessError("请先登录有效的个人账号。")
    return env.user


def checked_text(value, label, limit):
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > limit:
        raise ValidationError(f"请填写{label}，最多 {limit} 字。")
    return value.strip()


class Organization(models.Model):
    _name = "waveacross.organization"
    _description = "WaveAcross 组织"
    _order = "id desc"

    name = fields.Char(required=True)
    proof = fields.Text(string="公开证明或授权说明", required=True)
    external_key = fields.Char(required=True, readonly=True, copy=False)
    # Leave pre-upgrade records on their existing publication store.
    native_editions = fields.Boolean(readonly=True, copy=False)
    native_meetings = fields.Boolean(readonly=True, copy=False)
    # Each activation applies only to invitations issued under that policy.
    community_policy = fields.Char(readonly=True, copy=False)
    owner_id = fields.Many2one("res.users", required=True, readonly=True, ondelete="restrict", string="负责人")
    business_reviewer_id = fields.Many2one("res.users", readonly=True, ondelete="restrict", string="业务审核人")
    reviewer_id = fields.Many2one("res.users", readonly=True, ondelete="restrict", string="安全审核人")
    state = fields.Selection(ORG_STATES, required=True, readonly=True, default="pending", string="组织状态")
    review_note = fields.Text(readonly=True, string="最近审核说明")
    _key_unique = models.Constraint("UNIQUE(external_key)", "组织标识已存在。")

    @api.model_create_multi
    def create(self, vals_list):
        actor = signed_user(self.env)
        vals_clean = []
        for vals in vals_list:
            if set(vals) - {"name", "proof"}:
                raise AccessError("组织身份和审批状态由系统管理。")
            vals_clean.append({
                "name": checked_text(vals.get("name"), "组织名称", 120),
                "proof": checked_text(vals.get("proof"), "组织证明（请勿提交敏感证件）", 2400),
                "owner_id": actor.id, "external_key": str(uuid.uuid4()), "native_editions": True,
                "native_meetings": True, "state": "pending",
            })
        records = super(Organization, self.with_context({}).sudo()).create(vals_clean)
        for org in records:
            org._log(actor, "提交组织申请")
        return self.browse(records.ids)

    def write(self, vals):
        raise AccessError("请使用组织审核流程变更资料。")

    @api.ondelete(at_uninstall=False)
    def _unlink_except_module_removal(self):
        raise AccessError("组织记录需要保留审批历史。")

    def copy(self, default=None):
        raise AccessError("请单独提交新组织的申请。")

    def _log(self, actor, action, membership=None, note=None):
        self.env["waveacross.audit"].sudo().with_context({})._append({
            "organization_id": self.id, "membership_id": membership.id if membership else False,
            "actor_id": actor.id, "name": action, "note": note or False,
        })

    def _notify(self, user, subject, invitation=None):
        if user.partner_id.email:
            portal_url = self.get_base_url().rstrip("/") + "/my/waveacross"
            if invitation:
                portal_url += f"?invitation={invitation.id}"
            self.env["mail.mail"].sudo().with_context({}).create({
                "subject": subject,
                "recipient_ids": [(4, user.partner_id.id)],
                "body_html": Markup('<p>%s</p><p><a href="%s">使用本人账号查看组织与邀请</a></p>') % (subject, portal_url),
            })

    def _lock(self):
        self.ensure_one()
        self.env.cr.execute("SELECT id FROM waveacross_organization WHERE id = %s FOR UPDATE", [self.id])
        if not self.env.cr.fetchone():
            raise AccessError("组织不可见。")
        self.invalidate_recordset()

    def _transition(self, operation, note="", business_login="", owner_login="", security_login=""):
        self.ensure_one()
        actor = signed_user(self.env)
        org = self.with_context({}).sudo()
        platform = actor.has_group("waveacross_governance.group_platform_reviewer")
        if not org.exists() or (not platform and actor != org.owner_id):
            raise AccessError("没有该组织的审核权限。")
        org._lock()
        if operation in ("community_on", "community_off"):
            if actor != org.owner_id or org.state != "approved":
                raise AccessError("仅已获批准组织的负责人可设置内部邀请方式。")
            enable = operation == "community_on"
            if bool(org.community_policy) == enable:
                return
            values = {"community_policy": str(uuid.uuid4()) if enable else False}
            label = "启用负责人直接邀请" if enable else "恢复内部成员逐级审核"
        elif operation == "resubmit":
            if actor != org.owner_id or org.state not in ("changes", "rejected"):
                raise AccessError("仅发起人能补充待补件或已拒绝的申请。")
            values = {"proof": checked_text(note, "补充证明", 2400), "state": "pending"}
            label = "发起人重新提交"
        else:
            if not platform or actor == org.owner_id:
                raise AccessError("须由独立的平台审核人处理组织申请。")
            transitions = {
                "approve": (("pending",), "approved", "批准组织"),
                "changes": (("pending",), "changes", "要求补件"),
                "reject": (("pending",), "rejected", "拒绝申请"),
                "suspend": (("approved",), "suspended", "暂停组织"),
                "resume": (("suspended",), "approved", "恢复组织"),
                "delegate": (("approved",), "approved", "调整业务审核人"),
                "handover": (("approved",), "approved", "移交组织负责人"),
                "replace_security": (("approved",), "approved", "移交安全审核"),
            }
            if operation not in transitions or org.state not in transitions[operation][0]:
                raise UserError("组织状态已变化，请刷新后查看。")
            _, state, label = transitions[operation]
            values = {"state": state, "review_note": checked_text(note, "审核依据", 1200)}
            if operation in ("approve", "delegate"):
                security = actor if operation == "approve" else org.reviewer_id
                if operation == "delegate" and (actor != security or not business_login.strip()):
                    raise AccessError("须由本组织独立的安全审核人指定新的业务审核账号。")
                business = org.owner_id
                if business_login.strip():
                    business = self.env["res.users"].with_context({}).sudo().search([
                        ("login", "=", business_login.strip()),
                    ], limit=1)
                if not business or not business.active or business._is_public() or business == security:
                    raise ValidationError("业务审核人与平台安全审核人须为两个不同的有效账号。")
                values["business_reviewer_id"] = business.id
                values["reviewer_id"] = security.id
                values["review_note"] += f" · 业务审核人 {business.display_name} (#{business.id})"
            if operation == "handover":
                successor = self.env["res.users"].with_context({}).sudo().search([
                    ("login", "=", owner_login.strip()),
                ], limit=1)
                if (not successor or successor._is_public() or successor in (org.owner_id, org.reviewer_id, actor)
                        or not self.env["waveacross.membership"].sudo().search_count([
                            ("organization_id", "=", org.id), ("user_id", "=", successor.id),
                            ("state", "=", "trusted"), ("kind", "=", "internal"),
                        ])):
                    raise ValidationError("新负责人须为本组织另一名正式内部成员，并与审核人保持独立。")
                values["owner_id"] = successor.id
                if org.community_policy:
                    values["community_policy"] = str(uuid.uuid4())
                if org.business_reviewer_id == org.owner_id:
                    values["business_reviewer_id"] = successor.id
                values["review_note"] += f" · 负责人 {org.owner_id.display_name} (#{org.owner_id.id}) → {successor.display_name} (#{successor.id})"
            if operation == "replace_security":
                replacement = self.env["res.users"].with_context({}).sudo().search([
                    ("login", "=", security_login.strip()),
                ], limit=1)
                if (not replacement or replacement in (org.owner_id, org.business_reviewer_id, org.reviewer_id)
                        or not replacement.has_group("waveacross_governance.group_platform_reviewer")):
                    raise ValidationError("请选择另一位与组织负责人和业务审核人独立的平台审核员。")
                values["reviewer_id"] = replacement.id
                values["review_note"] += f" · 安全审核人 {replacement.display_name} (#{replacement.id})"
        super(Organization, org).write(values)
        org._log(actor, label, note=values.get("review_note") or values.get("proof"))

    def action_open_portal(self):
        return {"type": "ir.actions.act_url", "url": "/my/waveacross", "target": "self"}

    def _can_nominate(self, actor):
        self.ensure_one()
        return self.state == "approved" and (actor in (self.owner_id, self.business_reviewer_id) or bool(
            self.env["waveacross.membership"].sudo().search_count([
                ("organization_id", "=", self.id), ("user_id", "=", actor.id),
                ("state", "=", "trusted"), ("kind", "=", "internal"),
            ])
        ))


class Membership(models.Model):
    _name = "waveacross.membership"
    _description = "WaveAcross 成员准入"
    _rec_name = "user_id"
    _order = "id desc"

    organization_id = fields.Many2one("waveacross.organization", required=True, readonly=True, ondelete="restrict", string="组织")
    user_id = fields.Many2one("res.users", required=True, readonly=True, ondelete="restrict", string="受邀账号")
    sponsor_id = fields.Many2one("res.users", required=True, readonly=True, ondelete="restrict", string="提名人")
    kind = fields.Selection([("internal", "内部成员"), ("external", "外部合作伙伴")], required=True, readonly=True, string="身份")
    state = fields.Selection(MEMBER_STATES, required=True, readonly=True, string="准入状态")
    invitation_deadline = fields.Datetime(required=True, readonly=True, string="邀请到期")
    community_policy = fields.Char(readonly=True, copy=False)
    scope = fields.Char(readonly=True, string="外部项目范围")
    external_until = fields.Date(readonly=True, string="外部授权截止日期（含当日，UTC）")
    business_by = fields.Many2one("res.users", readonly=True, ondelete="restrict", string="业务批准人")
    security_by = fields.Many2one("res.users", readonly=True, ondelete="restrict", string="权限批准人")
    policy_version = fields.Char(readonly=True, string="已签收规则版本")
    decision_notice = fields.Text(readonly=True, string="给受邀人的处理说明")
    accepted_at = fields.Datetime(readonly=True, string="签收时间")
    review_after = fields.Datetime(readonly=True, string="试用复核时间")
    _one_open = models.UniqueIndex(
        "(organization_id, user_id) WHERE state NOT IN ('left','revoked','declined','expired')",
        "此人在该组织已有有效申请或成员关系。",
    )

    @api.model_create_multi
    def create(self, vals_list):
        raise AccessError("请通过定向提名流程发出邀请。")

    def write(self, vals):
        raise AccessError("成员权限仅能通过审核流程修改。")

    @api.ondelete(at_uninstall=False)
    def _unlink_except_module_removal(self):
        raise AccessError("成员记录需要保留审批历史。")

    @api.model
    def _readable_organizations(self):
        actor = signed_user(self.env)
        return self.with_context({}).sudo().search([
            ("user_id", "=", actor.id), ("organization_id.state", "=", "approved"),
            ("state", "=", "trusted"), ("kind", "=", "internal"),
        ]).mapped("organization_id")

    def _requires_handover_to_leave(self):
        self.ensure_one()
        org = self.organization_id
        return self.state in ("trial", "trusted", "external") and self.user_id in (
            org.owner_id, org.business_reviewer_id, org.reviewer_id)

    def _direct_invitation(self):
        self.ensure_one()
        org = self.organization_id
        return (self.state == "invited" and self.kind == "internal" and self.sponsor_id == org.owner_id
                and org.owner_id.active and self.community_policy and self.community_policy == org.community_policy)

    def _is_expired(self, now):
        return (self.state == "invited" and self.invitation_deadline <= now) or (
            self.kind == "external" and self.external_until and self.external_until < now.date()
            and self.state not in CLOSED
        )

    @api.model
    def _nominate(self, org_id, login, kind, scope="", until=None):
        actor = signed_user(self.env)
        org = self.env["waveacross.organization"].with_context({}).sudo().browse(org_id)
        if not org.exists() or not org._can_nominate(actor):
            raise AccessError("仅获准组织的负责人或正式内部成员可提名。")
        org._lock()
        if not org._can_nominate(actor):
            raise AccessError("组织或提名人状态已变化。")
        if kind not in ("internal", "external"):
            raise ValidationError("请选择合法身份。")
        target = self.env["res.users"].with_context({}).sudo().search([("login", "=", login.strip())], limit=1)
        if not target or target._is_public() or target in (actor, org.business_reviewer_id, org.reviewer_id):
            raise ValidationError("请输入已开通并能独立接受邀请的 Odoo 账号，受邀者不能审批自己的入组。")
        if kind == "external" and (actor in (org.business_reviewer_id, org.reviewer_id) or
                not self.with_context({}).sudo().search_count([
                    ("organization_id", "=", org.id), ("user_id", "=", actor.id),
                    ("state", "=", "trusted"), ("kind", "=", "internal"),
                ])):
            raise AccessError("外部合作伙伴须由独立于业务与权限审核人的正式内部成员提名。")
        now = fields.Datetime.now()
        scope_text = False
        end = False
        if kind == "external":
            scope_text = checked_text(scope, "外部项目范围", 240)
            try:
                end = fields.Date.to_date(until)
            except (TypeError, ValueError):
                raise ValidationError("请填写有效的外部授权截止日期。")
            if not end or end < now.date():
                raise ValidationError("外部授权需要有效的截止日期。")
        model = self.with_context({}).sudo()
        previous = model.search([("organization_id", "=", org.id), ("user_id", "=", target.id), ("state", "not in", list(CLOSED))], limit=1)
        if previous:
            if not previous._is_expired(now):
                raise UserError("此人在该组织已有有效邀请或成员关系。")
            super(Membership, previous).write({"state": "expired"})
            # Release the partial unique index entry before inserting its successor.
            previous.flush_recordset(["state"])
            org._log(actor, "旧授权已到期", previous)
        record = super(Membership, model).create({
            "organization_id": org.id, "user_id": target.id, "sponsor_id": actor.id,
            "kind": kind, "scope": scope_text, "external_until": end,
            "invitation_deadline": now + timedelta(days=7), "state": "invited",
            "community_policy": org.community_policy if kind == "internal" and actor == org.owner_id else False,
        })
        org._log(actor, "发出定向邀请", record)
        org._notify(target, "WaveAcross 有一份发给你的组织邀请", invitation=record)
        return record

    def _transition(self, operation, *, policy="", reason=""):
        self.ensure_one()
        actor = signed_user(self.env)
        record = self.with_context({}).sudo()
        if not record.exists():
            raise AccessError("此项申请不可见。")
        org = record.organization_id
        current_sponsor = actor == record.sponsor_id and org._can_nominate(actor)
        security = actor == org.reviewer_id and actor.has_group("waveacross_governance.group_platform_reviewer")
        if actor not in (record.user_id, org.owner_id, org.business_reviewer_id) and not security and not current_sponsor:
            raise AccessError("此项申请不可见。")
        org._lock()
        record.invalidate_recordset()
        security = actor == org.reviewer_id and actor.has_group("waveacross_governance.group_platform_reviewer")
        now = fields.Datetime.now()
        if record.state in CLOSED:
            raise UserError("这段成员关系已经关闭。")
        if operation not in ("revoke", "reject", "promote"):
            reason = ""
        if operation == "leave" and actor == record.user_id and record._requires_handover_to_leave():
            raise UserError("你仍负责该组织的治理。请先由平台审核人移交相应职责，再退出组织。")
        if operation == "leave" and actor == record.user_id:
            values, label = {"state": "left"}, "本人退出或拒绝邀请"
        elif operation == "revoke" and (actor == org.owner_id or security or
                (actor == record.sponsor_id and org._can_nominate(actor) and record.state == "invited")):
            reason = checked_text(reason, "撤销原因", 1200)
            values, label = {"state": "revoked"}, "撤销邀请或成员权限"
        else:
            if org.state != "approved" or record._is_expired(now):
                raise UserError("该组织未开放或本次授权已经过期。")
            if operation == "join" and actor == record.user_id and record._direct_invitation():
                if policy != POLICY_VERSION:
                    raise ValidationError("请阅读并确认当前版本的成员规则。")
                values = {"state": "trusted", "policy_version": policy, "accepted_at": now}
                label = "签收规则并接受负责人邀请"
            elif operation == "claim" and actor == record.user_id and record.state == "invited":
                values, label = {"state": "business"}, "受邀账号认领"
            elif (operation == "business" and actor == org.business_reviewer_id and record.state == "business"
                  and actor != record.user_id and (record.kind == "internal" or actor != record.sponsor_id)):
                values, label = {"business_by": actor.id, "state": "security"}, "业务审核通过"
            elif (operation == "security" and security and record.state == "security"
                  and actor not in (record.business_by, record.user_id) and (record.kind == "internal" or actor != record.sponsor_id)):
                values, label = {"security_by": actor.id, "state": "rules"}, "权限审核通过"
            elif operation == "reject" and ((record.state == "business" and actor == org.business_reviewer_id)
                    or (record.state == "security" and security)):
                reason = checked_text(reason, "拒绝原因", 1200)
                values, label = {"state": "declined"}, "审核拒绝"
            elif operation == "accept" and record.state == "rules" and actor == record.user_id:
                if policy != POLICY_VERSION:
                    raise ValidationError("请阅读并确认当前版本的成员规则。")
                values = {"state": "trial" if record.kind == "internal" else "external",
                          "policy_version": POLICY_VERSION, "accepted_at": now,
                          "review_after": now + timedelta(days=30) if record.kind == "internal" else False}
                label = "本人签收成员规则"
            elif operation == "promote" and record.state == "trial" and security:
                if not record.review_after or now < record.review_after:
                    raise UserError("尚未满三十天试用期。")
                reason = checked_text(reason, "复核依据", 1200)
                values, label = {"state": "trusted"}, "试用复核通过"
            else:
                raise AccessError("当前身份或申请状态不能执行此操作。")
        if operation in ("reject", "revoke"):
            values["decision_notice"] = reason
        super(Membership, record).write(values)
        org._log(actor, label, record, reason)
        if values["state"] == "external":
            org._notify(org.owner_id, "WaveAcross 外部合作伙伴已签收项目范围及规则")

    def action_open_portal(self):
        return {"type": "ir.actions.act_url", "url": "/my/waveacross", "target": "self"}


class Audit(models.Model):
    _name = "waveacross.audit"
    _description = "WaveAcross 治理记录"
    _order = "id desc"

    name = fields.Char(required=True, readonly=True, string="动作")
    organization_id = fields.Many2one("waveacross.organization", required=True, readonly=True, ondelete="restrict", string="组织")
    membership_id = fields.Many2one("waveacross.membership", readonly=True, ondelete="restrict", string="申请")
    actor_id = fields.Many2one("res.users", required=True, readonly=True, ondelete="restrict", string="操作人")
    note = fields.Text(readonly=True, string="依据")

    @api.model
    def _append(self, vals):
        return super().create(vals)

    @api.model_create_multi
    def create(self, vals_list):
        raise AccessError("审核日志由流程生成。")

    def write(self, vals):
        raise AccessError("审核日志不可改写。")

    @api.ondelete(at_uninstall=False)
    def _unlink_except_module_removal(self):
        raise AccessError("审核日志不可删除。")
