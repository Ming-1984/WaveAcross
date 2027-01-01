from urllib.parse import urlencode

from odoo import fields, http
from odoo.exceptions import AccessError, UserError
from odoo.http import request

from ..models.governance import CLOSED, MEMBER_STATES, ORG_STATES, POLICY_TEXT, POLICY_VERSION


PAGE_SIZE = 20

ORG_RECEIPTS = {
    "community_on": "负责人新发出的内部邀请可由本人签收后直接加入。",
    "community_off": "待处理和新发出的邀请均须逐级审核。",
    "approve": "组织已获批准，可以邀请成员。",
    "changes": "申请已退回，等待负责人补充材料。",
    "reject": "组织申请已拒绝，负责人可查看审核说明。",
    "suspend": "组织访问已暂停。",
    "resume": "组织访问已恢复。",
    "resubmit": "补充材料已提交，等待平台审核。",
    "delegate": "业务审核人已更新。",
    "handover": "组织负责人已移交。",
    "replace_security": "安全审核人已更新。",
}
MEMBER_RECEIPTS = {
    "join": "已加入组织，可以查看共享资料。",
    "claim": "邀请已认领，等待业务审核。",
    "business": "业务审核已通过，等待权限审核。",
    "security": "权限审核已通过，等待受邀者签收规则。",
    "accept": "规则已签收，成员状态已更新。",
    "promote": "试用复核已通过，已成为正式成员。",
    "revoke": "邀请或成员权限已撤销。",
    "reject": "入组申请已拒绝，受邀者可查看处理说明。",
    "leave": "已结束你在此组织的成员关系或入组申请。",
}



def page_number(raw):
    try:
        return max(1, min(int(raw), 100000))
    except (TypeError, ValueError):
        return 1


class WaveAcrossPortal(http.Controller):
    @http.route("/my/waveacross", type="http", auth="user", methods=["GET"], website=True)
    def dashboard(self, opage=1, mpage=1, invitation=None, **kw):
        actor = request.env.user
        orgs = request.env["waveacross.organization"].sudo()
        members = request.env["waveacross.membership"].sudo()
        platform = actor.has_group("waveacross_governance.group_platform_reviewer")
        readable = request.env["waveacross.membership"]._readable_organizations()
        org_key = kw.get("org") if kw.get("org") in readable.mapped("external_key") else ""
        nominate_orgs = orgs.search([("state", "=", "approved"), "|", ("owner_id", "=", actor.id),
                                     ("business_reviewer_id", "=", actor.id)]) | readable
        external_orgs = readable.filtered(lambda org: actor not in (org.business_reviewer_id, org.reviewer_id))
        org_domain = [] if platform else ["|", ("owner_id", "=", actor.id), ("business_reviewer_id", "=", actor.id)]
        member_domain = ["|", "|", "|", "|", ("user_id", "=", actor.id),
                         "&", ("sponsor_id", "=", actor.id), ("organization_id", "in", nominate_orgs.ids),
                         ("organization_id.business_reviewer_id", "=", actor.id),
                         ("organization_id.owner_id", "=", actor.id), ("organization_id.reviewer_id", "=", actor.id) if platform else ("id", "=", 0)]
        opage, mpage = page_number(opage), page_number(mpage)
        if invitation is not None:
            try:
                invitation_id = int(invitation)
            except (ValueError, TypeError):
                return request.not_found()
            if not members.search_count([("id", "=", invitation_id), ("user_id", "=", actor.id)]):
                return request.not_found()
            newer = members.search_count([("id", ">", invitation_id)] + member_domain)
            params = {"mpage": 1 + newer // PAGE_SIZE}
            if org_key:
                params["org"] = org_key
            return request.redirect(f"/my/waveacross?{urlencode(params)}#membership-{invitation_id}")
        org_rows = orgs.search(org_domain, offset=(opage - 1) * PAGE_SIZE, limit=PAGE_SIZE + 1)
        member_rows = members.search(member_domain, offset=(mpage - 1) * PAGE_SIZE, limit=PAGE_SIZE + 1)
        now = fields.Datetime.now()
        org_info = []
        for org in org_rows[:PAGE_SIZE]:
            actions = []
            if platform and actor != org.owner_id:
                if org.state == "pending":
                    actions = [("approve", "批准组织"), ("changes", "退回补件"), ("reject", "拒绝申请")]
                elif org.state == "approved":
                    actions = [("suspend", "暂停组织"), ("handover", "移交负责人"), ("replace_security", "移交安全审核")]
                    if actor == org.reviewer_id:
                        actions.append(("delegate", "调整业务审核人"))
                elif org.state == "suspended":
                    actions = [("resume", "恢复组织")]
            if actor == org.owner_id and org.state in ("changes", "rejected"):
                actions = [("resubmit", "补件并重新提交")]
            if actor == org.owner_id and org.state == "approved":
                actions.append(("community_off", "恢复逐级审核") if org.community_policy else
                               ("community_on", "启用负责人直接邀请"))
            org_info.append({"id": org.id, "name": org.name, "proof": org.proof, "note": org.review_note,
                             "state": dict(ORG_STATES)[org.state], "actions": actions,
                             "business": org.business_reviewer_id.display_name})
        member_info = []
        for member in member_rows[:PAGE_SIZE]:
            org = member.organization_id
            actions = []
            expired = member._is_expired(now)
            own = actor == member.user_id
            security = platform and actor == org.reviewer_id
            if org.state == "approved" and not expired:
                if member.state == "invited" and own:
                    actions.append(("join", "接受邀请并加入") if member._direct_invitation() else ("claim", "认领邀请"))
                if (member.state == "business" and actor == org.business_reviewer_id and actor != member.user_id
                        and (member.kind == "internal" or actor != member.sponsor_id)):
                    actions.extend([("business", "业务审核通过"), ("reject", "拒绝申请")])
                if member.state == "security" and security:
                    actions.extend([("security", "权限审核通过"), ("reject", "拒绝申请")])
                if member.state == "rules" and own:
                    actions.append(("accept", "同意并签收"))
                if member.state == "trial" and security and member.review_after <= now:
                    actions.append(("promote", "批准转为正式成员"))
            handover = own and member._requires_handover_to_leave()
            if member.state not in CLOSED:
                if own and not handover:
                    actions.append(("leave", "退出或放弃申请"))
                elif not own and (actor == org.owner_id or security or (actor == member.sponsor_id and member.state == "invited")):
                    actions.append(("revoke", "撤销"))
            member_info.append({
                "id": member.id, "organization": org.name, "who": member.user_id.display_name,
                "map_org": org.external_key if own and org in readable and member.state == "trusted" else False,
                "state": "已到期" if expired else dict(MEMBER_STATES)[member.state],
                "handover": handover, "paused": org.state != "approved", "scope": member.scope, "until": member.external_until,
                "review_after": member.review_after if member.state == "trial" else False,
                "deadline": member.invitation_deadline if member.state == "invited" else False,
                "signed": member.policy_version, "notice": member.decision_notice, "actions": actions,
            })
        flash = request.session.pop("waveacross_governance_flash", None)
        located = False
        if flash and len(flash) == 4:
            rows = org_info if flash[2] == "organization" else member_info
            located = any(row["id"] == flash[3] for row in rows)
        return request.render("waveacross_governance.portal_governance", {
            "organizations": org_info, "memberships": member_info, "internal": actor._is_internal(),
            "org_key": org_key,
            "backend_url": "/odoo/action-%d" % request.env.ref("waveacross_governance.org_action").id,
            "has_workspace": bool(readable),
            "invitation_forms": [(kind, org_list.sorted("name")) for kind, org_list in
                                 (("internal", nominate_orgs), ("external", external_orgs)) if org_list],
            "opage": opage, "mpage": mpage, "more_orgs": len(org_rows) > PAGE_SIZE,
            "more_members": len(member_rows) > PAGE_SIZE, "policy": POLICY_VERSION, "policy_text": POLICY_TEXT,
            "flash": flash, "receipt_located": located,
        }, headers=[("Cache-Control", "private, no-store")])

    @http.route("/my/waveacross/action", type="http", auth="user", methods=["POST"], csrf=True, website=True)
    def action(self, form="", action="", record_id="", mpage=1, opage=1, org="", **post):
        mpage, opage = page_number(mpage), page_number(opage)
        kind = "organization" if form in ("apply", "organization") else "membership"
        target = None
        try:
            with request.env.cr.savepoint():
                if form == "apply":
                    record = request.env["waveacross.organization"].create({"name": post.get("name"), "proof": post.get("proof")})
                    target = record.id
                    opage = 1
                    message = "组织申请已提交，等待平台审核。"
                elif form == "nominate":
                    record = request.env["waveacross.membership"]._nominate(
                        int(record_id), post.get("login", ""), post.get("kind"), post.get("scope", ""), post.get("until"),
                    )
                    target = record.id
                    mpage = 1
                    message = "邀请已发出，等待对方认领。"
                elif form == "organization":
                    target = int(record_id)
                    request.env["waveacross.organization"].browse(target)._transition(
                        action, post.get("reason", ""), post.get("business_login", ""), post.get("owner_login", ""),
                        post.get("security_login", ""),
                    )
                    message = ORG_RECEIPTS[action]
                elif form == "membership":
                    target = int(record_id)
                    member = request.env["waveacross.membership"].browse(target)
                    member._transition(
                        action, reason=post.get("reason", ""), policy=post.get("policy", ""),
                    )
                    message = MEMBER_RECEIPTS[action]
                else:
                    raise UserError("表单无效，请重新操作。")
            if form == "membership" and action == "join" and "waveacross.verification" in request.env:
                key = member.sudo().organization_id.external_key
                request.session["wa_joined_org"] = key
                return request.redirect("/my/waveacross/workspace?" + urlencode({"org": key}), code=303)
            flash = ("success", message)
        except (UserError, AccessError) as exc:
            flash = ("danger", str(exc))
        except (TypeError, ValueError):
            flash = ("danger", "提交内容无效，请刷新后重试。")
        request.session["waveacross_governance_flash"] = (*flash, kind, target)
        params = {"mpage": mpage, "opage": opage}
        if org and org in request.env["waveacross.membership"]._readable_organizations().mapped("external_key"):
            params["org"] = org
        return request.redirect(f"/my/waveacross?{urlencode(params)}#wa-action-result", code=303)
