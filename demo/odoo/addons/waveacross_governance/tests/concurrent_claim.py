"""Run via Odoo shell on a disposable wa_addon_qa* database with the addon installed."""
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

from odoo import api
from odoo.exceptions import AccessError, UserError
from odoo.service.model import retrying
from odoo.tests.common import new_test_user


def check_concurrent_claim(env):
    if not env.cr.dbname.startswith("wa_addon_qa"):
        raise RuntimeError("Use a disposable wa_addon_qa* database for this test.")
    prefix = "wa-race-" + uuid4().hex[:12]

    def account(suffix, groups):
        return new_test_user(env, login=prefix + suffix, groups=groups, email=False,
                             context={"no_reset_password": True})

    owner = account("-owner", "base.group_portal")
    reviewer = account("-reviewer", "waveacross_governance.group_platform_reviewer")
    member = account("-person", "base.group_portal")
    org = env["waveacross.organization"].with_user(owner).create({"name": prefix, "proof": "Isolated regression"})
    org.with_user(reviewer)._transition("approve", "Independent reviewer")
    invited = env["waveacross.membership"].with_user(owner)._nominate(org.id, member.login, "internal")
    env.cr.commit()

    registry, uid, invitation_id = env.registry, member.id, invited.id
    barrier = Barrier(2, timeout=15)

    def claim(_):
        with registry.cursor() as cr:
            actor_env = api.Environment(cr, uid, {})
            invitation = actor_env["waveacross.membership"].browse(invitation_id)
            barrier.wait()
            try:
                retrying(lambda: invitation._transition("claim"), actor_env)
                return "claimed"
            except (AccessError, UserError):
                return "already_processed"

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = sorted(pool.map(claim, range(2)))
    env.invalidate_all()
    logged = env["waveacross.audit"].sudo().search_count([
        ("membership_id", "=", invited.id), ("name", "=", "受邀账号认领"),
    ])
    assert outcomes == ["already_processed", "claimed"], outcomes
    assert invited.state == "business" and logged == 1, (invited.state, logged)
    return {"concurrent_requests": 2, "outcomes": outcomes, "claim_audit_rows": logged}
