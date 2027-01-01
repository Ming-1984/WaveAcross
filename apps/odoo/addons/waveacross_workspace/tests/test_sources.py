"""Run the real ORM, access rules and poller with local Bot API responses."""
from datetime import timedelta, timezone
import json
from unittest.mock import patch

from lxml import html

from odoo import fields
from odoo.exceptions import AccessError, UserError
from odoo.tests import HttpCase, TransactionCase, tagged
from odoo.tests.common import new_test_user

from odoo.addons.waveacross_governance.models.governance import POLICY_VERSION

from .. import map_agent, portal, source_portal, sources, telegram
from .test_verification import TrustedMembers


class IsolatedMatchQueue:
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # The cron takes the oldest receipt across all organizations. Hide
        # pre-existing jobs inside the test transaction, rolled back by Odoo.
        jobs = cls.env["waveacross.source.message"].search([("match_due", "!=", False)])
        jobs.write({"match_due": False})


class TelegramFixture:
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.owner = new_test_user(cls.env, login="wa-channel", password="qa-source-only", groups="base.group_portal")
        cls.reviewer = new_test_user(cls.env, login="wa-channel-review",
                                     groups="waveacross_governance.group_platform_reviewer")
        cls.org = cls.env["waveacross.organization"].with_user(cls.owner).create({"name": "Lab", "proof": "QA"})
        cls.org.with_user(cls.reviewer)._transition("approve", "QA")
        cls.org = cls.org.sudo()
        cls.model = cls.env["waveacross.source"].with_user(cls.owner)
        cls.messages = cls.env["waveacross.source.message"]
        cls.message_domain = [("source_id.organization_id", "=", cls.org.id)]

    def setUp(self):
        super().setUp()
        for module in (source_portal, sources, telegram):
            self.patch(module, "configured_token", lambda: "81001:" + "x" * 28)
        self.patch(telegram.Telegram, "call", lambda client, method, **kw: self.api(method, **kw))
        self.admin = 7
        self.updates = []
        self.webhook = ""
        self.failure = {}
        self.sent = int(fields.Datetime.now().replace(tzinfo=timezone.utc).timestamp()) + 5

    def api(self, method, **kw):
        if method == "getMe":
            return {"id": 81001, "username": "qa_bot", "is_bot": True, "can_join_groups": True}
        if method == "getWebhookInfo":
            return {"url": self.webhook}
        if method == "getChatAdministrators":
            if kw["chat_id"] in self.failure:
                raise self.failure[kw["chat_id"]]
            return [{"status": "administrator", "user": {"id": self.admin}}]
        if method == "getChatMember":
            return {"status": "member"}
        if method == "getUpdates":
            return [event for event in self.updates if event["update_id"] >= kw["offset"]][:kw["limit"]]
        self.fail(method)

    def push(self, text, group=-2, edited=False, **fields):
        message = {"text": text, "date": self.sent, "message_id": len(self.updates) + 1,
                   "chat": {"id": group, "type": "supergroup", "title": "Lab"}, "from": {"id": 7}, **fields}
        self.updates.append({"update_id": len(self.updates) + 1, "edited_message" if edited else "message": message})
        return message["message_id"]

    def pair(self, group=-2):
        self.model._begin(self.org)
        row = self.model._current(self.org)[0]
        self.push("/start@qa_bot " + row.nonce, group)
        self.model._poll_telegram()
        self.assertEqual(row.state, "ready")
        self.assertTrue(row.partial)
        self.assertFalse(row.nonce)
        return row



class TestTelegram(TelegramFixture, TransactionCase):
    def test_batch_cursor(self):
        row = self.pair()
        row._approve()
        for i in range(51):
            self.push(str(i))
        self.model._poll_telegram()
        self.assertEqual(self.messages.search_count(self.message_domain), 50)
        revision = row._map_revision()
        self.model._poll_telegram()
        self.assertEqual(self.messages.search_count(self.message_domain), 51)
        self.assertEqual(revision.split(":")[0], row._map_revision().split(":")[0])
        self.assertNotEqual(revision, row._map_revision())

    def test_consent_edits_and_withdrawal(self):
        row = self.pair()
        self.push("before consent")
        self.model._poll_telegram()
        self.assertFalse(self.messages.search(self.message_domain))
        self.admin = 42
        with self.assertRaises(UserError):
            row._approve()
        self.admin = 7
        row._approve()
        self.assertEqual(self.model._visible(self.org), row)
        self.push("old", date=self.sent - 30)
        self.push("/command")
        self.push("other group", -4)
        self.push("private", chat={"type": "private", "id": 7})
        self.push("bot", **{"from": {"is_bot": True}})
        self.push("protected", has_protected_content=True)
        mid = self.push("one")
        self.push("duplicate", message_id=mid)
        self.push("edit", edited=True, message_id=mid, edit_date=self.sent + 5)
        self.push("older", edited=True, message_id=mid, edit_date=self.sent + 4)
        self.model._poll_telegram()
        item = self.messages.search(self.message_domain).ensure_one()
        self.assertEqual(item.body, "edit")
        revision = row._map_revision()
        self.push("protected", edited=True, message_id=mid, has_protected_content=True, edit_date=self.sent + 6)
        self.push("later", edited=True, message_id=mid, edit_date=self.sent + 7)
        self.model._poll_telegram()
        self.assertTrue(item.withdrawn)
        self.assertFalse(item.body)
        self.assertNotEqual(revision, row._map_revision())
        self.assertFalse(self.api("getUpdates", offset=self.env["ir.config_parameter"].get_int(
            "waveacross.telegram.offset.81001"), limit=50))

    def test_quiet_group_rechecks_admin_without_more_messages(self):
        row = self.pair()
        row._approve()
        self.push("still shared")
        self.model._poll_telegram()
        item = self.messages.search([("source_id", "=", row.id)])
        self.assertTrue(row._citation(item.id))
        self.admin = 42
        with patch.object(fields.Datetime, "now", return_value=row.checked_at + timedelta(minutes=6)):
            self.model._poll_telegram()
        self.assertEqual(row.state, "stopped")
        self.assertFalse(row._citation(item.id))

    def test_ownership_and_webhook(self):
        with self.assertRaises(AccessError):
            self.model.with_user(self.reviewer)._begin(self.org)
        self.webhook = "https://example.invalid"
        with self.assertRaises(telegram.Unavailable):
            self.model._begin(self.org)
        self.webhook = ""
        row = self.pair()
        with self.assertRaises(AccessError):
            row.with_user(self.reviewer).sudo()._approve()
        row._approve()
        self.org.with_user(self.reviewer)._transition("suspend", "hold")
        self.org.with_user(self.reviewer)._transition("resume", "resume")
        self.assertEqual(row.state, "stopped")
        self.assertFalse(self.model._visible(self.org))
        with self.assertRaises(AccessError):
            self.messages.with_user(self.owner).search([])

    def test_retry_and_independent_channels(self):
        a = self.pair()
        a._approve()
        b = self.pair(-3)
        b._approve()
        self.failure["-2"] = telegram.Unavailable("busy")
        self.push("second", -3)
        self.push("first")
        self.model._poll_telegram()
        self.assertFalse(self.messages.search(self.message_domain))
        self.failure["-2"] = telegram.ChannelLost("lost")
        self.model._poll_telegram()
        self.assertEqual(a.state, "stopped")
        self.assertEqual(self.messages.search(self.message_domain).ensure_one().body, "second")
        self.assertEqual(self.model._visible(self.org), b)
        self.updates.append({"update_id": 5, "my_chat_member": {
            "chat": {"id": -3, "type": "group"}, "new_chat_member": {"status": "left"}}})
        self.model._poll_telegram()
        self.assertFalse(self.model._visible(self.org))


class SourceEvidenceFixture(TrustedMembers):
    def setUp(self):
        super().setUp()
        self.patch(sources, "configured_token", lambda: "81001:" + "x" * 28)
        self.row = self.env["waveacross.source"].create({
            "organization_id": self.org.id, "operator_id": self.owner.id, "account": "81001",
            "username": "qa_bot", "state": "active", "channel": "-201", "name": "Field group",
        })
        now = fields.Datetime.now()
        self.item = self.env["waveacross.source.message"].create({
            "source_id": self.row.id, "external_id": "9", "sent_at": now, "revision": now, "body": "Original",
        })
        self.model = self.env["waveacross.verification"]
        self.values = {"source": self.row.id, "message": self.item.id, "kind": "challenge",
                       "revision": self.row._citation(self.item.id)["revision"]}

    def decide(self, actor, action, **data):
        self.model.with_user(actor)._decide(self.members[actor.id], "trial", 2, action, data)

    def _verifier(self, name="listener"):
        actor = new_test_user(self.env, login="qa-" + name, groups="base.group_portal",
                              context={"no_reset_password": True})
        member = self.trust(actor).sudo()
        return self.model.with_user(actor), member

    def _approve(self, values, note="Reviewed"):
        self.decide(self.first, "cite", **values)
        citation = self.model.with_user(self.second)._to_review(self.members[self.second.id]).ensure_one()
        self.decide(self.second, "accept", record_id=citation.id, category=citation.report,
                    revision=values["revision"], note=note)
        return citation


class TestSourceEvidence(IsolatedMatchQueue, SourceEvidenceFixture):
    def test_retest_is_one_review_with_live_evidence(self):
        self.decide(self.first, "claim")
        author, reviewer = self.members[self.first.id], self.members[self.second.id]
        mine, peer = self.model.with_user(self.first), self.model.with_user(self.second)
        claim = mine._open_claims(author, ["trial"]).ensure_one()
        submit = dict(self.values, claim=str(claim.id), report="Injected", locator="Injected")
        with self.assertRaises(UserError):
            self.decide(self.second, "cite", **submit)
        with self.assertRaises(UserError):
            mine._decide(author, "trial", 3, "cite", submit)
        for _ in range(2):
            self.decide(self.first, "cite", **submit)
        pending = peer._to_review(reviewer).ensure_one()
        self.assertEqual(pending.claim_id, claim)
        self.assertFalse(pending.locator)
        self.assertEqual(pending.report, "反例")
        self.assertFalse(mine._open_claims(author, ["trial"]))
        self.assertFalse(mine._prior_claim(author, "trial", 3))
        self.decide(self.first, "mute_challenges", record_id=pending.id)
        self.assertTrue(mine._for_version(author, "trial", 2)[0]["muted"])
        self.decide(self.first, "resume_challenges", record_id=pending.id)
        self.assertFalse(claim.mute_challenges)
        self.assertEqual(len(mine._for_version(author, "trial", 2)), 1)
        self.assertEqual(len(peer._for_version(reviewer, "trial", 2)), 1)
        model, third = self._verifier()
        row, = model._for_version(third, "trial", 2)
        self.assertEqual(row["state"], "claimed")
        self.assertFalse(row["quote"])
        for action in ("release", "submit"):
            with self.assertRaises(UserError):
                self.decide(self.first, action, report="duplicate", locator="other")
        with self.assertRaises(UserError):
            self.decide(self.second, "claim")
        decision = dict(record_id=pending.id, note="Checked", revision=pending.source_revision, category="反例")
        with self.assertRaises(UserError):
            self.decide(self.second, "accept", **decision)
        self.decide(self.second, "return", retest="yes", **decision)
        self.assertEqual(mine._open_claims(author, ["trial"]), claim)
        self.decide(self.first, "cite", **submit)
        self.decide(self.first, "withdraw", record_id=pending.id)
        self.assertEqual(mine._open_claims(author, ["trial"]), claim)
        self.decide(self.first, "cite", **submit)

        def visible():
            card = dict(topic="trial", version=2)
            model._map_origins(third, [card])
            return card.get("origins"), map_agent.tool_result(third, card)["excerpts"]

        self.assertEqual(visible(), (None, []))
        self.decide(self.second, "accept", retest="yes", **decision)
        self.assertEqual(claim.state, "released")
        self.assertFalse(mine._prior_claim(author, "trial", 3))
        with self.assertRaises(UserError):
            self.decide(self.first, "claim")
        targets, excerpts = visible()
        self.assertEqual(targets, [{"source": self.item.id, "edit": 0}])
        self.assertEqual(excerpts[0]["text"], "Original")
        self.assertEqual(excerpts[0]["label"], "复测 · 反例")
        self.item._revise("Changed", self.item.revision)
        self.assertEqual(visible(), (None, []))
        self.decide(self.first, "claim")
        self.assertEqual(mine._open_claims(author, ["trial"]), claim)
        submit["revision"] = self.row._citation(self.item.id)["revision"]
        self.decide(self.first, "cite", **submit)
        self.item._revise(False, self.item.revision)
        self.assertEqual(pending.state, "withdrawn")
        self.assertEqual(mine._open_claims(author, ["trial"]), claim)
        self.assertEqual(visible(), (None, []))

    def test_leaving_with_pending_retest_releases_work(self):
        self.decide(self.first, "claim")
        member = self.members[self.first.id]
        claim = self.model.with_user(self.first)._open_claims(member, ["trial"])
        self.decide(self.first, "cite", claim=claim.id, **self.values)
        member.with_user(self.first)._transition("leave")
        self.assertEqual(claim.state, "released")
        self.assertEqual(claim.result_ids.state, "withdrawn")
        self.decide(self.second, "claim")

    def test_reviewed_conditions_retain_prior_finding_without_copying_sources(self):
        org = self.org.sudo()
        ledger = self.env["waveacross.publication"]
        reviewer = self.members[self.second.id]
        author = self.members[self.first.id]
        drafts = self.env["waveacross.revision.draft"].with_user(self.second)
        reviews = self.model.with_user(self.second)
        ledger._load_editions(org, [dict(
            org=org.external_key, topic="trial", version=2, current=True,
            published_at="2026-01-01T00:00:00+00:00", withdrawn=False, legacy_audit=False,
            payload=dict(title="Test", finding="Started three times", conditions="22°C", next="Repeat"))])
        messages = []
        for version, temperature in ((2, "5°C"), (3, "9°C")):
            text = temperature + " one failed start"
            stamp = fields.Datetime.now()
            item = self.env["waveacross.source.message"].create({
                "source_id": self.row.id, "external_id": str(version), "sent_at": stamp, "revision": stamp, "body": text,
            })
            messages.append(item)
            revision = self.row._citation(item.id)["revision"]
            self.model.with_user(self.first)._decide(author, "trial", version, "cite", dict(
                source=self.row.id, message=item.id, revision=revision, kind="conditions"))
            record = reviews._to_review(reviewer).ensure_one()
            data = ledger._edition(org, "trial")

            def prepare():
                return drafts._prepare(reviewer, data, reviews._for_version(reviewer, "trial", version))

            self.assertFalse(prepare())
            reviews._decide(reviewer, "trial", version, "accept", dict(
                record_id=record.id, category=record.report, revision=revision, note=temperature + " only"))
            self.assertFalse(self.env["waveacross.challenge"].search([("citation_id", "=", record.id)]))
            draft = prepare()[record.id]
            self.assertTrue(draft["scope"])
            values = {key: value for key, _, _, value in draft["sections"]}
            self.assertEqual(set(values), {"change", "next"})
            self.assertIn(temperature, values["change"])
            values.update(record_id=record.id, expected=draft["token"])
            with self.assertRaises(UserError):
                drafts._save(reviewer, data, dict(values, finding="Overturned"))
            drafts._save(reviewer, data, values)
            values["expected"] = prepare()[record.id]["token"]
            with self.assertRaises(UserError):
                drafts._publish(reviewer, data, values)
            values["confirm_publish"] = "yes"
            self.assertEqual(drafts._publish(reviewer, data, values), version + 1)
            latest = ledger._edition(org, "trial")
            self.assertEqual(latest["finding"], "Started three times")
            self.assertEqual(latest["conditions"], "22°C")
            self.assertIn(temperature, latest["change"])
            self.assertEqual(latest["evidence"][0]["excerpt"], text)
            self.assertIn(text, str(ledger._digest(org, "trial", "2026-01-01", "2099-01-01")))
            self.assertIn(text, str(map_agent.tool_result(author, latest)))
            head = ledger.search([("topic", "=", "trial"), ("organization_id", "=", org.id), ("current", "=", True)])
            receipts = ledger.with_user(self.first)
            self.assertEqual(receipts._contributions(author), head)
            receipts._read_contribution(author, "trial", version)
            self.assertEqual(receipts._contributions(author), head)
            self.assertEqual(head.scope_base_id.version, 2)
            self.assertNotIn("Started three times", str(head.payload))
            self.assertNotIn(temperature, str(head.payload))
        self.assertEqual([q["excerpt"] for q in latest["evidence"]], [m.body for m in reversed(messages)])
        for msg in messages:
            msg._revise("Correction", msg.revision)
        after = ledger._edition(org, "trial")
        self.assertNotIn("5°C", str(after))
        self.assertNotIn("9°C", str(after))
        self.assertFalse(receipts._contributions(author))
        self.assertEqual(after["finding"], "Started three times")
        self.assertFalse(map_agent.tool_result(author, after)["excerpts"])

    def test_personal_revision_reminder_is_once_per_edition(self):
        org = self.org.sudo()
        ledger = self.env["waveacross.publication"]
        ledger._load_editions(org, [dict(org=org.external_key, topic="trial", version=2, current=True,
            published_at="2026-01-01T00:00:00+00:00", withdrawn=False, legacy_audit=False,
            payload=dict(title="Test", finding="Old", conditions="Indoor", next="More"))])
        member, reviewer = self.members[self.first.id], self.members[self.second.id]
        reminders = self.env["waveacross.followup"].with_user(self.first)
        for version in (None, 1, 3):
            with self.assertRaises(UserError):
                reminders._set(member, "trial", "revision", version=version)
        reminders._set(member, "trial", "day")
        with self.assertRaises(UserError):
            reminders._set(member, "trial", "revision", version=2)
        reminders._set(member, "trial", "clear")
        for _ in range(2):
            reminders._set(member, "trial", "revision", version=2)
        row = reminders._mine(member, ["trial"]).ensure_one()
        reminders._release_revisions()
        self.assertFalse(row.due)
        self.assertEqual(row._display(), dict(after_version=2, at=None, when=None, ready=False))
        ref = self._approve(dict(self.values, kind="context"))
        self.assertFalse(row.due)
        ledger._advance(reviewer, ledger._edition(org, "trial"), ref,
                        dict(finding="Updated", conditions="Indoor", next="Repeat", change="New evidence"))
        self.assertTrue(row._display()["ready"])
        due = row.due
        reminders._release_revisions()
        self.assertEqual(row.due, due)
        # A concurrent signup missed by the publication transaction is picked up by cron.
        row.due = False
        reminders._release_revisions()
        self.assertTrue(row.due)
        reminders._set(member, "trial", "hour")
        self.assertFalse(row.after_edition_id)
        self.assertFalse(row._display()["ready"])

    def test_revision_comparison_starts_at_my_subscription_not_the_penultimate_edition(self):
        org = self.org.sudo()
        rows = self.env["waveacross.publication"]._load_editions(org, [
            dict(org=org.external_key, topic="trial", version=version, current=version == 3,
                 published_at=f"2026-01-0{version}T00:00:00+00:00", withdrawn=False, legacy_audit=False,
                 payload=dict(title="Comet", finding=finding, conditions="Clear", next=plan))
            for version, finding, plan in [(1, "Waiting", "Check time"), (2, "Waiting", "Check overlap"),
                                           (3, "Continuous", "Check overlap")]
        ])
        actor = self.members[self.first.id].with_user(self.first).sudo()
        other = self.members[self.second.id].with_user(self.second).sudo()
        reminder = self.env["waveacross.followup"].create(dict(
            membership_id=actor.id, topic="trial", after_edition_id=rows[0].id))

        def read(who=actor, event="revision/1"):
            return map_agent._published_finding(who, "trial", evidence=True, event=event)

        self.assertFalse(read())
        reminder._release_revisions()
        comparison = read()["comparison"]
        self.assertEqual(comparison["version"], 1)
        self.assertEqual([(d["field"], d["before"], d["after"]) for d in comparison["fields"]],
                         [("finding", "Waiting", "Continuous"), ("next", "Check time", "Check overlap")])
        self.assertFalse(read(other))
        self.assertFalse(read(event="revision/2"))
        self.assertNotIn("comparison", read(event=""))
        reminder.unlink()
        self.assertFalse(read())

    def test_only_saved_revision_is_published_and_original_stays_live(self):
        record = self._approve(self.values)
        org = self.org.sudo()
        ledger = self.env["waveacross.publication"]
        reviewer = self.members[self.second.id]
        author = self.members[self.first.id]
        drafts = self.env["waveacross.revision.draft"].with_user(self.second)
        ledger._load_editions(org, [dict(org=org.external_key, topic="trial", version=2, current=True,
            published_at="2026-01-01T00:00:00+00:00", withdrawn=False, legacy_audit=False,
            payload=dict(title="Test", finding="Old", conditions="Indoor", next="More"))])
        data = ledger._edition(org, "trial")

        def token():
            reports = self.model.with_user(self.second)._for_version(reviewer, "trial", 2)
            return drafts._prepare(reviewer, data, reports)[record.id]["token"]

        values = dict(record_id=str(record.id), expected=token(), finding="New",
                      conditions="Cold", next="Repeat", change="Limit")
        drafts._save(reviewer, data, values)
        values["expected"] = token()
        with self.assertRaises(UserError):
            drafts._publish(reviewer, data, values)
        values["confirm_publish"] = "yes"
        with self.assertRaises(UserError):
            drafts._publish(reviewer, data, dict(values, change="Unsaved"))
        with self.assertRaises(UserError):
            drafts.with_user(self.first)._publish(author, data, values)
        self.assertEqual(drafts._publish(reviewer, data, values), 3)
        with self.assertRaises(UserError):
            drafts._publish(reviewer, data, values)
        self.assertEqual(ledger._edition(org, "trial", 2)["finding"], "Old")
        self.assertIsNone(ledger._previous_changes(org, ledger._edition(org, "trial", 2)))
        self.assertEqual(ledger._previous_changes(org, ledger._edition(org, "trial")),
                         [("判断", "Old", "New"), ("适用条件", "Indoor", "Cold"), ("下一次验证", "More", "Repeat")])
        self.assertNotIn("Original", str(ledger.search([("organization_id", "=", org.id)])._snapshot()))
        self.assertEqual(ledger._edition(org, "trial")["evidence"][0]["excerpt"], "Original")
        result = ledger._directory(org, {})["items"]
        self.assertEqual([r["version"] for r in result], [3])
        self.model.with_user(self.first)._map_origins(author, result)
        self.assertEqual(result[0]["origins"][0]["source"], self.item.id)
        self.assertTrue(result[0]["contribution"])
        receipts = ledger.with_user(self.first)
        self.assertEqual(receipts._contributions(author).citation_id, record)
        self.assertFalse(ledger.with_user(self.second)._contributions(reviewer))
        with self.assertRaises(AccessError):
            ledger.with_user(self.second)._read_contribution(author, "trial", 3)
        ledger.with_user(self.second)._read_contribution(reviewer, "trial", 3)
        self.assertTrue(receipts._contributions(author))
        self.assertNotIn("contribution", ledger._directory(org, {})["items"][0])
        self.assertEqual(map_agent.tool_result(author, result[0])["excerpts"][0]["text"], "Original")
        self.item._revise("Edited", self.item.revision)
        self.assertFalse(receipts._contributions(author))
        hidden = ledger._edition(org, "trial")["evidence"][0]
        self.assertFalse(hidden["excerpt"])
        self.assertNotIn("href", hidden)
        self.assertFalse(map_agent.tool_result(author, result[0])["excerpts"])
        self.assertNotIn("Original", str(ledger._digest(org, "trial", "2026-01-01", "2099-01-01")))

    def test_reviewed_completion_tracks_the_source_and_preserves_personal_reminders(self):
        org = self.org.sudo()
        ledger = self.env["waveacross.publication"]
        ledger._load_editions(org, [dict(org=org.external_key, topic="trial", version=2, current=True,
            published_at="2026-06-12T02:00:00+00:00", withdrawn=False, legacy_audit=False,
            payload=dict(title="Comet", finding="12 hours", conditions="UTC", next="Check overlap"))])
        member, reviewer = self.members[self.first.id], self.members[self.second.id]
        reminders = self.env["waveacross.followup"].with_user(self.first)
        reminders._set(member, "trial", "day")
        due = reminders._mine(member, ["trial"]).due
        verifier, volunteer = self._verifier()
        verifier._decide(volunteer, "trial", 2, "claim", {})
        ref = self._approve(dict(self.values, kind="context"))
        review = self.model.with_user(self.second)
        drafts = self.env["waveacross.revision.draft"].with_user(self.second)
        data = ledger._edition(org, "trial")

        def proposal():
            return drafts._prepare(reviewer, data, review._for_version(reviewer, "trial", 2))[ref.id]

        initial = proposal()
        self.assertFalse(initial["complete"])
        form = dict(record_id=ref.id, expected=initial["token"], finding="Overlap confirmed",
                    conditions="UTC", change="Independent confirmation", complete="yes")
        with self.assertRaises(UserError):
            drafts._save(reviewer, data, dict(form, next="Another task"))
        drafts._save(reviewer, data, form)
        self.assertTrue(proposal()["complete"])
        self.assertFalse(ledger._edition(org, "trial").get("plan_status"))
        form.update(expected=proposal()["token"], confirm_publish="yes")
        with self.assertRaises(UserError):
            drafts._publish(reviewer, data, dict(form, complete="", next="Check overlap"))
        drafts._publish(reviewer, data, form)
        latest = ledger._edition(org, "trial")
        self.assertEqual(latest["plan_status"], "本次验证已完成")
        self.assertEqual(latest["next"], "")
        self.assertEqual(ledger._edition(org, "trial", 2)["next"], "Check overlap")
        self.assertTrue(ledger._edition(org, "trial", 2)["prior_plan_ended"])
        self.assertFalse(verifier._prior_claim(volunteer, "trial", 3))
        self.assertIn(("下一次验证", "Check overlap", "本次验证已完成"), ledger._previous_changes(org, latest))
        self.assertEqual(reminders._mine(member, ["trial"]).due, due)
        with self.assertRaises(UserError):
            self.model.with_user(self.first)._decide(member, "trial", 3, "claim", {})
        self.item.write({"withdrawn": True})
        hidden = ledger._edition(org, "trial")
        self.assertEqual(hidden["plan_status"], "完成依据待核对")
        self.assertEqual(hidden["next"], "")
        self.assertEqual(ledger._directory(org, {})["items"][0]["plan_status"], hidden["plan_status"])
        self.item.write({"withdrawn": False})
        self.model.with_user(self.first)._decide(member, "trial", 3, "cite", dict(self.values, kind="context"))
        new_ref = review._to_review(reviewer).ensure_one()
        review._decide(reviewer, "trial", 3, "accept", dict(record_id=new_ref.id, category=new_ref.report,
                       revision=self.values["revision"], note="Observe again"))
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.row._set_matching(True, True)
        personal = ledger.with_user(self.first)
        personal._set_watch(member, "trial", 3, True)
        watched = personal._watched(member).ensure_one()
        ledger._advance(reviewer, latest, new_ref,
                        dict(finding="A second night", next="Compare orbit", conditions="UTC", change=None))
        self.assertFalse(watched.watch_member_ids)
        with self.assertRaises(UserError):
            personal._set_watch(member, "trial", 3, True)
        self.assertFalse(verifier._prior_claim(volunteer, "trial", 4))
        self.assertEqual(ledger._edition(org, "trial")["next"], "Compare orbit")
        verifier._decide(volunteer, "trial", 4, "claim", {})
        reminders._set(member, "trial", "clear")
        self.assertFalse(reminders._mine(member, ["trial"]))

    def test_closed_watch_is_personal_and_ends_at_the_edition_boundary(self):
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.row._set_matching(True, True)
        org = self.org.sudo()
        author, reviewer = self.members[self.first.id], self.members[self.second.id]
        ledger = self.env["waveacross.publication"]
        mine = ledger.with_user(self.first)
        other = ledger.with_user(self.second)
        ledger._load_editions(org, [dict(org=org.external_key, topic="trial", version=2, current=True,
            published_at="2026-06-12T02:00:00+00:00", withdrawn=False, legacy_audit=False,
            payload=dict(title="Comet", finding="8 hours", conditions="UTC", next="Handoff"))])
        with self.assertRaises(UserError):
            mine._set_watch(author, "trial", 2, True)
        ref = self._approve(dict(self.values, kind="context"))
        ledger._advance(reviewer, ledger._edition(org, "trial"), ref,
                        dict(finding="12 hours", conditions="UTC", plan_closed=True, change=None))
        data = ledger._edition(org, "trial")
        self.assertEqual(mine._watch_state(author, data), "available")
        with self.assertRaises(AccessError):
            other._set_watch(author, "trial", 3, True)
        for _ in range(2):
            mine._set_watch(author, "trial", 3, True)
        self.assertEqual(mine._watch_state(author, data), "watching")
        self.assertEqual(other._watch_state(reviewer, data), "available")
        self.assertFalse(self.env["waveacross.followup"].with_user(self.first)._mine(author, ["trial"]))
        self.assertFalse(self.model.with_user(self.first)._open_claims(author, ["trial"]))

        messages = self.env["waveacross.source.message"]
        now = fields.Datetime.now()
        msg = messages._append(self.row, "10", "Comet handoff moved", now, now)
        def queue():
            return messages.with_user(self.first)._review_queue(author, personal_only=True)

        with patch("waveacross_runtime.inference.related_topic", return_value=0):
            messages._match_incoming()
            self.assertEqual([(r["message"].id, r["watching"]) for r in queue()], [(msg.id, True)])
            self.assertFalse(messages.with_user(self.second)._review_queue(reviewer, personal_only=True))
            basis = msg.match_basis
            msg.with_user(self.first)._ignore_match(author, basis)
            self.assertFalse(queue())
            msg._revise("Comet handoff at 11 UTC", now)
            messages._match_incoming()
            msg.with_user(self.first)._ignore_match(author, basis)
            self.assertTrue(queue())
            self.item.write({"withdrawn": True})
            self.assertFalse(queue())
            self.item.write({"withdrawn": False})
            self.assertTrue(queue())
            msg._revise("", now)
            self.assertFalse(queue())

        self.row._set_matching(False)
        self.assertEqual(mine._watch_state(author, data), "watching")
        self.assertIsNone(other._watch_state(reviewer, data))
        mine._set_watch(author, "trial", 3, False)
        self.assertFalse(mine._watched(author))
        self.row._set_matching(True, True)
        mine._set_watch(author, "trial", 3, True)
        head = mine._watched(author).ensure_one()
        author.with_user(self.reviewer)._transition("revoke", reason="QA")
        self.assertFalse(head.watch_member_ids)
        with self.assertRaises(AccessError):
            queue()

    def test_supplement_receipt_follows_contributor_and_live_source(self):
        ref = self._approve(dict(self.values, kind="context"))
        org = self.org.sudo()
        author = self.members[self.first.id]
        reviewer = self.members[self.second.id]
        ledger = self.env["waveacross.publication"]
        personal = ledger.with_user(self.first)
        ledger._load_editions(org, [dict(org=org.external_key, topic="trial", version=2, current=True,
            published_at="2026-06-12T02:00:00+00:00", withdrawn=False, legacy_audit=False,
            payload=dict(title="Comet", finding="8 hours", conditions="UTC", next="Handoff"))])
        self.assertFalse(personal._contributions(author))
        ledger._advance(reviewer, ledger._edition(org, "trial"), ref,
                        dict(finding="12 hours", conditions="UTC", next="Check overlap", change=None))
        head = personal._contributions(author).ensure_one()
        self.assertEqual(head.citation_id, ref)
        self.assertFalse(ledger.with_user(self.second)._contributions(reviewer))
        self.assertEqual(ledger._edition(org, "trial")["change"], "Reviewed")
        self.item.write({"withdrawn": True})
        self.assertFalse(personal._contributions(author))
        personal._read_contribution(author, "trial", 3)
        self.assertTrue(head.contribution_unread)
        self.assertFalse(ledger._edition(org, "trial")["change"])
        self.item.write({"withdrawn": False})
        self.assertTrue(personal._contributions(author))
        self.row._stop("QA")
        self.assertFalse(personal._contributions(author))
        author.with_user(self.first)._transition("leave")
        self.assertFalse(head.contribution_unread)
        with self.assertRaises(AccessError):
            personal._contributions(author)

    def test_revision_draft_tracks_live_basis_and_review_access(self):
        record = self._approve(self.values)
        data = dict(topic="trial", version=2, current_version=2, at="2026-01-01", evidence=[],
                    finding="Initial", conditions="Indoor", next="Repeat")
        reviewer = self.members[self.second.id]
        author = self.members[self.first.id]
        drafts = self.env["waveacross.revision.draft"].with_user(self.second)

        def options(member=reviewer):
            model = self.model.with_user(member.user_id)
            return drafts.with_user(member.user_id)._prepare(member, data, model._for_version(member, "trial", 2))

        initial = options()[record.id]
        self.assertFalse(initial["saved"])
        self.assertFalse(options(author))
        with self.assertRaises(AccessError):
            drafts.search_read([], ["edits"])
        fields = dict(record_id=str(record.id), expected=initial["token"], finding="Proposed",
                      conditions="Inside", next="Repeat", change="Challenge")
        with self.assertRaises(UserError):
            drafts.with_user(self.first)._save(author, data, fields)
        with self.assertRaises(UserError):
            drafts._save(reviewer, data, dict(fields, change=" "))

        with self.assertRaises(UserError):
            drafts._save(reviewer, data, dict(fields, complete="yes"))
        drafts._save(reviewer, data, fields)
        saved = options()[record.id]
        self.assertTrue(saved["saved"])
        self.assertEqual(saved["sections"][0][-1], "Proposed")
        with self.assertRaises(UserError):
            drafts._save(reviewer, data, fields)
        fields["expected"] = saved["token"]
        data["current_version"] = 3
        self.assertFalse(options())
        with self.assertRaises(UserError):
            drafts._save(reviewer, data, fields)
        data["current_version"] = 2
        data["evidence"] = [{"share_status": "withheld"}]
        self.assertFalse(options()[record.id]["saved"])
        with self.assertRaises(UserError):
            drafts._save(reviewer, data, fields)
        data["evidence"] = []
        self.row.state = "stopped"
        self.assertFalse(options())
        self.row.state = "active"
        self.item._revise("Edited", self.item.revision)
        self.assertFalse(options())
        with self.assertRaises(UserError):
            drafts._save(reviewer, data, fields)

    def test_pi_evidence_resolves_only_live_reviewed_sources(self):
        _, member = self._verifier()
        def read(version=2):
            return map_agent.tool_result(member, {"topic": "trial", "version": version})["excerpts"]
        self.assertFalse(read())
        citation = self._approve(self.values)
        self.assertEqual([e["report"] for e in read()], [citation.id])
        self.assertEqual([e["text"] for e in read()], ["Original"])
        self.assertFalse(read(1))
        self.row.state = "stopped"
        self.assertFalse(read())
        self.row.state = "active"
        self.item._revise("Edited", self.item.revision)
        self.assertFalse(read())

    def test_condition_notices_follow_the_source_and_the_claim(self):
        reader, member = self._verifier()
        another, peer = self._verifier("second-reader")
        reader._decide(member, "trial", 2, "claim", {})
        another._decide(peer, "trial", 2, "claim", {"independent": "yes"})
        notices = self.env["waveacross.challenge"].with_user(member.user_id)
        peer_task = another._open_claims(peer, ["trial"]).ensure_one()
        another._decide(peer, "trial", 2, "mute_challenges", dict(record_id=peer_task.id))

        def updates(model=reader, who=member, version=2):
            card = dict(topic="trial", version=version)
            offers = self.env["waveacross.contact"].with_user(who.user_id)._summaries(who, [card])
            model._map_origins(who, [card], offers=offers)
            self.assertNotIn("challenges", card)
            return card.get("comparisons", [])

        values = dict(self.values, kind="conditions")
        self.decide(self.first, "cite", **values)
        self.assertFalse(updates())
        citation = self._approve(values)
        ref = dict(report=citation.id, source=self.item.id, edit=0)
        self.assertEqual(updates(), [ref])
        self.assertFalse(updates(another, peer))
        self.assertFalse(updates(version=3))
        self.assertFalse(self.env["waveacross.followup"].with_user(member.user_id)._mine(member))
        submitter = self.members[self.first.id]
        contacts = self.env["waveacross.contact"].with_user(self.first)
        data = dict(topic="trial", version=2, current_version=2)
        contacts._respond(submitter, data, "open")
        offer = contacts._for_topic(submitter, "trial", 2)[0]
        self.assertEqual(updates(), [dict(ref, canDiscuss=True)])
        payload = dict(record_id=citation.id, revision=citation.source_revision, category="条件不同")
        with self.assertRaises(UserError):
            reader._decide(member, "trial", 2, "read_challenge", dict(payload, category="反例"))
        with self.assertRaises(UserError):
            contacts.with_user(member.user_id)._respond(member, data, "invite", offer.id,
                                                       challenge=dict(payload, revision="old"))
        self.assertFalse(contacts._visible(submitter, inbox=True))
        reader._decide(member, "trial", 2, "read_challenge", payload)
        self.assertFalse(updates())
        # A second member's review of the very same source must not reopen the notice.
        another._decide(peer, "trial", 2, "cite", values)
        reviewer = self.model.with_user(self.second)
        duplicate = reviewer._to_review(self.members[self.second.id]).ensure_one()
        self.decide(self.second, "accept", record_id=duplicate.id, category=duplicate.report,
                    revision=duplicate.source_revision, note="Same source")
        self.assertFalse(notices._mine(member))

        self.item._revise("New conditions", self.item.revision)
        self._approve(dict(values, revision=self.row._citation(self.item.id)["revision"]))
        self.assertEqual(updates(), [dict(ref, edit=1, canDiscuss=True)])
        self.item._revise(False, self.item.revision)
        self.assertFalse(updates())
        with self.assertRaises(UserError):
            reader._decide(member, "trial", 2, "read_challenge", payload)

    def test_challenge_is_personal_and_read_is_revision_bound(self):
        reader, member = self._verifier()
        other, peer = self._verifier("independent")
        reader._decide(member, "trial", 2, "claim", {})
        other._decide(peer, "trial", 2, "claim", {"independent": "yes"})
        self.decide(self.first, "claim", independent="yes")
        self.decide(self.second, "claim", independent="yes")
        notices = self.env["waveacross.challenge"].with_user(member.user_id)
        with self.assertRaises(AccessError):
            notices.search_read([], ["citation_id"])

        def findings(model=reader, target=member, version=2):
            items = [{"topic": "trial", "version": version}]
            model._map_origins(target, items)
            return items[0].get("challenges", [])

        self.decide(self.first, "cite", **self.values)
        self.assertFalse(findings())
        citation = self._approve(self.values)
        refs = [{"report": citation.id, "source": self.item.id, "edit": self.item.edit_number}]
        self.assertEqual(findings(), refs)
        self.assertFalse(findings(version=1))
        for actor in (self.first, self.second):
            self.assertFalse(findings(self.model.with_user(actor), self.members[actor.id]))
        task = notices._mine(member).task_id
        self.assertEqual(self.env["waveacross.challenge"].sudo().search_count([("citation_id", "=", citation.id)]), 2)
        payload = {"record_id": citation.id, "revision": self.values["revision"]}
        with self.assertRaises(UserError):
            reader._decide(member, "trial", 2, "read_challenge", dict(payload, revision="old"))
        with self.assertRaises(AccessError):
            reader._decide(peer, "trial", 2, "read_challenge", payload)
        original = (task.write_date, citation.write_date)
        reader._decide(member, "trial", 2, "read_challenge", payload)
        self.assertFalse(findings())
        self.assertEqual(findings(other, peer), refs)
        self.assertEqual((task.write_date, citation.write_date), original)
        self.assertFalse(self.env["waveacross.followup"].with_user(member.user_id)._mine(member))

        self.item._revise("Edited", self.item.revision)
        self.assertFalse(findings(other, peer))
        with self.assertRaises(UserError):
            other._decide(peer, "trial", 2, "read_challenge", payload)
        self._approve(dict(self.values, revision=self.row._citation(self.item.id)["revision"]))
        self.assertTrue(findings())
        with self.assertRaises(UserError):
            reader._decide(member, "trial", 2, "read_challenge", payload)
        other._decide(peer, "trial", 2, "release", {})
        other._decide(peer, "trial", 2, "claim", {"independent": "yes"})
        self.assertFalse(findings(other, peer))
        self.row._stop("QA")
        self.assertFalse(findings())
        member.with_user(self.owner)._transition("revoke", reason="QA")
        self.assertFalse(notices.sudo().search([("task_id", "=", task.id)]))
        with self.assertRaises(AccessError):
            findings()

    def test_challenge_invite_pins_participant_and_prioritizes_submitter(self):
        reader, member = self._verifier()
        reader._decide(member, "trial", 2, "claim", {})
        citation = self._approve(self.values)
        contacts = self.env["waveacross.contact"].with_user(member.user_id)
        notices = self.env["waveacross.challenge"].with_user(member.user_id)
        data = dict(topic="trial", version=2, current_version=2)
        payload = dict(record_id=citation.id, revision=citation.source_revision)

        def open_offer(user):
            model = contacts.with_user(user)
            owner = self.members[user.id]
            model._respond(owner, data, "open")
            return model._for_topic(owner, "trial", 2)[0].id

        def suggestions():
            active = notices._mine(member).citation_id
            return contacts._participants(member, [r for r, _, _ in active._current_origins(self.org.sudo())])

        other = open_offer(self.second)
        self.assertEqual(suggestions()[citation.id], (contacts.sudo().browse(other), "reviewer"))
        with self.assertRaises(UserError):
            contacts._respond(member, data, "invite", other, challenge=payload)
        offer = open_offer(self.first)
        self.assertEqual(suggestions()[citation.id], (contacts.sudo().browse(offer), "contributor"))
        with self.assertRaises(UserError):
            contacts._respond(member, data, "invite", other, challenge=dict(payload, role="reviewer"))
        self.assertFalse(contacts._visible(member, inbox=True))
        for stale in [dict(payload, revision="changed"), dict(payload, record_id=0)]:
            with self.assertRaises(UserError):
                contacts._respond(member, data, "invite", offer, challenge=stale)
        with self.assertRaises(UserError):
            contacts._respond(member, dict(data, current_version=3), "invite", offer, challenge=payload)
        contacts.with_user(self.first)._respond(self.members[self.first.id], data, "withdraw", offer)
        self.assertEqual(suggestions()[citation.id][1], "reviewer")
        contacts.with_user(self.second)._respond(self.members[self.second.id], data, "withdraw", other)
        self.assertFalse(suggestions())
        renewed = open_offer(self.first)
        with self.assertRaises(UserError):
            contacts._respond(member, data, "invite", offer, challenge=payload)
        self.assertTrue(notices._mine(member))
        contacts._respond(member, data, "invite", renewed, challenge=payload)
        pair = contacts._visible(member, inbox=True).ensure_one()
        self.assertEqual(pair.recipient_id, self.members[self.first.id])
        self.assertEqual(pair.state, "pending")
        self.assertFalse(notices._mine(member))
        self.assertFalse(contacts._participants(member, [citation]))
        with self.assertRaises(UserError):
            contacts._respond(member, data, "invite", renewed, challenge=payload)
        contacts.with_user(self.first)._respond(self.members[self.first.id], data, "decline", pair.id)
        self.assertFalse(contacts._participants(member, [citation]))

    def test_personal_contact_counts_follow_the_current_pair(self):
        _, reader = self._verifier()
        host = self.members[self.first.id]
        data = dict(topic="trial", version=2, current_version=2)
        model = self.env["waveacross.contact"]

        def counts(member, version=2, personal=True):
            item = dict(topic="trial", version=version)
            model.with_user(member.user_id)._summaries(member, [item], personal=personal)
            return item.get("contact", {})

        offers = model.with_user(self.first)
        offers._respond(host, data, "open")
        self.assertEqual(counts(reader), {"available": 1})
        self.assertFalse(counts(reader, version=1))
        offer = offers._for_topic(host, "trial", 2)[0]
        model.with_user(reader.user_id)._respond(reader, data, "invite", offer.id)
        self.assertEqual(counts(reader), {"outgoing": 1})
        self.assertFalse(counts(reader, personal=False))
        self.assertEqual(counts(host), {"mine": 1, "incoming": 1})
        pair = offers._visible(host, inbox=True).ensure_one()
        offers._respond(host, data, "accept", pair.id)
        self.assertEqual(counts(reader), {"accepted": 1})
        offers._respond(host, data, "withdraw", offer.id)
        self.assertFalse(counts(reader))

    def test_edition_contact_requires_current_consent_and_live_source(self):
        _, reader = self._verifier()
        owner, reviewer = self.members[self.first.id], self.members[self.second.id]
        ledger = self.env["waveacross.publication"]
        org = self.org.sudo()
        ledger._load_editions(org, [dict(org=org.external_key, topic="trial", version=2, current=True,
            published_at="2026-06-12T02:00:00+00:00", withdrawn=False, legacy_audit=False,
            payload=dict(title="Comet", finding="One station", conditions="Clear", next="Compare"))])
        model = self.env["waveacross.contact"]
        contacts = model.with_user(reader.user_id)
        before = ledger._edition(org, "trial")
        model.with_user(self.first)._respond(owner, before, "open")
        ref = self._approve(dict(self.values, kind="context"))
        ledger._advance(reviewer, before, ref, dict(finding="Two stations", conditions="Clear",
                                                     next="Review", change="Other station"))
        latest = ledger._edition(org, "trial")

        def offers():
            return portal.topic_contacts(contacts, reader, "trial", 3)["offers"]

        self.assertFalse(offers())  # Consent on v2 never carries over.
        model.with_user(self.first)._respond(owner, latest, "open")
        model.with_user(self.second)._respond(reviewer, latest, "open")
        contributor, other = offers()
        self.assertEqual(contributor["basis"], "contributor")
        self.assertEqual(contributor["href"], ref._live_quote()["href"])
        self.assertNotIn("basis", other)
        self.assertNotIn("href", other)
        self.assertFalse(contacts._visible(reader, inbox=True))
        self.assertEqual(portal.topic_contacts(model.with_user(self.first), owner, "trial", 3)
                         ["offers"][0]["basis"], "reviewer")
        with self.assertRaises(UserError):
            contacts._respond(reader, latest, "invite", other["id"], basis="contributor")
        self.row.state = "stopped"
        self.assertTrue(all("basis" not in offer for offer in offers()))
        with self.assertRaises(UserError):
            contacts._respond(reader, latest, "invite", contributor["id"], basis="contributor")
        self.row.state = "active"
        model.with_user(self.first)._respond(owner, latest, "withdraw", contributor["id"])
        with self.assertRaises(UserError):
            contacts._respond(reader, latest, "invite", contributor["id"], basis="contributor")
        fallback, = offers()
        self.assertEqual((fallback["id"], fallback["basis"]), (other["id"], "reviewer"))
        contacts._respond(reader, latest, "invite", fallback["id"], basis="reviewer")
        self.assertEqual(contacts._visible(reader, inbox=True).ensure_one().recipient_id, reviewer)
        self.assertFalse(offers())

    def test_reviewer_requires_current_offer_and_unchanged_evidence(self):
        reader, member = self._verifier()
        reader._decide(member, "trial", 2, "claim", {})
        citation = self._approve(self.values)
        contacts = self.env["waveacross.contact"].with_user(member.user_id)
        reviewer = self.members[self.second.id]
        data = dict(topic="trial", version=2, current_version=2)
        payload = dict(record_id=citation.id, revision=citation.source_revision, role="reviewer")

        def hints():
            items = [dict(topic="trial", version=2)]
            offers = contacts._summaries(member, items)
            reader._map_origins(member, items, offers=offers)
            return items[0].get("challenges", [])

        self.assertNotIn("reviewerAvailable", hints()[0])
        other = contacts.with_user(self.second)
        other._respond(reviewer, data, "open")
        offer = other._for_topic(reviewer, "trial", 2)[0].id
        self.assertEqual(hints(), [dict(report=citation.id, source=self.item.id,
                                       edit=self.item.edit_number, reviewerAvailable=True)])
        self.row.state = "stopped"
        self.assertFalse(hints())
        with self.assertRaises(UserError):
            contacts._respond(member, data, "invite", offer, challenge=payload)
        self.row.state = "active"
        self.assertFalse(contacts._visible(member, inbox=True))
        contacts._respond(member, data, "invite", offer, challenge=payload)
        self.assertEqual(contacts._visible(member, inbox=True).ensure_one().recipient_id, reviewer)
        self.assertFalse(hints())
        with self.assertRaises(UserError):
            contacts._respond(member, data, "invite", offer, challenge=payload)

    def test_muting_only_affects_own_task_and_does_not_replay_old_alerts(self):
        reader, member = self._verifier()
        other, peer = self._verifier("other")
        reader._decide(member, "trial", 2, "claim", {})
        other._decide(peer, "trial", 2, "claim", {"independent": "yes"})
        self._approve(self.values)
        notices = self.env["waveacross.challenge"].with_user(member.user_id)
        task = notices._mine(member).task_id
        payload = dict(record_id=task.id)
        with self.assertRaises(UserError):
            other._decide(peer, "trial", 2, "mute_challenges", payload)
        reader._decide(member, "trial", 2, "mute_challenges", payload)
        self.assertFalse(notices._mine(member))
        self.assertTrue(notices.with_user(peer.user_id)._mine(peer))
        def another(number):
            msg = self.item.copy({"external_id": str(number), "body": "New result"})
            self._approve(dict(self.values, message=msg.id, revision=self.row._citation(msg.id)["revision"]))
        another(20)
        self.assertFalse(notices._mine(member))
        reader._decide(member, "trial", 2, "resume_challenges", payload)
        self.assertFalse(notices._mine(member))
        another(21)
        self.assertEqual(len(notices._mine(member)), 1)
        self.assertEqual(len(notices.with_user(peer.user_id)._mine(peer)), 3)

    def test_stale_challenge_cannot_initiate_a_conversation(self):
        reader, member = self._verifier()
        reader._decide(member, "trial", 2, "claim", {})
        citation = self._approve(self.values)
        other, peer = self._verifier("not-assigned")
        contacts = self.env["waveacross.contact"]
        data = dict(topic="trial", version=2, current_version=2)
        payload = dict(record_id=citation.id, revision=citation.source_revision)
        owner = self.members[self.first.id]
        contacts.with_user(self.first)._respond(owner, data, "open")
        offer = contacts.with_user(self.first)._for_topic(owner, "trial", 2)[0].id
        with self.assertRaises(UserError):
            contacts.with_user(other.env.user)._respond(peer, data, "invite", offer, challenge=payload)
        self.item._revise("Updated", self.item.revision)
        with self.assertRaises(UserError):
            contacts.with_user(member.user_id)._respond(member, data, "invite", offer, challenge=payload)
        self.assertFalse(contacts.with_user(member.user_id)._visible(member, inbox=True))
        member.with_user(self.owner)._transition("revoke", reason="QA")
        with self.assertRaises(AccessError):
            contacts.with_user(member.user_id)._respond(member, data, "invite", offer, challenge=payload)

    def test_only_active_work_receives_new_challenges(self):
        reader, member = self._verifier()
        notices = self.env["waveacross.challenge"].with_user(member.user_id)
        reader._decide(member, "trial", 2, "claim", {})
        self._approve(dict(self.values, kind="support"))
        self.assertFalse(notices._mine(member))
        self.item._revise("Changed", self.item.revision)
        reader._decide(member, "trial", 2, "submit", {"report": "Result", "locator": "Lab"})
        self.decide(self.first, "cite", **dict(self.values, revision=self.row._citation(self.item.id)["revision"]))
        records = self.model.with_user(self.second)._to_review(self.members[self.second.id])
        citation = records.filtered("source_revision").ensure_one()
        task = records - citation
        self.decide(self.second, "accept", record_id=citation.id, category=citation.report,
                    revision=citation.source_revision, note="Reviewed")
        self.assertEqual(notices._mine(member).citation_id, citation)
        self.decide(self.second, "accept", record_id=task.id, note="Reviewed")
        self.assertFalse(notices._mine(member))

    def test_edited_or_disconnected_source_requires_new_review(self):
        self.decide(self.first, "claim")
        self.decide(self.first, "cite", **self.values)
        self.decide(self.first, "cite", **self.values)
        review = self.model.with_user(self.second)
        peer = self.members[self.second.id]
        def origins(version=2):
            items = [{"topic": "trial", "version": version}]
            review._map_origins(peer, items)
            return items[0].get("origins", [])

        self.assertFalse(origins())
        pending = review._to_review(peer).ensure_one()
        self.assertEqual(pending.source_message_id, self.item)
        self.assertEqual(pending._live_quote()["text"], "Original")
        self.assertEqual(len(review._for_version(peer, "trial", 2)), 2)
        self.assertNotIn("Original", pending.report)
        decision = dict(record_id=pending.id, revision=self.values["revision"], category="反例", note="Checked")
        self.item._revise("New", self.item.revision)
        self.assertFalse(review._to_review(peer))
        with self.assertRaises(UserError):
            self.decide(self.second, "accept", **decision)
        # Telegram edit dates have second resolution. Reverting the text in
        # the same second must not restore a previously approved revision.
        self.item._revise("Original", self.item.revision)
        with self.assertRaises(UserError):
            self.decide(self.first, "cite", **self.values)
        decision["revision"] = self.values["revision"] = self.row._citation(self.item.id)["revision"]
        self.decide(self.first, "cite", **self.values)
        self.decide(self.second, "accept", **decision)
        self.assertEqual(pending._live_quote()["text"], "Original")
        self.assertEqual(origins(), [{"source": self.item.id, "edit": self.item.edit_number}])
        self.assertFalse(origins(1))
        self.row._stop("QA")
        self.assertFalse(origins())
        report = next(r for r in review._for_version(peer, "trial", 2) if r["citation"])
        self.assertTrue(report["stale"])
        self.assertFalse(report["quote"] or report["note"] or report["report"])
        self.assertFalse(self.row._citation(self.item.id))

    def test_distinct_origins_and_member_revocation(self):
        other = self.env["waveacross.organization"].with_user(self.owner).create({"name": "Other", "proof": "QA"})
        other.with_user(self.reviewer)._transition("approve", "QA")
        self.row.organization_id = other
        with self.assertRaises(UserError):
            self.decide(self.first, "cite", **self.values)
        self.row.organization_id = self.org
        with self.assertRaises(UserError):
            self.decide(self.first, "cite", call=1, **self.values)
        self.decide(self.first, "cite", **self.values)
        self.members[self.first.id].with_user(self.reviewer)._transition("revoke", reason="QA")
        self.assertEqual(self.model.search([("source_message_id", "=", self.item.id)]).state, "withdrawn")


@tagged("post_install", "-at_install")
class TestConditionPortal(SourceEvidenceFixture, HttpCase):
    def test_submit_current_suggestion_from_its_original(self):
        member = self.members[self.first.id]
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.row._set_matching(True, True)
        ledger = self.env["waveacross.publication"].with_user(self.second)
        topic = ledger._first(self.members[self.second.id], dict(
            ledger._new_form(), title="Observing time", finding="One hour", conditions="Clear sky",
            next="Compare again", confirm_publish="yes"))
        now = fields.Datetime.now()
        msg = self.item._append(self.row, "night", "Second observation", now, now)
        with patch("waveacross_runtime.inference.related_topic", return_value=0):
            msg._suggest_topic()
        url = self.row._citation(msg.id)["href"]
        self.first.password = "qa-original-review"
        self.authenticate(self.first.login, "qa-original-review")

        def form():
            article = html.fromstring(self.url_open(url).content).get_element_by_id("original-message")
            choice, = article.xpath(".//form[input[@name='original_review']]")
            self.assertIn("Clear sky", choice.text_content())
            self.assertFalse(choice.xpath(".//select/option[@selected]"))
            values = {n.get("name"): n.get("value") for n in choice.xpath(".//input[@type='hidden']")}
            return choice.get("action"), dict(values, kind="context", action="cite"), article.get("data-evidence-stamp")

        endpoint, old, stamp = form()
        self.model.with_user(self.first)._decide(member, topic, 1, "claim", {})
        self.assertEqual(self.url_open(url, headers={"X-WaveAcross-Evidence": stamp}).status_code, 409)
        self.url_open(endpoint, data=old)
        domain = [("source_message_id", "=", msg.id)]
        self.assertFalse(self.model.sudo().search(domain))
        endpoint, data, _ = form()
        self.url_open(endpoint, data=data)
        self.url_open(endpoint, data=data)
        record = self.model.sudo().search(domain).ensure_one()
        self.assertEqual((record.state, record.topic, record.report), ("pending", topic, "补充材料"))
        self.assertFalse(record.claim_id)
        self.assertEqual(record._live_quote()["href"], url)
        self.assertFalse(html.fromstring(self.url_open(url).content).xpath("//input[@name='original_review']"))

    def test_personal_agent_follows_review_reason_without_receiving_message_text(self):
        mine, peer = self.members[self.first.id], self.members[self.second.id]
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.row._set_matching(True, True)
        ledger = self.env["waveacross.publication"].with_user(self.second)
        topic = ledger._first(peer, dict(ledger._new_form(), title="Shared observing time", finding="One hour",
                                         conditions="Clear sky", next="Repeat on Sunday", confirm_publish="yes"))
        self.model.with_user(self.first)._decide(mine, topic, 1, "claim", {})
        now = fields.Datetime.now()
        msg = self.item._append(self.row, "extra", "Unpublished group observation", now, now)
        with patch("waveacross_runtime.inference.related_topic", return_value=0):
            msg._suggest_topic()

        def issue(kind, member):
            return self.env["res.users.apikeys"].with_user(member.user_id)._generate(
                f"waveacross.{kind}.{member.id}", "QA", now + timedelta(hours=1), readonly=True)

        def read(key, member=mine):
            return self.url_open(f"/waveacross/api/agent/{member.id}/findings?updates=1",
                                 headers={"Authorization": "Bearer " + key})

        self.assertEqual(read(issue("publications", mine)).status_code, 403)
        limited = read(issue("updates", mine)).json()
        self.assertNotIn("review_candidates", limited)
        self.assertEqual(limited["inbox"][0]["count"], 1)
        key = issue("briefing", mine)
        payload = read(key)
        self.assertNotIn(msg.body, payload.text)
        quote = self.row._citation(msg.id)
        self.assertEqual(payload.json()["review_candidates"], [{
            "topic": topic, "version": 1, "title": "Shared observing time", "reason": "assigned_verification",
            "sent_at": quote["at"], "href": quote["href"],
        }])
        self.assertEqual(read(key, peer).status_code, 403)
        peer_key = issue("briefing", peer)
        self.assertFalse(read(peer_key, peer).json()["review_candidates"])
        msg.suggested_edition_id.write({"watch_member_ids": [(4, peer.id)]})
        watched = read(peer_key, peer).json()["review_candidates"]
        self.assertEqual([(r["reason"], r["href"]) for r in watched], [("watched_version", quote["href"])])
        msg.with_user(self.first)._ignore_match(mine, msg.match_basis)
        self.assertFalse(read(key).json()["review_candidates"])
        self.assertEqual(read(peer_key, peer).json()["review_candidates"], watched)
        msg._revise("A different observation", now)
        with patch("waveacross_runtime.inference.related_topic", return_value=0):
            msg._suggest_topic()
        self.assertNotEqual(read(key).json()["review_candidates"][0]["href"], quote["href"])
        msg._revise(False, now)
        self.assertFalse(read(key).json()["review_candidates"])

    def test_read_one_message_without_loading_connections_or_topic_picker(self):
        self.first.password = "qa-original"
        self.authenticate(self.first.login, "qa-original")
        self.item.copy({"external_id": "10", "body": "Unrelated arrival"})
        link = self.row._citation(self.item.id)["href"]
        path = f"/my/waveacross/sources/cite/{self.item.id}"
        self.assertEqual(link, path + "?original=" + self.values["revision"])
        with patch.object(portal, "cards", side_effect=AssertionError("Should not load research catalog")):
            response = self.url_open(link)
        self.assertEqual(response.status_code, 200)
        self.assertIn("no-store", response.headers["Cache-Control"])
        self.assertEqual(response.headers["Referrer-Policy"], "no-referrer")
        doc = html.fromstring(response.content)
        self.assertFalse(doc.xpath('//*[@id="shared-records" or @id="cite"]'))
        body = doc.get_element_by_id("original-message")
        self.assertEqual(body.xpath(".//blockquote/text()"), ["Original"])
        self.assertNotIn("Unrelated arrival", response.text)
        self.assertNotIn("原文已更正", body.text_content())
        self.assertEqual(body.xpath(".//a/@href"), [
            path, f"/my/waveacross/sources?org={self.org.sudo().external_key}&before={self.item.id + 1}#message-{self.item.id}",
        ])
        headers = {"X-WaveAcross-Evidence": body.get("data-evidence-stamp")}
        self.assertEqual(self.url_open(link, headers=headers).status_code, 204)
        self.item._revise("Updated version", fields.Datetime.now())
        self.assertEqual(self.url_open(link, headers=headers).status_code, 409)
        current = html.fromstring(self.url_open(link).content).get_element_by_id("original-message")
        self.assertIn("原文已更正", current.text_content())
        self.assertEqual(current.xpath(".//blockquote/text()"), ["Updated version"])
        new_link = self.row._citation(self.item.id)["href"]
        self.assertNotIn("原文已更正", self.url_open(new_link).text)
        self.item._revise("", fields.Datetime.now())
        self.assertEqual(self.url_open(link).status_code, 404)
        self.assertEqual(self.url_open(new_link, headers=headers).status_code, 404)

    def test_original_list_rechecks_only_the_anchored_page(self):
        self.first.password = "qa-original-list"
        self.authenticate(self.first.login, "qa-original-list")
        url = f"/my/waveacross/sources?org={self.org.sudo().external_key}"
        doc = html.fromstring(self.url_open(url).content)
        page = doc.get_element_by_id("shared-records")
        check = page.get("data-evidence-url")
        self.assertEqual(check, f"{url}&before={self.item.id + 1}")
        headers = {"X-WaveAcross-Evidence": page.get("data-evidence-stamp")}
        self.item.copy({"external_id": "10", "body": "New arrival"})
        self.assertEqual(self.url_open(check, headers=headers).status_code, 204)
        self.item._revise("Correction", fields.Datetime.now())
        changed = self.url_open(check, headers=headers)
        self.assertEqual(changed.status_code, 409)
        self.assertFalse(changed.content)
        page = html.fromstring(self.url_open(check).content).get_element_by_id("shared-records")
        self.assertIn("Correction", page.text_content())
        self.assertNotIn("New arrival", page.text_content())
        self.item._revise("", fields.Datetime.now())
        headers["X-WaveAcross-Evidence"] = page.get("data-evidence-stamp")
        self.assertEqual(self.url_open(check, headers=headers).status_code, 409)
        self.assertNotIn("Correction", self.url_open(check).text)

    def test_evidence_stamp_rechecks_original_and_rejects_stale_submission(self):
        self.env["waveacross.publication"].sudo().create(dict(
            organization_id=self.org.id, topic="trial", version=2, current=True, withdrawn=False,
            published_at="2026-06-12T00:00:00+00:00",
            payload=dict(title="Comet", finding="12 hours", conditions="UTC", next="Check overlap")))
        self.first.password = "qa-source-recheck"
        self.authenticate(self.first.login, "qa-source-recheck")
        url = f"/my/waveacross/sources/cite/{self.item.id}"
        doc = html.fromstring(self.url_open(url).content)
        stamp = doc.get_element_by_id("cite").get("data-evidence-stamp")
        self.assertTrue(stamp)
        headers = {"X-WaveAcross-Evidence": stamp}
        valid = self.url_open(url, headers=headers)
        self.assertEqual(valid.status_code, 204)
        self.assertFalse(valid.content)
        form, = doc.xpath('//form[.//select[@name="kind"]]')
        self.item._revise("Corrected", fields.Datetime.now())
        changed = self.url_open(url, headers=headers)
        self.assertEqual(changed.status_code, 409)
        self.assertFalse(changed.content)
        self.assertIn("no-store", changed.headers["Cache-Control"])
        self.assertIn("Corrected", self.url_open(url).text)
        old = self.url_open(form.action, data=dict(form.fields, action="cite", kind="context"))
        self.assertIn("群消息已变化或无法读取", old.text)
        self.assertFalse(self.model.sudo().search_count([("source_message_id", "=", self.item.id)]))
        self.item._revise("", fields.Datetime.now())
        self.assertEqual(self.url_open(url, headers=headers).status_code, 404)

    def test_submit_shared_message_as_retest(self):
        self.env["waveacross.publication"].sudo().create(dict(
            organization_id=self.org.id, topic="trial", version=2, current=True, withdrawn=False,
            published_at="2026-06-12T00:00:00+00:00",
            payload=dict(title="样机启动", finding="三次启动成功", conditions="22°C", next="同条件复测")))
        self.item._revise("柏林二次测试，22°C 一次失败", self.item.revision)
        self.first.password = "qa-retest-only"
        self.authenticate(self.first.login, "qa-retest-only")
        path = f"/my/waveacross/research/{self.org.sudo().external_key}/trial"
        cite = f"/my/waveacross/sources/cite/{self.item.id}"
        self.assertFalse(html.fromstring(self.url_open(cite).content).xpath('//input[@name="claim"]'))
        self.decide(self.first, "claim")
        page = html.fromstring(self.url_open(path).content)
        pick, = page.xpath('//a[.="引用消息或纪要"]/@href')
        self.assertIn(cite, self.url_open(pick).text)
        form, = html.fromstring(self.url_open(cite).content).xpath('//form[.//input[@name="claim"]]')
        checkbox, = form.xpath('.//input[@name="claim"]')
        self.assertNotIn("checked", checkbox.attrib)
        data = dict(form.fields, action="cite", claim=checkbox.get("value"), kind="challenge")
        response = html.fromstring(self.url_open(form.action, data=data).content)
        self.assertIn("已提交复测结果", response.text_content())
        self.assertFalse(response.xpath('//button[@value="claim" or @value="submit" or @value="release"]'))
        self.second.password = "qa-peer-only"
        self.authenticate(self.second.login, "qa-peer-only")
        review = html.fromstring(self.url_open(path).content)
        accept, = review.xpath('//form[button[@value="accept"]]')
        self.assertIn("柏林二次测试", review.text_content())
        self.assertEqual(accept.fields["retest"], "yes")
        answer = self.url_open(accept.action, data=dict(accept.fields, action="accept", note="同条件失败，需修订"))
        self.assertIn("起草修订", answer.text)
        self.assertIn("同条件失败，需修订", answer.text)
        opened, = html.fromstring(answer.content).xpath('//details[@open][.//button[@value="save_revision"]]')
        self.assertIn("22°C", opened.text_content())
        self.assertIn("三次启动成功", opened.text_content())
        # A separate tab does not inherit the other tab's open draft.
        self.assertFalse(html.fromstring(self.url_open(path).content).xpath('//details[@open][.//button[@value="save_revision"]]'))

    def test_scope_publication_from_review_form(self):
        ledger = self.env["waveacross.publication"]
        ledger.sudo().create(dict(
            organization_id=self.org.id, topic="trial", version=2, current=True, withdrawn=False,
            published_at="2026-06-12T00:00:00+00:00",
            payload=dict(title="样机启动", finding="深圳样机连续三次启动成功。", conditions="22°C",
                         next="补充柏林的低温测试记录。")))
        self.decide(self.first, "claim")
        self.item._revise("柏林记录：5°C 下三次启动有一次失败。", self.item.revision)
        record = self._approve(dict(self.values, kind="conditions", revision=self.row._citation(self.item.id)["revision"]),
                               note="柏林在 5°C 复测，原判断仅适用于 22°C。")
        self.second.password = "qa-scope-only"
        self.authenticate(self.second.login, "qa-scope-only")
        path = f"/my/waveacross/research/{self.org.sudo().external_key}/trial"

        def submit(page, action, **values):
            form = page.xpath('//form[button[@value="save_revision"]]')[0]
            data = dict(form.fields)
            self.assertEqual(data["record_id"], str(record.id))
            self.assertNotIn("finding", data)
            self.assertNotIn("conditions", data)
            return html.fromstring(self.url_open(path + "/verify", data=dict(data, action=action, **values)).content)

        page = html.fromstring(self.url_open(path).content)
        self.assertIn("补充测试条件", page.text_content())
        self.assertIn("保留 v2", page.text_content())
        self.assertIn("补充测试条件：柏林在 5°C 复测", page.text_content())
        self.assertFalse(page.xpath('//button[@value="publish_revision"]'))
        saved = submit(page, "save_revision", next="同一台样机回到 22°C 后再启动三次。")
        self.assertIn("已保存", saved.text_content())
        self.assertEqual(ledger._edition(self.org.sudo(), "trial")["version"], 2)
        published = submit(saved, "publish_revision", confirm_publish="yes")
        self.assertIn("已发布 v3", published.text_content())
        self.assertIn("深圳样机连续三次启动成功", published.text_content())
        self.assertIn("同一台样机回到 22°C", published.text_content())
        self.assertIn("5°C 下三次启动有一次失败", published.text_content())
        diff, = published.xpath('//details[@id="edition-changes"]')
        self.assertIn("补充柏林的低温测试记录。", diff.text_content())
        self.assertIn("同一台样机回到 22°C", diff.text_content())
        self.assertNotIn("深圳样机连续三次启动成功", diff.text_content())
        self.assertFalse(html.fromstring(self.url_open(path + "?version=2").content).xpath('//*[@id="edition-changes"]'))
        self.assertFalse(published.xpath('//button[@value="continue_claim"]'))

        # Follow the original verifier from the desk to the new test plan.
        self.first.password = "qa-retest-only"
        self.authenticate(self.first.login, "qa-retest-only")
        member = self.members[self.first.id]
        desk = "/my/waveacross/workspace?org=" + self.org.sudo().external_key
        work = html.fromstring(self.url_open(desk).content)
        updated, = work.xpath('//a[contains(@href,"#next-test")]')
        self.assertIn("已更新至 v3", updated.text_content())
        self.assertIn("已采用你的资料", updated.text_content())
        self.assertEqual(len(work.xpath('//*[@id="contribution-inbox"]/a')), 1)
        self.assertEqual(updated.get("href"), path + "?version=3#next-test")
        latest = html.fromstring(self.url_open(updated.get("href")).content)
        move, = latest.xpath('//form[button[@value="continue_claim"]]')
        self.assertIn("22°C", latest.xpath('//dt[.="下一次验证"]/following-sibling::dd[1]')[0].text_content())
        self.assertFalse(move.xpath('//input[@name="remind"]/@checked'))
        old = html.fromstring(self.url_open(path + "?version=2").content)
        self.assertIn("查看 v3 的验证计划", old.text_content())
        self.assertFalse(old.xpath('//button[@value="submit"]'))
        fields_in = dict(move.fields, action="continue_claim", remind="day")
        checks = self.model.sudo()
        active = [("membership_id", "=", member.id), ("state", "=", "claimed")]
        self.assertEqual(checks.search(active).version, 2)
        self.assertIn("出处已变化", self.url_open(move.action, data=dict(fields_in, expected="stale")).text)
        self.assertEqual(checks.search(active).version, 2)
        result = html.fromstring(self.url_open(move.action, data=fields_in).content)
        self.assertIn("已转到 v3", result.text_content())
        self.assertEqual(checks.search(active).version, 3)
        self.assertNotIn("已更新至 v3", self.url_open(desk).text)
        reminder = self.env["waveacross.followup"].with_user(self.first)._mine(member, ["trial"])
        self.assertAlmostEqual((reminder.due - fields.Datetime.now()).total_seconds(), 86400, delta=60)
        form, = result.xpath('//form[button[@value="submit"]]')
        report = dict(form.fields, action="submit", report="同一台样机在 22°C 下复测三次全部成功。", locator="深圳试验台 / R3")
        self.assertIn("待复核", self.url_open(form.action, data=report).text)
        self.authenticate(self.second.login, "qa-scope-only")
        review = html.fromstring(self.url_open(path).content)
        accept, = review.xpath('//form[button[@value="accept"]]')
        decision = dict(accept.fields, action="accept", note="已核实 R3 记录。")
        self.assertIn("已核实 R3", self.url_open(accept.action, data=decision).text)
        self.assertEqual(checks.search([("membership_id", "=", member.id), ("version", "=", 3)]).state, "accepted")
        self.assertEqual(record.state, "accepted")


@tagged("post_install", "-at_install")
class TestChannelConsent(IsolatedMatchQueue, TelegramFixture, HttpCase):
    def trust_owner(self):
        peer = new_test_user(self.env, login="wa-channel-peer", groups="base.group_portal")
        self.org.with_user(self.reviewer)._transition("delegate", "review", peer.login)
        member = self.env["waveacross.membership"].with_user(peer)._nominate(
            self.org.id, self.owner.login, "internal")
        member.with_user(self.owner)._transition("claim")
        member.with_user(peer)._transition("business")
        member.with_user(self.reviewer)._transition("security")
        member.with_user(self.owner)._transition("accept", policy=POLICY_VERSION)
        with patch.object(fields.Datetime, "now", return_value=member.sudo().review_after + timedelta(seconds=1)):
            member.with_user(self.reviewer)._transition("promote", reason="QA")

    def test_pi_relevance_before_model_selection(self):
        rows = [dict(topic=str(i), title=title, finding=title+"结论", conditions="") for i, title in
                enumerate(["甲组实测", "客户访谈", "电池寿命"])]
        self.assertIsNone(map_agent.resolve(self.org, "天气如何", rows, False))
        self.assertIsNone(map_agent.resolve(self.org, "比较甲组实测和电池寿命", rows, False))
        with patch("waveacross_runtime.inference.related_topic", return_value=None):
            self.assertIsNone(map_agent.resolve(self.org, "最近有哪几条地铁", rows, True))
        self.assertEqual(map_agent.resolve(self.org, "电池寿命的结论", rows, False), rows[2])
        self.assertEqual(map_agent.named_topics("Explain the trial", [{"title": "AI"}, {"title": "Trial"}]),
                         [{"title": "Trial"}])
        with patch("waveacross_runtime.inference.related_topic", return_value=1):
            self.assertEqual(map_agent.resolve(self.org, "怎么付费", rows, True), rows[1])

    def test_pi_search_progress_rechecks_the_directory_before_continuing(self):
        self.trust_owner()
        self.authenticate(self.owner.login, "qa-source-only")
        params = self.env["ir.config_parameter"]
        params.set_str("waveacross.summary_model", "fixture")
        params.set_bool("waveacross.topic_matching", True)
        org = self.org.external_key
        doc = html.fromstring(self.url_open("/my/waveacross/map?org=" + org).content)
        token = doc.get_element_by_id("governed-atlas").get("data-csrf")
        rows = [dict(topic=f"trial{i}", version=1, title=f"Plan {i}", finding="private", conditions="lab")
                for i in range(61)]

        def lookup():
            response = self.url_open(f"/my/waveacross/map/{org}/pi/resolve", data={
                "question": "How long?", "csrf_token": token, "progress": "1",
            })
            self.assertEqual(response.status_code, 200)
            self.assertIn("application/x-ndjson", response.headers["Content-Type"])
            self.assertNotIn("private", response.text)
            return [json.loads(line) for line in response.text.splitlines()]

        first = {"embeddings": [[1]] + [[0.1]] * 30}
        last = {"embeddings": [[1], [0.95]]}
        with patch.object(map_agent, "candidates", return_value=rows), patch(
            "waveacross_runtime.inference._embedding_revision", return_value="ok-test"
        ), patch("waveacross_runtime.inference._ollama", side_effect=[first, first, last]):
            events = lookup()
        self.assertEqual(events[:-1], [{"done": 30, "total": 61}, {"done": 60, "total": 61}])
        self.assertTrue(events[-1]["key"].startswith("trial60."))
        # The middle batch arrives after an edition has been withdrawn.
        with patch.object(map_agent, "candidates", side_effect=[rows, rows, rows[:-1]]), patch(
            "waveacross_runtime.inference._embedding_revision", return_value="changed-test"
        ), patch("waveacross_runtime.inference._ollama", side_effect=[first, first]) as model:
            self.assertEqual(lookup(), [{"done": 30, "total": 61}, {"state": "unavailable"}])
            self.assertEqual(model.call_count, 2)
        with patch.object(map_agent, "candidates", return_value=rows), patch(
            "waveacross_runtime.inference._embedding_revision", return_value="timeout-test"
        ), patch("waveacross_runtime.inference._ollama", side_effect=[first, TimeoutError()]):
            self.assertEqual(lookup(), [{"done": 30, "total": 61}, {"state": "timeout"}])

    def test_personal_pi_per_organization(self):
        self.trust_owner()
        self.authenticate(self.owner.login, "qa-source-only")
        org = self.org.external_key
        settings = self.env["ir.config_parameter"].sudo()
        settings.set_str("waveacross.summary_model", "")
        policy = "waveacross.pi_deepseek." + org
        page = "/my/waveacross/map?org=" + org
        doc = html.fromstring(self.url_open(page).content)
        self.assertFalse(doc.xpath('//*[@id="atlas-model"]'))
        token = doc.get_element_by_id("governed-atlas").get("data-csrf")
        row = dict(topic="trial", version=2, title="Private title", finding="Private finding", conditions="Lab")
        self.patch(map_agent, "candidates", lambda *args: [dict(row)])
        self.patch(portal, "published", lambda *args: dict(row))
        self.patch(map_agent, "linked_event", lambda *args: True)

        def ask(action, credential="", **values):
            headers = {"X-WaveAcross-Model-Key": credential} if credential else {}
            return self.url_open(f"/my/waveacross/map/{org}/pi/{action}", headers=headers,
                                 data={"csrf_token": token, "provider": "deepseek", **values})

        question = dict(question="Private title")
        self.assertEqual(ask("resolve", **question).status_code, 409)
        settings.set_bool(policy, True)
        doc = html.fromstring(self.url_open(page).content)
        self.assertEqual(len(doc.xpath('//*[@id="atlas-model"]')), 1)
        self.assertEqual(ask("resolve", provider="other", **question).status_code, 409)
        self.assertEqual(ask("resolve", provider="", **question).status_code, 409)
        key = ask("resolve", **question).json()["key"]
        path = f"/my/waveacross/map/{org}/evidence?target=trial&version=2&event=call/71"
        self.assertNotIn("key", self.url_open(path).json())
        self.assertEqual(self.url_open(path + "&provider=deepseek").json()["key"], key)
        self.assertEqual(ask("read", key=key, tool="read_finding").json()["finding"], "Private finding")
        settings.set_str("waveacross.summary_model", "fixture")
        self.assertEqual(ask("read", key=key, provider="", tool="read_finding").status_code, 409)
        params = dict(key=key, prompts=json.dumps(["Earlier question", "Next?"]))
        test_value = "example-credential"
        with patch.object(map_agent, "HTTPSConnection") as connect:
            self.assertEqual(ask("stream", **params).status_code, 422)
            connect.assert_not_called()
            upstream = connect.return_value.getresponse.return_value
            upstream.status = 200
            upstream.headers.get_content_type.return_value = "text/event-stream"
            upstream.__iter__.return_value = [b"data: [DONE]\n\n"]
            result = ask("stream", test_value, **params)
            self.assertEqual(result.content, b"data: [DONE]\n\n")
            connect.assert_called_once_with("api.deepseek.com", timeout=45)
            verb, path_sent, body, headers = connect.return_value.request.call_args.args
            self.assertEqual((verb, path_sent), ("POST", "/chat/completions"))
            self.assertEqual(headers["Authorization"], "Bearer " + test_value)
            payload = json.loads(body)
            self.assertEqual(payload["model"], "deepseek-flash")
            self.assertEqual(payload["messages"][-1], {"role":"user", "content":"Next?"})
            for hidden in ("Earlier question", "Private title", "Private finding", test_value, key):
                self.assertNotIn(hidden, body.decode())
            for status, expected in [(401, 422), (429, 429), (302, 503)]:
                upstream.status = status
                self.assertEqual(ask("stream", test_value, **params).status_code, expected)
            connect.reset_mock()
            settings.set_bool(policy, False)
            self.assertEqual(ask("stream", test_value, **params).status_code, 409)
            self.assertEqual(ask("read", key=key, tool="read_finding").status_code, 409)
            self.assertEqual(self.url_open(path + "&provider=deepseek").status_code, 409)
            connect.assert_not_called()

    def test_map_evidence_without_inference(self):
        self.trust_owner()
        self.authenticate(self.owner.login, "qa-source-only")
        self.env["ir.config_parameter"].sudo().search([("key", "=", "waveacross.summary_model")]).unlink()
        org = self.org.external_key
        row = dict(topic="trial", version=2, title="Trial", finding="Published", private="do not show", evidence=[
            dict(excerpt="Visible", name="Log"), dict(excerpt="Hidden", share_status="withheld")])
        self.patch(portal, "published", lambda *args: dict(row))
        path = f"/my/waveacross/map/{org}/evidence?target=trial&version=2&event=source/71/3"
        with patch.object(map_agent, "linked_event", return_value=True) as linked:
            response = self.url_open(path)
            self.assertEqual(response.status_code, 200)
            self.assertIn("no-store", response.headers["Cache-Control"])
            self.assertEqual(linked.call_args.args[1:], ("trial", 2, "source/71/3"))
            self.assertEqual(set(response.json()), {"record"})
            record = response.json()["record"]
            self.assertEqual(record["finding"], "Published")
            self.assertTrue(record["needs_review"])
            self.assertEqual([s["excerpt"] for s in record["sources"]], ["Visible"])
            self.assertNotIn("private", record)
            self.assertEqual(self.url_open(path.replace("version=2", "version=1")).status_code, 409)
            self.assertEqual(self.url_open(path.split("&event")[0]).status_code, 400)
            self.assertEqual(self.url_open(path.replace(f"/{org}/", "/other/")).status_code, 404)
            linked.return_value = False
            self.assertEqual(self.url_open(path).status_code, 409)

    def test_pi_tool_rechecks_access_and_version(self):
        self.trust_owner()
        self.authenticate(self.owner.login, "qa-source-only")
        self.env["ir.config_parameter"].set_str("waveacross.summary_model", "fixture")
        org = self.org.external_key
        doc = html.fromstring(self.url_open("/my/waveacross/map?org=" + org).content)
        token = doc.get_element_by_id("governed-atlas").get("data-csrf")
        row = dict(topic="trial", version=2, title="Trial", finding="Result A", conditions="Test")
        other = dict(topic="next", version=1, title="研究 B", finding="Result B", conditions="Lab")
        self.patch(map_agent, "candidates", lambda *args: [dict(row), dict(other)])
        self.patch(portal, "published", lambda *args: dict(row))

        def ask(action, scope=org, **data):
            return self.url_open(f"/my/waveacross/map/{scope}/pi/{action}", data={"csrf_token":token, **data})

        selected = ask("resolve", question="Trial")
        self.assertEqual(selected.status_code, 200)
        self.assertNotIn("Result A", selected.text)
        key = selected.json()["key"]
        self.assertEqual(ask("resolve").status_code, 400)
        self.assertEqual(ask("resolve", question="Trial", event="call/71").status_code, 400)
        path = f"/my/waveacross/map/{org}/evidence?target=trial&version=2&event=call/71"
        with patch.object(map_agent, "linked_event", return_value=True) as linked:
            preview = self.url_open(path).json()
            self.assertEqual(preview["key"], key)
            self.assertEqual(preview["record"]["finding"], "Result A")
            self.assertEqual(linked.call_args.args[1:], ("trial", 2, "call/71"))
            linked.return_value = False
            self.assertEqual(self.url_open(path).status_code, 409)
            self.assertEqual(ask("read", event="call/71", key=key, tool="read_evidence").status_code, 409)
        with patch("waveacross_runtime.inference.related_topic", side_effect=AssertionError("unexpected model lookup")):
            self.assertEqual(ask("resolve", key=key, question="依据呢？").json(), {"key": key})
            self.assertEqual(ask("resolve", key=key, question="继续问 trial").json(), {"key": key})
            switched = ask("resolve", key=key, question="改看研究 Ｂ，依据呢？")
            self.assertTrue(switched.json()["key"].startswith("next."))
            self.assertNotIn("Result B", switched.text)
            multiple = ask("resolve", key=key, question="Trial 和研究 B 的判断分别是什么？")
            self.assertEqual(multiple.json(), {"key": None, "choices": [
                {"topic": "trial", "version": 2}, {"topic": "next", "version": 1}]})
        row.update(next="Bring a sample", private="unpublished", evidence=[
            dict(excerpt="Visible", name="Log", locator="L1", private="private"),
            dict(excerpt="Hidden", source_status="denied"), dict(excerpt="Old", share_status="withheld")])
        shown = ask("read", tool="read_evidence", key=key).json()
        self.assertTrue(shown["needs_review"])
        self.assertEqual(shown["sources"], [dict(name="Log", locator="L1", excerpt="Visible")])
        self.assertNotIn("sources", ask("read", tool="read_finding", key=key).json())
        self.assertEqual(ask("read", tool="read_finding", include_sources="1", key=key).json(), shown)
        row["evidence"][0]["share_status"] = "withheld"
        self.assertEqual(ask("read", tool="read_finding", include_sources="1", key=key).json()["sources"], [])
        self.assertEqual(ask("read", tool="read_finding", key=key).json()["next"], "Bring a sample")
        # History is not proof for this version, including after asking for a private reminder.
        row["evidence"] = [dict(excerpt="Old plan", from_version=1, source_status="observed", href="/earlier")]
        self.assertTrue(ask("read", tool="read_finding", key=key).json()["needs_review"])
        self.assertTrue(ask("read", tool="read_reminder", include_sources="1", key=key).json()["needs_review"])
        row["evidence"].append(dict(excerpt="Updated record", source_status="observed"))
        self.assertFalse(ask("read", tool="read_evidence", key=key).json()["needs_review"])
        self.assertEqual(ask("read", tool="write", key=key).status_code, 400)
        self.assertIn("read_reminder", selected.json()["tools"])
        self.assertIn("read_contacts", selected.json()["tools"])
        member = self.env["waveacross.membership"].search([
            ("organization_id", "=", self.org.id), ("user_id", "=", self.owner.id)])
        contacts = self.env["waveacross.contact"].with_user(self.owner)
        self.assertEqual(ask("read", tool="read_contacts", key=key, action_hint="open").json()["contact"], {})
        self.assertFalse(contacts._visible(member))
        contacts._respond(member, dict(topic="trial", version=2, current_version=2), "open")
        self.assertEqual(ask("read", tool="read_contacts", key=key).json()["contact"], {"mine": 1})
        self.assertNotIn("contact", ask("read", tool="read_finding", key=key).json())
        self.assertEqual(ask("read", scope="other", tool="read_contacts", key=key).status_code, 404)
        reminders = self.env["waveacross.followup"].with_user(self.owner)
        reminders._set(member, "other-topic", "day")
        empty = ask("read", tool="read_reminder", key=key, action_hint="day").json()
        self.assertIsNone(empty["followup"])
        self.assertFalse(empty["excerpts"])
        self.assertFalse(reminders._mine(member, ["trial"]))
        reminders._set(member, "trial", "hour")
        due = reminders._mine(member, ["trial"])._display()
        mine = ask("read", tool="read_reminder", key=key, member_id=0, delay="clear").json()
        self.assertEqual(mine["followup"], due)
        mixed = ask("read", tool="read_reminder", key=key, include_contacts="1").json()
        self.assertEqual(mixed, dict(mine, contact={"mine": 1}))
        # Expanding a finding keeps its references without opting into the
        # source projection or the other personal field.
        finding = ask("read", tool="read_finding", key=key).json()
        for tool, extra in (("read_contacts", {"contact": {"mine": 1}}), ("read_reminder", {"followup": due})):
            expanded = ask("read", tool=tool, key=key, include_finding="1").json()
            self.assertEqual(expanded, {**finding, **extra})
        self.assertEqual(reminders._mine(member, ["trial"])._display(), due)
        self.assertNotIn("followup", ask("read", tool="read_finding", key=key).json())
        self.assertEqual(ask("read", scope="other", tool="read_reminder", key=key).status_code, 404)
        for prompts in ("[]", "{}", "[1]", "not-json", '[""]'):
            self.assertEqual(ask("stream", key=key, prompts=prompts).status_code, 400)
        with patch.object(map_agent, "HTTPConnection") as stalled:
            stalled.return_value.getresponse.side_effect = TimeoutError()
            result = ask("stream", key=key, prompts='["Trial"]')
            self.assertEqual(result.status_code, 504)
            self.assertEqual(result.json(), {"state": "timeout"})
            stalled.return_value.close.assert_called_once()
        with patch.object(map_agent, "HTTPConnection") as connect:
            upstream = connect.return_value.getresponse.return_value
            upstream.status = 200
            upstream.headers.get_content_type.return_value = "text/event-stream"
            upstream.__iter__.return_value = [b"data: [DONE]\n\n"]
            result = ask("stream", key=key, prompts='["Trial", "Next?"]', model="wrong", tools="write")
            self.assertEqual(result.content, b"data: [DONE]\n\n")
            connect.assert_called_once_with("summary", 11434, timeout=35)
            body = connect.return_value.request.call_args.args[2].decode()
            self.assertIn("Next?", body)
            for hidden in ("private", "Result A", "wrong", "write", "Bring a sample", due["at"], due["when"]):
                self.assertNotIn(hidden, body)
        self.assertEqual(ask("read", scope="other", key=key).status_code, 404)
        row.update(version=3, finding="Result B")
        self.assertEqual(ask("resolve", key=key, question="Trial 的依据").status_code, 409)
        self.assertEqual(ask("read", tool="read_finding", key=key).status_code, 409)
        self.assertEqual(ask("read", tool="read_reminder", key=key).status_code, 409)
        self.assertEqual(ask("read", tool="read_contacts", key=key).status_code, 409)

        self.assertEqual(ask("stream", key=key, prompts='["Next?"]').status_code, 409)

        def change_while_waiting(org, question, rows, *args):
            row["version"] += 1
            return rows[0]
        with patch.object(map_agent, "resolve", side_effect=change_while_waiting):
            self.assertEqual(ask("resolve", question="Trial").status_code, 409)
        def leave_during_inference(org, question, rows, *args):
            member.with_user(self.reviewer)._transition("revoke", reason="QA")
            return rows[0]

        with patch.object(map_agent, "resolve", side_effect=leave_during_inference):
            self.assertEqual(ask("resolve", question="Trial").status_code, 404)
        # HttpCase rolls back the change made inside the rejected request.
        # Revoke as the reviewer outside it, then test the independent tool request.
        member.invalidate_recordset()
        member.with_user(self.reviewer)._transition("revoke", reason="QA")
        self.assertEqual(ask("read", tool="read_finding", key=key).status_code, 404)
        self.assertEqual(ask("read", tool="read_reminder", key=key).status_code, 404)
        self.assertEqual(ask("read", tool="read_contacts", key=key).status_code, 404)

    def test_manual_matching_uses_all_pages_and_holds_ambiguous_messages(self):
        self.trust_owner()
        row = self.pair()
        row._approve()
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        row._set_matching(True, True)
        ledger = self.env["waveacross.publication"].sudo()
        ledger.create([{
            "organization_id": self.org.id, "current": True, "withdrawn": False, "topic": f"test{i:02d}",
            "version": 1, "published_at": "2026-03-01T00:00:00Z",
            "payload": {"title": f"Topic {i}", "finding": "QA", "conditions": "UTC", "next": "test"},
        } for i in range(31)])
        self.authenticate(self.owner.login, "qa-source-only")
        self.push("Topic 30 now starts at 10:45")
        self.model._poll_telegram()
        item = self.messages.search(self.message_domain).ensure_one()
        path = f"/my/waveacross/sources/cite/{item.id}"

        def match(after=""):
            doc = html.fromstring(self.url_open(path + after).content)
            form, = doc.xpath('//form[.//button[contains(., "用本地 AI 匹配组织议题")]]')
            data = {n.get("name"): n.get("value") for n in form.xpath(".//input")}
            response = self.url_open(path + after, data=data)
            self.assertEqual(response.status_code, 200)
            return html.fromstring(response.content)

        with patch("waveacross_runtime.inference.related_topic", return_value=30) as model:
            for after in ("", "?after=test29"):
                result = match(after)
                self.assertEqual(len(model.call_args.args[1]), 31)
                self.assertEqual(result.xpath("//details[@open]/summary/strong/text()"), ["Topic 30"])
                article = result.get_element_by_id("cite")
                check = self.url_open(path + after, headers={
                    "X-WaveAcross-Evidence": article.get("data-evidence-stamp"),
                    "X-WaveAcross-Extra-Topics": article.get("data-extra-topics", ""),
                })
                self.assertEqual(check.status_code, 204)
                self.assertEqual(len(result.xpath("//summary/strong[text()='Topic 30']")), 1)
                self.assertFalse(result.xpath("//select[@name='kind']/option[@selected]"))
        with patch("waveacross_runtime.inference.related_topic", return_value=0):
            result = match()
            self.assertNotIn("AI 推荐", result.text_content())
            self.assertIn("原文提及", result.text_content())
            self.messages._match_incoming()
            item.invalidate_recordset()
            self.assertFalse(item.suggested_edition_id)
        item._revise("Topic 2 and TOPIC 30: check overlap", fields.Datetime.now())
        with patch("waveacross_runtime.inference.related_topic", side_effect=AssertionError("ambiguous evidence")):
            self.messages._match_incoming()
            self.assertFalse(item.suggested_edition_id)
            result = match()
            self.assertIn("原文提到多个议题", result.text_content())
            self.assertEqual(result.xpath("//summary[span[contains(.,'原文提及')]]/strong/text()"),
                             ["Topic 2", "Topic 30"])
            self.assertFalse(result.xpath("//details[@open]"))
        item._revise("Revised overlap", fields.Datetime.now())
        def close_scores(*args, **kwargs):
            yield from ()
            return [.2] * 29 + [.60, .62]

        with patch("waveacross_runtime.inference._score_pages", side_effect=close_scores):
            result = match()
            self.assertIn("有 2 个相近议题", result.text_content())
            self.assertNotIn("AI 推荐", result.text_content())
            self.assertNotIn("原文提及", result.text_content())
            self.assertFalse(result.xpath("//details[@open]"))
            self.assertEqual(result.xpath("//summary/strong/text()")[:3], ["Topic 30", "Topic 29", "Topic 0"])
            self.assertEqual(len(result.xpath("//summary/strong/text()")), 31)
            self.assertEqual(len(result.xpath("//summary/strong[text()='Topic 29']")), 1)
            self.assertEqual(len(result.xpath("//summary/span[contains(., '适用条件 · UTC')]")), 2)
            article = result.get_element_by_id("cite")
            self.assertEqual(article.get("data-extra-topics"), "test30")
            headers = {"X-WaveAcross-Evidence": article.get("data-evidence-stamp"),
                       "X-WaveAcross-Extra-Topics": "test30"}
            self.assertEqual(self.url_open(path, headers=headers).status_code, 204)
            self.messages._match_incoming()
            item.invalidate_recordset()
            self.assertFalse(item.suggested_edition_id)
            item._revise("Updated overlap", fields.Datetime.now())
            self.assertEqual(self.url_open(path, headers=headers).status_code, 409)
        rows = portal.evidence_candidates(self.org, float("inf"))
        for lookup in (patch("waveacross_runtime.inference.related_topic", return_value=30),
                       patch("waveacross_runtime.inference._score_pages", side_effect=close_scores)):
            with lookup, patch.object(portal, "evidence_candidates", side_effect=[rows, rows[:-1]]):
                result = match()
                self.assertNotIn("AI 推荐", result.text_content())
                self.assertNotIn("相近议题", result.text_content())
                self.assertNotIn("Topic 30", result.text_content())

    def test_automatic_suggestion_across_pages_and_stop(self):
        self.trust_owner()
        self.owner.tz = "Asia/Shanghai"
        row = self.pair()
        row._approve()
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.env["waveacross.publication"].sudo().create([{
            "organization_id": self.org.id, "current": True, "withdrawn": False, "topic": f"test{i:02d}",
            "version": 1, "published_at": "2026-03-01T00:00:00Z",
            "payload": {"title": f"Topic {i}", "finding": "QA", "conditions": "室温", "next": "test"},
        } for i in range(31)])
        self.authenticate(self.owner.login, "qa-source-only")
        root = "/my/waveacross"
        path = root + "/sources?org=" + self.org.external_key
        doc = html.fromstring(self.url_open(path).content)
        button = doc.xpath('//button[@value="auto_matching"]')[0]
        data = {node.get("name"): node.get("value") for node in button.xpath('ancestor::form//input')}
        self.url_open(root + "/sources/change", data=dict(data, action="auto_matching"))
        self.push("低温复测，启动失败")
        self.model._poll_telegram()
        item = self.messages.search(self.message_domain).ensure_one()
        self.env["ir.config_parameter"].set_str("waveacross.summary_model", "fixture")
        observation = '{"kind":"measured","condition":"低温","result":"失败"}'
        with patch("waveacross_runtime.inference.related_topic", return_value=30) as model, patch(
            "waveacross_runtime.inference.structured_local_chat", return_value=observation
        ) as local:
            self.messages._match_incoming()
        self.assertEqual(len(model.call_args.args[1]), 31)
        local.assert_called_once()
        self.assertEqual(local.call_args.args[3], "低温复测，启动失败")
        self.assertIn("建议关联 · Topic 30", self.url_open(path).text)
        api = root + "/map/" + self.org.external_key + "/findings"
        self.assertEqual(self.url_open(api).json()["reviewSuggestions"], [])
        member = self.env["waveacross.membership"].search([
            ("organization_id", "=", self.org.id), ("user_id", "=", self.owner.id)], limit=1)
        self.env["waveacross.verification"].with_user(self.owner)._decide(member, "test30", 1, "claim", {})
        response = self.url_open(api)
        self.assertEqual(response.json()["reviewSuggestions"], [
            {"topic": "test30", "version": 1, "source": item.id, "edit": item.edit_number,
             "watching": False, "title": "Topic 30", "original": row._shared_quote(item)["href"], "reviewLabel": "核对条件",
             "when": (item.sent_at + timedelta(hours=8)).strftime("%Y-%m-%d %H:%M CST")}])
        self.assertNotIn(item.body, response.text)
        desk = root + "/workspace?org=" + self.org.external_key
        suggested = html.fromstring(self.url_open(desk).content).get_element_by_id("suggested-evidence")
        original = suggested.xpath(".//a/@href")[0]
        self.assertEqual(original, response.json()["reviewSuggestions"][0]["original"])
        sources = html.fromstring(self.url_open(path).content)
        self.assertEqual(sources.xpath("//a[normalize-space()='建议关联 · Topic 30']/@href"), [original])
        article = html.fromstring(self.url_open(original).content).get_element_by_id("original-message")
        self.assertEqual(article.xpath(".//blockquote//mark/text()"), ["低温复测", "启动失败"])
        self.assertEqual(article.xpath(".//blockquote")[0].text_content(), item.body)
        self.assertIn("请核对标出的原文", article.text_content())
        self.assertFalse(article.xpath(".//select/option[@selected]"))
        form, = article.xpath(".//form[input[@name='original_review']]")
        inputs = {e.get("name"): e.get("value") for e in form.xpath(".//input[@type='hidden']")}
        href, = article.xpath(".//a[normalize-space()='改选其他议题']/@href")
        self.assertEqual(href, f"{root}/sources/cite/{item.id}")
        page = html.fromstring(self.url_open(href).content)
        self.assertIn("Topic 30", page.xpath("//details[@open]")[0].text_content())
        self.assertIn("条件不同", page.text_content())
        alternatives = page.get_element_by_id("other-topics")
        self.assertIsNone(alternatives.get("open"))
        self.assertEqual(len(alternatives.xpath(".//form")), 30)
        self.assertNotIn("Topic 30", alternatives.text_content())
        self.assertIn("核对条件", suggested.text_content())
        self.assertIn("请核对标出的原文", page.text_content())
        self.assertEqual(page.xpath("//blockquote//mark/text()"), ["低温复测", "启动失败"])
        self.assertEqual(page.xpath("//blockquote/p")[0].text_content(), item.body)
        self.assertFalse(page.xpath("//select[@name='kind']/option[@selected]"))
        # Existing automatic labels must not prime the member on either surface.
        item.match_comparison = dict(item.match_comparison, hint="support")
        stamp = article.get("data-evidence-stamp")
        self.assertEqual(self.url_open(original, headers={"X-WaveAcross-Evidence": stamp}).status_code, 409)
        self.url_open(form.get("action"), data=dict(inputs, action="cite", kind="challenge"))
        self.assertFalse(self.env["waveacross.verification"].sudo().search([("source_message_id", "=", item.id)]))
        desk_text = html.fromstring(self.url_open(desk).content).get_element_by_id("suggested-evidence").text_content()
        self.assertIn("核对结果", desk_text)
        page = html.fromstring(self.url_open(href).content)
        self.assertIn("请核对测试对象是否相同", page.text_content())
        self.assertNotIn("可能支持", desk_text + page.text_content())
        self.assertIn("我的验证 · Topic 30", desk_text)
        fragment = root + "/suggestions?org=" + self.org.external_key
        self.assertIn("我的验证 · Topic 30", self.url_open(fragment).text)
        self.assertEqual(self.url_open(root + "/suggestions?org=other").status_code, 404)
        ignore = suggested.xpath(".//form")[0]
        inputs = {e.get("name"): e.get("value") for e in ignore.xpath(".//input")}
        self.url_open(ignore.get("action"), data=inputs)
        refreshed = self.url_open(api, headers={"If-None-Match": response.headers["ETag"]})
        self.assertEqual(refreshed.json()["reviewSuggestions"], [])
        self.assertNotIn(item.body, self.url_open(fragment).text)
        self.assertNotIn("suggested-evidence", self.url_open(desk).text)
        directory = self.url_open(path).text
        self.assertNotIn("建议关联 · Topic 30", directory)
        self.assertIn(item.body, directory)
        self.assertEqual(item.match_comparison["hint"], "support")
        self.assertFalse(page.xpath("//select[@name='kind']/option[@selected]"))
        self.url_open(root + "/sources/change", data=dict(data, action="disable_matching"))
        self.assertNotIn("suggested-evidence", self.url_open(desk).text)
        manual = html.fromstring(self.url_open(href).content)
        self.assertNotIn("AI 推荐", manual.text_content())
        self.assertFalse(manual.xpath("//blockquote//mark|//details[@id='other-topics']"))
        self.assertEqual(len(manual.xpath("//select[@name='kind']")), 30)

    def test_original_quantity_and_approved_finding_are_shown_together(self):
        self.trust_owner()
        row = self.pair()
        row._approve()
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.env["ir.config_parameter"].set_str("waveacross.summary_model", "fixture")
        row._set_matching(True, True)
        finding = "B07 续航至少 8 小时。"
        self.env["waveacross.publication"].sudo().create({
            "organization_id": self.org.id, "current": True, "withdrawn": False, "topic": "battery",
            "version": 1, "published_at": "2026-03-01T00:00:00Z",
            "payload": {"title": "电池续航复测", "finding": finding, "conditions": "25°C", "next": "复测"},
        })
        text = "B07 在 25°C 复测，电池只能维持 7.5 小时。"
        self.push(text)
        self.model._poll_telegram()
        with patch("waveacross_runtime.inference.related_topic", return_value=0), patch("waveacross_runtime.inference.structured_local_chat", side_effect=[
            '{"kind":"measured","condition":"25°C","result":"7.5小时"}',
            '{"subject":"same","outcome":"support"}',
        ]):
            self.messages._match_incoming()
        self.authenticate(self.owner.login, "qa-source-only")
        desk = "/my/waveacross/workspace?org=" + self.org.external_key
        section = html.fromstring(self.url_open(desk).content).get_element_by_id("suggested-evidence")
        self.assertIn("核对数值", section.text_content())
        self.assertIn(finding, section.text_content())
        self.assertIn(text, section.text_content())
        href = section.xpath(".//a/@href")[0]
        page = html.fromstring(self.url_open(href).content)
        self.assertIn("两处数值不同", page.text_content())
        self.assertEqual(page.xpath("//blockquote")[0].text_content(), text)
        self.assertEqual(page.xpath("//blockquote//mark/text()"), ["B07 在 25°C 复测", "电池只能维持 7.5 小时"])
        self.assertFalse(page.xpath("//select[@name='kind']/option[@selected]"))
        item = self.messages.search(self.message_domain).ensure_one()
        self.assertEqual(item.match_comparison["hint"], "review")
        cite = f"/my/waveacross/sources/cite/{item.id}"
        before = html.fromstring(self.url_open(cite).content).get_element_by_id("cite")
        self.assertIn("AI 推荐", before.text_content())
        ignore, = section.xpath('.//form[@action="/my/waveacross/suggestions/ignore"]')
        inputs = {i.get("name"): i.get("value") for i in ignore.xpath(".//input")}
        self.url_open(ignore.get("action"), data=inputs)
        self.assertNotIn("建议关联 · 电池续航复测", self.url_open("/my/waveacross/sources?org=" + self.org.external_key).text)
        self.assertEqual(self.url_open(cite, headers={"X-WaveAcross-Evidence": before.get("data-evidence-stamp")}).status_code, 409)
        manual = html.fromstring(self.url_open(cite).content).get_element_by_id("cite")
        self.assertNotIn("AI 推荐", manual.text_content())
        self.assertIn("电池续航复测", manual.text_content())
        self.assertIn(text, self.url_open(href).text)
        item._revise("已更正", fields.Datetime.now())
        self.assertNotIn("suggested-evidence", self.url_open(desk).text)
        self.assertNotIn("7.5 小时", self.url_open(href).text)

    def test_cite_message_from_older_page(self):
        self.trust_owner()
        row = self.pair()
        row._approve()
        self.push("Original text")
        for i in range(31):
            self.push(str(i))
        self.model._poll_telegram()
        item = self.messages.search([("source_id", "=", row.id), ("body", "=", "Original text")])
        path = f"/my/waveacross/sources/cite/{item.id}"
        self.authenticate(self.owner.login, "qa-source-only")
        self.env["ir.config_parameter"].set_bool("waveacross.topic_matching", True)
        self.patch(portal, "cards", lambda *a: {"items": [
            {"topic": str(i), "version": 1, "finding": "QA", "title": "test", "href": "/"} for i in range(2)
        ], "next": None})
        page = self.url_open(path)
        self.assertEqual(page.status_code, 200)
        self.assertNotIn("用本地 AI 匹配", page.text)
        doc = html.fromstring(page.content)
        self.assertEqual(doc.xpath('//input[@name="source"]/@value')[0], str(row.id))
        self.assertFalse(doc.xpath('//input[@name="call"]'))
        href = doc.xpath('//*[@id="cite"]/a/@href')[0]
        original = html.fromstring(self.url_open(href).content)
        self.assertIn("Original text", original.get_element_by_id(f"message-{item.id}").text_content())
        token = doc.xpath('//input[@name="csrf_token"]/@value')[0]
        def change(action):
            return self.url_open("/my/waveacross/sources/change", data={
                "csrf_token": token, "org": self.org.external_key, "source": row.id, "action": action,
            })
        change("allow_matching")
        self.assertIn("用本地 AI 匹配", self.url_open(path).text)
        change("disable_matching")
        self.assertNotIn("用本地 AI 匹配", self.url_open(path).text)
        change("disconnect")
        self.assertEqual(self.url_open(path).status_code, 404)

    def test_share_and_withdraw(self):
        self.trust_owner()
        row = self.pair()
        row._approve()
        self.authenticate(self.owner.login, "qa-source-only")
        path = "/my/waveacross/sources"
        org = self.org.external_key
        url = f"/my/waveacross/map/{org}/messages"
        records = html.fromstring(self.url_open(f"{path}?org={org}").content).get_element_by_id("shared-records")
        check = records.get("data-evidence-url")
        headers = {"X-WaveAcross-Evidence": records.get("data-evidence-stamp")}
        self.assertEqual(self.url_open(check, headers=headers).status_code, 204)
        mid = self.push("First group text")
        self.model._poll_telegram()
        fragment = self.url_open(check, headers=headers)
        self.assertEqual(fragment.status_code, 200)
        records = html.fromstring(fragment.content)
        self.assertEqual(records.get("id"), "shared-records")
        self.assertIn("First group text", records.text_content())
        original, = records.xpath(".//article/a/@href")
        self.assertIn("?original=", original)
        quote = html.fromstring(self.url_open(original).content).get_element_by_id("original-message")
        self.assertIn("First group text", quote.text_content())
        self.assertIn("关联议题", quote.text_content())
        self.assertEqual(self.url_open(records.get("data-evidence-url"), headers={
            "X-WaveAcross-Evidence": records.get("data-evidence-stamp")}).status_code, 204)
        response = self.url_open(url).json()
        item, = response["items"]
        self.assertEqual(item["body"], "First group text")
        self.assertEqual(self.url_open(url + "?until=0").json()["items"], [])
        self.assertEqual(self.url_open(url + "?after=" + str(item["id"])).json()["items"], [])
        page = self.url_open(path + "?org=" + org)
        token = html.fromstring(page.content).xpath('//input[@name="csrf_token"]/@value')[0]
        self.assertIn(item["body"], page.text)
        page = self.url_open(path + "/change", data={"csrf_token": token, "org": org, "action": "withdraw",
                                                   "source": row.id, "message": item["id"]})
        self.assertEqual(page.status_code, 200)
        self.assertNotIn(item["body"], page.text)
        self.assertEqual(self.url_open(original).status_code, 404)
        self.push("Updated", edited=True, message_id=mid, edit_date=self.sent + 4)
        self.model._poll_telegram()
        updated = self.url_open(url).json()
        self.assertNotEqual(response["revision"], updated["revision"])
        self.assertFalse(updated["items"])
        self.assertFalse(self.messages.browse(item["id"]).body)

    def test_approval_in_portal(self):
        self.authenticate(self.owner.login, "qa-source-only")
        path = "/my/waveacross/sources"
        org = self.org.external_key
        page = self.url_open(path + "?org=" + org)
        token = html.fromstring(page.content).xpath('//input[@name="csrf_token"]/@value')[0]

        def change(action, source=""):
            page = self.url_open(path + "/change", data={"csrf_token": token, "org": org,
                                                        "action": action, "source": str(source)})
            self.assertEqual(page.status_code, 200)
            self.assertNotIn(telegram.configured_token(), page.text)
            return page

        waiting = change("begin")
        url = html.fromstring(waiting.content).xpath('//*[@id="wa-choose-group"]/@href')[0]
        self.assertTrue(url.startswith("https://t.me/qa_bot?startgroup="))
        row = self.model._current(self.org)
        status = f"{path}/status?org={org}&source={row.id}"
        self.assertTrue(self.url_open(status).json()["waiting"])
        self.push("/start@qa_bot " + url.split("=")[1])
        self.model._poll_telegram()
        self.assertFalse(self.url_open(status).json()["waiting"])
        self.assertIn("隐私模式", self.url_open(path + "?org=" + org).text)
        self.assertIn("确认断开", change("approve", row.id).text)
        self.assertNotIn("确认断开", change("disconnect", row.id).text)
        self.assertFalse(self.model._current(self.org))
