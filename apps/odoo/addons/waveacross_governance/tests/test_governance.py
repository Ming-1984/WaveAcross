from datetime import timedelta
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch

from lxml import html

from odoo import Command, fields
from odoo.exceptions import AccessError, UserError
from odoo.tests import HttpCase, TransactionCase, tagged
from odoo.tests.common import new_test_user

from ..models.governance import POLICY_VERSION


class TestGovernance(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.owner = new_test_user(cls.env, login="wa-test-owner", groups="base.group_portal")
        cls.reviewer = new_test_user(cls.env, login="wa-test-reviewer", groups="waveacross_governance.group_platform_reviewer")
        cls.person = new_test_user(cls.env, login="wa-test-person", groups="base.group_portal")
        cls.other = new_test_user(cls.env, login="wa-test-other", groups="base.group_user")
        cls.outsider = new_test_user(cls.env, login="wa-test-external", groups="base.group_portal")
        cls.org_model = cls.env["waveacross.organization"]
        cls.member_model = cls.env["waveacross.membership"]

    def organization(self, name="Research"):
        org = self.org_model.with_user(self.owner).create({"name": name, "proof": "Public research project"})
        org.with_user(self.reviewer)._transition("approve", "Representative verified")
        return org

    def internal(self, org):
        member = self.member_model.with_user(self.owner)._nominate(org.id, self.person.login, "internal")
        member.with_user(self.person)._transition("claim")
        member.with_user(self.owner)._transition("business")
        member.with_user(self.reviewer)._transition("security")
        member.with_user(self.person)._transition("accept", policy=POLICY_VERSION)
        return member

    def mature(self, member):
        with patch.object(fields.Datetime, "now", return_value=member.review_after + timedelta(seconds=1)):
            member.with_user(self.reviewer)._transition("promote", reason="Trial reviewed")

    def test_independent_review_and_appeal(self):
        org = self.org_model.with_user(self.reviewer).create({"name": "A", "proof": "Proof"})
        with self.assertRaises(AccessError):
            org._transition("approve", "Own organization")
        other_reviewer = new_test_user(self.env, login="wa-test-r2", groups="waveacross_governance.group_platform_reviewer")
        org.with_user(other_reviewer)._transition("changes", "Need project website")
        org._transition("resubmit", "https://example.org/community")
        org.with_user(other_reviewer)._transition("reject", "Insufficient")
        org._transition("resubmit", "Verification completed by contact")
        org.with_user(other_reviewer)._transition("approve", "Representative confirmed")
        self.assertEqual(org.sudo().state, "approved")
        self.assertEqual(len(org.sudo().external_key), 36)

    def test_target_identity_portal_acl_and_transitions(self):
        org = self.organization()
        member = self.member_model.with_user(self.owner)._nominate(org.id, self.person.login, "internal")
        with self.assertRaises(UserError):
            self.member_model.with_user(self.owner)._nominate(org.id, self.person.login, "internal")
        with self.assertRaises(AccessError):
            member.with_user(self.other)._transition("claim")
        with self.assertRaises(AccessError):
            member.with_user(self.person).write({"state": "trusted"})
        with self.assertRaises(AccessError):
            self.member_model.with_user(self.other).create({"state": "trusted"})
        self.assertFalse(self.member_model.with_user(self.other).search([("id", "=", member.id)]))
        with self.assertRaises(AccessError):
            self.member_model.with_user(self.person).search_read([], ["state"])
        member.with_user(self.person)._transition("claim")
        with self.assertRaises(AccessError):
            member.with_user(self.person)._transition("claim")
        member.with_user(self.owner)._transition("business")
        with self.assertRaises(AccessError):
            member.with_user(self.owner)._transition("security")
        member.with_user(self.reviewer)._transition("security")
        with self.assertRaises(UserError):
            member.with_user(self.person)._transition("accept", policy="OUTDATED")
        member.with_user(self.person)._transition("accept", policy=POLICY_VERSION)
        self.assertFalse(self.member_model.with_user(self.person)._readable_organizations())
        with self.assertRaises(UserError):
            member.with_user(self.reviewer)._transition("promote", reason="Early")
        self.mature(member)
        self.assertEqual(self.member_model.with_user(self.person)._readable_organizations().ids, [org.id])
        self.assertGreaterEqual(self.env["waveacross.audit"].sudo().search_count([("membership_id", "=", member.id)]), 6)

    def test_direct_invitations_are_personal_and_prospective(self):
        org = self.organization()
        invite = self.member_model.with_user(self.owner)
        old = invite._nominate(org.id, self.other.login, "internal")
        with self.assertRaises(AccessError):
            org.with_user(self.person)._transition("community_on")
        org.with_user(self.owner)._transition("community_on")
        with self.assertRaises(AccessError):
            old.with_user(self.other)._transition("join", policy=POLICY_VERSION)
        member = invite._nominate(org.id, self.person.login, "internal")
        with self.assertRaises(UserError):
            member.with_user(self.person)._transition("join", policy="outdated")
        with self.assertRaises(AccessError):
            member.with_user(self.other)._transition("join", policy=POLICY_VERSION)
        with patch.object(fields.Datetime, "now", return_value=member.invitation_deadline):
            with self.assertRaises(UserError):
                member.with_user(self.person)._transition("join", policy=POLICY_VERSION)
        member.with_user(self.person)._transition("join", policy=POLICY_VERSION)
        self.assertEqual(self.member_model.with_user(self.person)._readable_organizations().ids, [org.id])
        nominated = self.member_model.with_user(self.person)._nominate(org.id, self.outsider.login, "internal")
        self.assertFalse(nominated._direct_invitation())
        nominated.with_user(self.person)._transition("revoke", reason="Replace invitation")
        replacement = invite._nominate(org.id, self.outsider.login, "internal")
        org.with_user(self.owner)._transition("community_off")
        org.with_user(self.owner)._transition("community_on")
        self.assertFalse(replacement._direct_invitation())
        replacement.with_user(self.outsider)._transition("claim")
        self.assertEqual(replacement.state, "business")
        member.with_user(self.owner)._transition("revoke", reason="Left community")
        self.assertFalse(self.member_model.with_user(self.person)._readable_organizations())

    def test_independent_memberships_suspend_and_leave(self):
        a, b = self.organization("A"), self.organization("B")
        member_a, member_b = self.internal(a), self.internal(b)
        self.mature(member_a)
        self.mature(member_b)
        my_orgs = self.member_model.with_user(self.person)._readable_organizations
        self.assertEqual(set(my_orgs().ids), {a.id, b.id})
        a.with_user(self.reviewer)._transition("suspend", "Verify organization")
        self.assertEqual(my_orgs().ids, [b.id])
        a.with_user(self.reviewer)._transition("resume", "Check passed")
        member_a.with_user(self.person)._transition("leave")
        self.assertEqual(my_orgs().ids, [b.id])
        self.assertEqual(member_b.state, "trusted")

    def test_owner_uses_separate_business_reviewer(self):
        org = self.org_model.with_user(self.owner).create({"name": "Founder lab", "proof": "Project"})
        org.with_user(self.reviewer)._transition("approve", "Two reviewers verified", self.other.login)
        self.assertFalse(self.member_model.with_user(self.owner)._readable_organizations())
        member = self.member_model.with_user(self.other)._nominate(org.id, self.owner.login, "internal")
        member.with_user(self.owner)._transition("claim")
        with self.assertRaises(AccessError):
            member.with_user(self.owner)._transition("business")
        member.with_user(self.other)._transition("business")
        member.with_user(self.reviewer)._transition("security")
        member.with_user(self.owner)._transition("accept", policy=POLICY_VERSION)
        self.mature(member)
        self.assertEqual(self.member_model.with_user(self.owner)._readable_organizations().ids, [org.id])

    def test_three_parties_external_scope_and_expiry(self):
        org = self.organization()
        expiry = fields.Date.today() + timedelta(days=10)
        with self.assertRaises(AccessError):
            self.member_model.with_user(self.owner)._nominate(org.id, self.outsider.login, "external", "Project A", expiry)
        self.mature(self.internal(org))
        ext = self.member_model.with_user(self.person)._nominate(org.id, self.outsider.login, "external", "Project A", expiry)
        ext.with_user(self.outsider)._transition("claim")
        ext.with_user(self.owner)._transition("business")
        ext.with_user(self.reviewer)._transition("security")
        ext.with_user(self.outsider)._transition("accept", policy=POLICY_VERSION)
        self.assertEqual(ext.state, "external")
        self.assertEqual(len({ext.sponsor_id.id, ext.business_by.id, ext.security_by.id}), 3)
        self.assertFalse(self.member_model.with_user(self.outsider)._readable_organizations())
        with patch.object(fields.Datetime, "now", return_value=fields.Datetime.now() + timedelta(days=11)):
            self.assertTrue(ext._is_expired(fields.Datetime.now()))
        with self.assertRaises(AccessError):
            ext.with_user(self.reviewer)._transition("promote", reason="Wrong scope")
        ext.with_user(self.reviewer)._transition("revoke", reason="End of engagement")
        self.assertEqual(ext.state, "revoked")

    def test_expired_invite_can_be_replaced(self):
        org = self.organization()
        member = self.member_model.with_user(self.owner)._nominate(org.id, self.person.login, "internal")
        with patch.object(fields.Datetime, "now", return_value=member.invitation_deadline + timedelta(seconds=1)):
            with self.assertRaises(UserError):
                member.with_user(self.person)._transition("claim")
            replacement = self.member_model.with_user(self.owner)._nominate(org.id, self.person.login, "internal")
        self.assertEqual(member.state, "expired")
        self.assertEqual(replacement.state, "invited")

    def test_context_defaults_do_not_grant_roles(self):
        model = self.org_model.with_user(self.person).with_context(default_state="approved", default_reviewer_id=self.person.id)
        org = model.create({"name": "Research", "proof": "Project"})
        self.assertEqual(org.sudo().state, "pending")
        self.assertFalse(org.sudo().reviewer_id)
        with self.assertRaises(AccessError):
            model.create({"name": "Research", "proof": "Project", "state": "approved"})
        with self.assertRaises(AccessError):
            org.with_user(self.person).write({"owner_id": self.reviewer.id})

    def test_adjusting_business_reviewer_keeps_external_parties_independent(self):
        org = self.organization()
        self.mature(self.internal(org))
        ext = self.member_model.with_user(self.person)._nominate(
            org.id, self.outsider.login, "external", "Project", fields.Date.today() + timedelta(days=5),
        )
        ext.with_user(self.outsider)._transition("claim")
        org.with_user(self.reviewer)._transition("delegate", "Responsibility transferred", self.person.login)
        with self.assertRaises(AccessError):
            ext.with_user(self.person)._transition("business")
        org.with_user(self.reviewer)._transition("delegate", "Independent business reviewer", self.other.login)
        ext.with_user(self.other)._transition("business")
        self.assertEqual(ext.state, "security")

    def test_handover_removes_previous_owner_and_sponsor_visibility(self):
        org = self.organization()
        self.mature(self.internal(org))
        invite = self.member_model.with_user(self.owner)._nominate(org.id, self.other.login, "internal")
        org.with_user(self.reviewer)._transition("handover", "Verified succession", owner_login=self.person.login)
        self.assertEqual(org.sudo().owner_id, self.person)
        self.assertEqual(org.sudo().business_reviewer_id, self.person)
        with self.assertRaises(AccessError):
            invite.with_user(self.owner)._transition("revoke", reason="No longer manager")
        self.assertFalse(org.sudo()._can_nominate(self.owner))

    def test_platform_role_removal_ends_assigned_review_authority(self):
        org = self.organization()
        member = self.member_model.with_user(self.owner)._nominate(org.id, self.person.login, "internal")
        member.with_user(self.person)._transition("claim")
        member.with_user(self.owner)._transition("business")
        self.reviewer.sudo().write({"group_ids": [Command.set([self.env.ref("base.group_user").id])]})
        self.assertFalse(self.member_model.with_user(self.reviewer).search([("id", "=", member.id)]))
        with self.assertRaises(AccessError):
            member.with_user(self.reviewer)._transition("security")


@tagged("post_install", "-at_install")
class TestGovernancePortal(HttpCase):
    def test_owner_invites_member_into_community_from_portal(self):
        def user(name, groups="base.group_portal"):
            return new_test_user(self.env, login="wa-community-" + name, password="qa-community", groups=groups)
        owner, guest = user("owner"), user("guest")
        reviewer = user("review", "waveacross_governance.group_platform_reviewer")
        org = self.env["waveacross.organization"].with_user(owner).create({"name": "Open Lab", "proof": "QA"})
        org.with_user(reviewer)._transition("approve", "QA")
        self.authenticate(owner.login, "qa-community")
        base = "/my/waveacross"
        def submit(form, **extra):
            data = {i.get("name"): i.get("value") for i in form.xpath(".//input[@name]")}
            return self.url_open(base + "/action", data={**data, **extra})
        doc = html.fromstring(self.url_open(base).content)
        enable = doc.xpath('//form[input[@value="community_on"]]')[0]
        page = submit(enable)
        nominate = html.fromstring(page.content).xpath('//form[input[@value="internal"]]')[0]
        submit(nominate, record_id=org.id, login=guest.login)
        invite = self.env["waveacross.membership"].sudo().search([("organization_id", "=", org.id)]).ensure_one()
        self.authenticate(guest.login, "qa-community")
        landing = self.url_open(base + "?invitation=" + str(invite.id))
        join = html.fromstring(landing.content).xpath('//form[input[@value="join"]]')[0]
        self.assertTrue(join.xpath('.//input[@type="checkbox" and @name="policy" and @required]'))
        accepted = submit(join)
        self.assertIn("已加入组织", accepted.text)
        self.assertEqual(self.env["waveacross.membership"].with_user(guest)._readable_organizations().ids, [org.id])
        if self.env.registry.get("waveacross.source") is not None:
            key = org.sudo().external_key
            self.assertTrue(accepted.url.endswith("/my/waveacross/workspace?org=" + key))
            shortcut = '//div[contains(@class, "wa-desk")]//a[normalize-space()="连接会议与群聊"]/@href'
            expected = "/my/waveacross/sources?org=" + key
            self.assertEqual(html.fromstring(accepted.content).xpath(shortcut), [expected])
            returning = self.url_open("/my/waveacross/workspace?org=" + key)
            self.assertEqual(html.fromstring(returning.content).xpath(shortcut), [expected])
            self.assertEqual(self.url_open(expected).status_code, 200)

    def test_authenticated_application_and_reviewer(self):
        owner = new_test_user(self.env, login="wa-portal-owner", password="wa-owner-test-only", groups="base.group_portal")
        reviewer = new_test_user(self.env, login="wa-portal-reviewer", password="wa-reviewer-test-only", groups="waveacross_governance.group_platform_reviewer")
        self.authenticate(owner.login, "wa-owner-test-only")
        page = self.url_open("/my/waveacross")
        self.assertEqual(page.status_code, 200)
        root = html.fromstring(page.content)
        self.assertTrue(root.xpath('//*[@id="wa_governance"]'))
        token = root.xpath('//input[@name="csrf_token"]/@value')[0]
        page = self.url_open("/my/waveacross/action", data={"csrf_token": token, "form": "apply", "name": "HTTP Research Lab", "proof": "Public page", "mpage": "3", "opage": "7"})
        self.assertIn("HTTP Research Lab", page.text)
        self.assertEqual(parse_qs(urlsplit(page.url).query), {"mpage": ["3"], "opage": ["1"]})
        self.assertEqual(html.fromstring(page.content.decode()).xpath('//article/*[@id="wa-action-result"]/text()'),
                         ["组织申请已提交，等待平台审核。"])
        org = self.env["waveacross.organization"].sudo().search([("owner_id", "=", owner.id)])
        self.assertEqual(org.state, "pending")
        self.authenticate(reviewer.login, "wa-reviewer-test-only")
        page = self.url_open("/my/waveacross")
        token = html.fromstring(page.content).xpath('//input[@name="csrf_token"]/@value')[0]
        page = self.url_open("/my/waveacross/action", data={"csrf_token": token, "form": "organization", "action": "approve", "record_id": org.id, "reason": "Representative verified"})
        self.assertEqual(page.status_code, 200)
        self.assertIn("组织已获批准，可以邀请成员。", page.text)
        org.invalidate_recordset()
        self.assertEqual(org.state, "approved")

    def test_logged_in_invitee_only_sees_own_invitation(self):
        owner = new_test_user(self.env, login="wa-isolation-owner", groups="base.group_portal")
        reviewer = new_test_user(self.env, login="wa-isolation-review", groups="waveacross_governance.group_platform_reviewer")
        person = new_test_user(self.env, login="wa-isolation-target", password="wa-target-test-only", groups="base.group_portal")
        other = new_test_user(self.env, login="wa-isolation-other", groups="base.group_portal")
        org = self.env["waveacross.organization"].with_user(owner).create({"name": "Portal Isolation Lab", "proof": "Private evidence of representation"})
        org.with_user(reviewer)._transition("approve", "Independent review")
        members = self.env["waveacross.membership"].with_user(owner)
        target = members._nominate(org.id, person.login, "internal")
        members._nominate(org.id, other.login, "internal")
        self.authenticate(person.login, "wa-target-test-only")
        page = self.url_open("/my/waveacross")
        self.assertEqual(page.status_code, 200)
        self.assertIn("Portal Isolation Lab", page.text)
        self.assertNotIn(other.display_name, page.text)
        self.assertNotIn("Private evidence of representation", page.text)
        root = html.fromstring(page.content)
        token = root.xpath('//input[@name="csrf_token"]/@value')[0]
        form = root.xpath('//form[input[@name="action" and @value="claim"]]')[0]
        for key in ("opage", "mpage"):
            self.assertEqual(form.xpath(f'input[@name="{key}"]/@value'), ["1"])
        payload = {"csrf_token": token, "form": "membership", "record_id": target.id,
                   "action": "claim", "mpage": "1", "opage": "4"}
        response = self.url_open("/my/waveacross/action", data=payload)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(parse_qs(urlsplit(response.url).query), {"mpage": ["1"], "opage": ["4"]})
        doc = html.fromstring(response.content.decode())
        self.assertEqual(doc.xpath('//article/*[@id="wa-action-result"]/text()'), ["邀请已认领，等待业务审核。"])
        response = self.url_open("/my/waveacross/action", data=payload)
        self.assertTrue(html.fromstring(response.content).xpath('//article/*[@id="wa-action-result" and contains(@class,"alert-danger")]'))
        target.invalidate_recordset()
        self.assertEqual(target.state, "business")
