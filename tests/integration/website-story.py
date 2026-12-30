"""Replay the two public translations on the isolated portal. Export no database content."""
import json
from pathlib import Path

if "env" not in globals():
    root = Path(__file__).resolve().parents[2]
    fixtures = {lang: json.loads((root / f"docs/site/{lang}.json").read_text(encoding="utf8"))
                for lang in ("en", "zh-CN")}
    print("fixtures =", ascii(fixtures))
    print(Path(__file__).read_text(encoding="utf8").split("\n# Odoo shell payload\n")[1])
    raise SystemExit

# Odoo shell payload
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

from odoo import fields
from odoo.tests.common import new_test_user
from odoo.addons.waveacross_governance.models.governance import POLICY_VERSION
from odoo.addons.waveacross_workspace import map_agent, sources, tencent


def run_case(env, sample, lang):
    def account(role, groups="base.group_portal"):
        return new_test_user(env, login=f"site-{lang}-{role}", groups=groups, context={"no_reset_password": True})

    owner = account("owner")
    admin = account("admin", "waveacross_governance.group_platform_reviewer")
    org = env["waveacross.organization"].with_user(owner).create({"name": "Site QA", "proof": "QA"}).sudo()
    org.with_user(admin)._transition("approve", "QA")

    def trust(user):
        m = env["waveacross.membership"].with_user(owner)._nominate(org.id, user.login, "internal")
        m.with_user(user)._transition("claim")
        m.with_user(org.business_reviewer_id)._transition("business")
        m.with_user(admin)._transition("security")
        m.with_user(user)._transition("accept", policy=POLICY_VERSION)
        with patch.object(fields.Datetime, "now", return_value=m.review_after + timedelta(seconds=1)):
            m.with_user(admin)._transition("promote", reason="QA time")
        return m.sudo()

    author, reviewer, reader = [account(r) for r in ("author", "reviewer", "reader")]
    author.sudo().name = sample["person"]
    a, b, c = [trust(user) for user in (author, reviewer, reader)]
    org.with_user(admin)._transition("delegate", "QA review", reviewer.login)
    params = env["ir.config_parameter"].sudo()
    params.set_str("waveacross.summary_model", "fixture")
    params.set_bool("waveacross.call_recaps", True)
    model = env["waveacross.source"].with_user(author)
    model._connect_meetings(a, "1" * 48)
    source = model._personal_meetings(a)
    row = dict(id="file_a", title=sample["topic"], at="2026-06-12T10:00:00+08:00", pending=False)
    body = sample["line1"]
    item = source._share_minutes(a, row, body, recap=True)
    with patch("waveacross_runtime.inference.structured_local_chat", return_value='{"points":["1"]}'):
        item._generate_recording_cards()
    ledger = env["waveacross.publication"].with_user(reviewer)
    proposal = ledger._proposal(b, item=item)
    assert proposal, (lang, item.card_state, org.native_editions, bool(item._shared_card()))
    values = dict(proposal, **proposal["defaults"], confirm_publish="yes")
    values.update(finding=sample["old"], conditions=sample["condition"], next=sample["next"])
    topic = ledger._first(b, values)
    data = env["waveacross.publication"]._edition(org, topic)
    assert data["version"] == 1 and data["finding"] == sample["old"]
    assert data["evidence"][0]["excerpt"] == sample["line1"]
    group = env["waveacross.source"].create(dict(
        organization_id=org.id, operator_id=owner.id, account="9968", username="qa_bot",
        state="active", channel="-99068", name=sample["hawaii"],
        approved_by="12345", since=datetime(2026, 6, 12)))
    bot = MagicMock(bot=group.account)
    bot.authorized.return_value = True
    checks = env["waveacross.verification"]
    reviews = checks.with_user(reviewer)

    def cite(day, text, kind):
        # Log the handoff half an hour after the final exposure. Both the UTC
        # story and the UTC+8 member map should show the same observing day.
        stamp = datetime(2026, 6, day, 15, 30)
        # Exercise the production map cursor and duplicate delivery, not just the citation ORM.
        event = {"message": {"chat": {"type": "supergroup", "id": int(group.channel)},
                             "message_id": day, "text": text, "date": int(stamp.replace(tzinfo=timezone.utc).timestamp())}}
        group._ingest(bot, [event, event])
        bot.authorized.assert_called_with(group.channel, group.approved_by)
        messages = env["waveacross.source.message"]
        msg = messages.search(messages._shared_domain(group) + [("external_id", "=", str(day))]).ensure_one()
        assert msg.id == group.last_message and msg.sent_at == stamp and msg.edit_number == 0
        assert (msg.sent_at + timedelta(hours=8)).date() == stamp.date()
        rev = group._citation(msg.id)["revision"]
        checks.with_user(author)._decide(a, topic, 1, "cite", dict(
            source=group.id, kind=kind, message=msg.id, revision=rev))
        ref = reviews._to_review(b).ensure_one()
        reviews._decide(b, topic, 1, "accept", dict(
            record_id=ref.id, category=ref.report, revision=rev, note=sample["compare" if day == 13 else "reason"]))
        assert ref._live_quote()["text"] == text
        return ref

    checks.with_user(reader)._decide(c, topic, 1, "claim", {})
    drafts = env["waveacross.revision.draft"].with_user(reviewer)
    extra = cite(13, sample["line2"], "conditions")
    addendum = drafts._prepare(b, data, reviews._for_version(b, topic, 1))[extra.id]
    assert addendum["scope"] and not addendum["saved"]
    assert {field for field, *_ in addendum["sections"]} == {"next", "change"}
    assert sample["compare"] in addendum["suggestion"]["change"]
    def alerts():
        row = {"topic": topic, "version": 1}
        offers = env["waveacross.contact"].with_user(reader)._summaries(c, [row])
        checks.with_user(reader)._map_origins(c, [row], offers=offers)
        return row

    initial = alerts()
    assert not initial.get("challenges")
    assert initial["comparisons"] == [dict(report=extra.id, source=extra.source_message_id.id, edit=0)]
    assert env["waveacross.publication"]._edition(org, topic) == data
    contacts = env["waveacross.contact"]
    contacts.with_user(author)._respond(a, data, "open")
    offer = contacts.with_user(reader)._for_topic(c, topic, 1)[2].ensure_one()
    assert offer.member_id.user_id.name == sample["person"]
    assert alerts()["comparisons"][0]["canDiscuss"]
    assert not contacts.with_user(author)._visible(a, inbox=True)
    contacts.with_user(reader)._respond(c, data, "invite", offer.id, challenge=dict(
        record_id=extra.id, revision=extra.source_revision, category=extra.report, role="contributor"))
    assert not alerts().get("comparisons")
    invite = contacts.with_user(author)._visible(a, inbox=True).ensure_one()
    contacts.with_user(author)._respond(a, data, "accept", invite.id)
    assert invite.state == "accepted"
    reminders = env["waveacross.followup"].with_user(reader)
    now = fields.Datetime.now()
    reminders._set(c, topic, "day")
    assert abs((reminders._mine(c, [topic]).due - now).total_seconds() - 86400) < 5
    ref = cite(14, sample["line3"], "context")
    assert not alerts().get("challenges")
    reports = reviews._for_version(b, topic, 1)
    draft = drafts._prepare(b, data, reports)[ref.id]
    edits = {key: text for key, _, _, text in draft["sections"]}
    assert not edits["finding"] and edits["change"] == sample["reason"]
    edits.update(finding=sample["fresh"], next=sample["nextAfter"], record_id=ref.id, expected=draft["token"])
    drafts._save(b, data, edits)
    edits.update(expected=drafts._prepare(b, data, reports)[ref.id]["token"], confirm_publish="yes")
    assert drafts._publish(b, data, edits) == 2
    current = env["waveacross.publication"]._edition(org, topic)
    assert current["finding"] == sample["fresh"]
    assert current["next"] == sample["nextAfter"] and current["change"] == sample["reason"]
    assert [e["excerpt"] for e in current["evidence"]] == [sample["line3"], sample["line1"]]
    assert env["waveacross.publication"]._edition(org, topic, 1)["finding"] == sample["old"]
    # The public snapshots show a real read_evidence result. Check the tool
    # projection independently of the local model used to select that tool.
    evidence = map_agent.tool_result(c, current, limit=6)["excerpts"]
    assert [entry["text"] for entry in evidence] == [sample["line3"], sample["line1"]]
    assert all(entry["href"] for entry in evidence)
    for person in (a, b, c):
        item = {"topic": topic, "version": 2}
        checks.with_user(person.user_id)._map_origins(person, [item])
        assert bool(item.get("contribution")) == (person == a)
    assert not ledger._contributions(b)
    personal = ledger.with_user(author)
    assert personal._contributions(a).citation_id == ref
    print(lang, "verified meeting, conditions, invitation, 24h reminder, supplemental log, private receipt, v1/v2 and both citations")


for lang, sample in fixtures.items():
    try:
        with patch.object(sources, "configured_token", return_value="9968:" + "x"*28), patch.object(
                tencent, "profile", return_value=MagicMock()):
            run_case(env, sample, lang)
    finally:
        env.cr.rollback()
