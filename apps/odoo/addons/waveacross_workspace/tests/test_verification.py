from datetime import timedelta
from unittest.mock import patch

from odoo import fields
from odoo.exceptions import AccessError, UserError
from odoo.tests import TransactionCase
from odoo.tests.common import new_test_user

from odoo.addons.waveacross_governance.models.governance import POLICY_VERSION


class TrustedMembers(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        def account(login, groups="base.group_portal"):
            return new_test_user(cls.env, login="wa-verify-" + login, groups=groups,
                                 context={"no_reset_password": True})
        cls.owner, cls.reviewer = account("owner"), account("review", "waveacross_governance.group_platform_reviewer")
        cls.first, cls.second = account("first"), account("second")
        cls.org = cls.env["waveacross.organization"].with_user(cls.owner).create({"name":"Lab","proof":"QA"})
        cls.org.with_user(cls.reviewer)._transition("approve", "QA review")
        cls.members = {actor.id: cls.trust(actor) for actor in (cls.first, cls.second)}
        cls.org.with_user(cls.reviewer)._transition("delegate", "Peer review", cls.second.login)

    @classmethod
    def trust(cls, actor, org=None):
        org = org or cls.org
        m = cls.env["waveacross.membership"].with_user(cls.owner)._nominate(org.id, actor.login, "internal")
        m.with_user(actor)._transition("claim")
        m.with_user(org.sudo().business_reviewer_id)._transition("business")
        m.with_user(cls.reviewer)._transition("security")
        m.with_user(actor)._transition("accept", policy=POLICY_VERSION)
        with patch.object(fields.Datetime, "now", return_value=m.review_after + timedelta(seconds=1)):
            m.with_user(cls.reviewer)._transition("promote", reason="QA time")
        return m



class TestMemberVerification(TrustedMembers):
    def decide(self, actor, action, **data):
        self.env["waveacross.verification"].with_user(actor)._decide(self.members[actor.id], "trial", 2, action, data)

    def test_transfer_requires_current_authority_and_keeps_existing_reminder(self):
        model = self.env["waveacross.verification"]
        actor = model.with_user(self.first)
        member = self.members[self.first.id]
        self.decide(self.first, "claim")
        prior = actor._prior_claim(member, "trial", 3)
        reminders = self.env["waveacross.followup"].with_user(self.first)
        reminders._set(member, "trial", "week")
        due = reminders._mine(member, ["trial"]).due
        data = dict(topic="trial", at="2026-12-27", version=3, current_version=3, evidence=[])
        values = dict(previous=str(prior.id), expected=self.env["waveacross.publication"]._stamp(data), remind="day")
        with self.assertRaises(AccessError):
            actor._continue_claim(self.members[self.second.id], data, values)
        for changed in [dict(current_version=4), dict(evidence=[{"source_status": "unknown"}]), dict(topic="other")]:
            with self.assertRaises(UserError):
                actor._continue_claim(member, dict(data, **changed), values)
        model.with_user(self.second)._decide(self.members[self.second.id], "trial", 3, "claim", {})
        with self.assertRaisesRegex(UserError, "独立复测"):
            actor._continue_claim(member, data, values)
        self.assertEqual(prior.state, "claimed")
        actor._continue_claim(member, data, dict(values, independent="yes"))
        self.assertEqual(prior.state, "released")
        self.assertFalse(actor._prior_claim(member, "trial", 4).lead)
        self.assertEqual(reminders._mine(member, ["trial"]).due, due)
        with self.assertRaises(UserError):
            actor._continue_claim(member, data, values)

    def test_transfer_rolls_back_when_reminder_fails(self):
        actor = self.env["waveacross.verification"].with_user(self.first)
        member = self.members[self.first.id]
        self.decide(self.first, "claim")
        prior = actor._prior_claim(member, "trial", 4)
        data = dict(topic="trial", at="2026-12-27", version=4, current_version=4, evidence=[])
        values = dict(previous=str(prior.id), expected=self.env["waveacross.publication"]._stamp(data), remind="day")
        with patch.object(type(self.env["waveacross.followup"]), "_set", side_effect=UserError("Reminder unavailable")):
            with self.assertRaisesRegex(UserError, "Reminder unavailable"):
                actor._continue_claim(member, data, values)
        self.assertEqual(prior.state, "claimed")
        self.assertEqual(actor._prior_claim(member, "trial", 5), prior)
        self.decide(self.first, "submit", report="old result", locator="old source")
        self.assertFalse(actor._prior_claim(member, "trial", 4))
        with self.assertRaises(UserError):
            actor._continue_claim(member, data, values)

    def test_reminder_duration_across_dst_and_profile_change(self):
        reminders = self.env["waveacross.followup"].with_user(self.first)
        member = self.members[self.first.id]
        self.first.tz = "America/New_York"
        for start, expected in [
            ("2026-03-07 14:00:00", "2026-03-08 10:00-04:00"),
            ("2026-10-31 13:00:00", "2026-11-01 08:00-05:00"),
        ]:
            stamp = fields.Datetime.to_datetime(start)
            with patch.object(fields.Datetime, "now", return_value=stamp):
                reminders._set(member, "trial", "day")
                row = reminders._mine(member).ensure_one()
                self.assertEqual(row.due, stamp + timedelta(hours=24))
                self.assertEqual(row.with_context(tz="Asia/Shanghai")._display()["when"], expected)
        self.first.tz = "Asia/Shanghai"
        self.assertEqual(row._display()["when"], "2026-11-01 21:00+08:00")
        self.assertEqual(row._display()["at"], "2026-11-01T13:00:00Z")

    def test_private_reminder_deadline_scope_and_revocation(self):
        reminders = self.env["waveacross.followup"].with_user(self.first)
        member, other = self.members[self.first.id], self.members[self.second.id]
        reminders._set(member, "trial", "hour")
        reminders._set(member, "trial", "day")
        row = reminders._mine(member).ensure_one()
        self.assertFalse(row._display()["ready"])
        with patch.object(fields.Datetime, "now", return_value=row.due + timedelta(seconds=1)):
            self.assertTrue(row._display()["ready"])
        self.assertFalse(reminders.with_user(self.second)._mine(other))
        with self.assertRaises(AccessError):
            reminders._set(other, "trial", "week")
        with self.assertRaises(AccessError):
            reminders.search_read([], ["topic"])
        reminders._set(member, "trial", "clear")
        self.assertFalse(reminders._mine(member))
        reminders._set(member, "trial", "week")
        member.with_user(self.first)._transition("leave")
        with self.assertRaises(AccessError):
            reminders._mine(member)

    def assert_only_claimant(self, actor):
        claimed = self.env["waveacross.verification"].sudo().search([
            ("organization_id", "=", self.org.id), ("state", "=", "claimed"),
        ])
        self.assertEqual(len(claimed), 1)
        self.assertEqual(claimed.membership_id.user_id, actor)

    def test_claim_release_and_independent_repetition(self):
        self.decide(self.first, "claim")
        self.decide(self.first, "claim")
        with self.assertRaises(UserError):
            self.decide(self.second, "claim")
        self.decide(self.second, "claim", independent="yes")
        self.decide(self.second, "release")
        self.decide(self.first, "release")
        self.decide(self.first, "release")
        self.decide(self.second, "claim")
        self.assert_only_claimant(self.second)

    def test_private_report_then_review(self):
        self.decide(self.first, "claim")
        self.decide(self.first, "submit", report="Lab observation", locator="Notebook §4")
        all_reports = self.env["waveacross.verification"]
        record = all_reports.with_user(self.second)._for_version(self.members[self.second.id], "trial", 2)[0]
        self.assertTrue(record["reviewable"])
        with self.assertRaises(AccessError):
            self.decide(self.first, "accept", record_id=record["id"], note="Own report")
        self.decide(self.second, "return", record_id=record["id"], note="Add original position")
        self.decide(self.first, "submit", report="Repeated measurement", locator="Notebook §8")
        self.decide(self.second, "accept", record_id=record["id"], note="Measurements checked")
        view = all_reports.with_user(self.first)._for_version(self.members[self.first.id], "trial", 2)[0]
        self.assertEqual((view["state"],view["note"]), ("accepted","Measurements checked"))
        with self.assertRaises(AccessError):
            all_reports.with_user(self.first).search_read([], ["report"])

    def test_exit_releases_claim(self):
        self.decide(self.first, "claim")
        self.members[self.first.id].with_user(self.first)._transition("leave")
        with self.assertRaises(AccessError):
            self.decide(self.first, "claim")
        self.decide(self.second, "claim")
        self.assert_only_claimant(self.second)
