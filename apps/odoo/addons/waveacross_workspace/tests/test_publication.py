from datetime import timedelta

from odoo import fields
from odoo.tests import HttpCase, tagged
from odoo.exceptions import AccessError, UserError, ValidationError

from .test_verification import TrustedMembers


class TestPublicationImport(TrustedMembers):
    def setUp(self):
        super().setUp()
        self.ledger = self.env["waveacross.publication"]
        self.row = dict(org=self.org.sudo().external_key, topic="battery", version=2, current=True,
                        published_at="2026-08-01T09:33:21.987654+00:00", withdrawn=False,
                        payload=dict(title="Temperature", finding="Repeat", conditions="5°C", next="Test"),
                        legacy_audit={"reviewer": "private", "task": {"draft": "private"}, "history": []})

    def test_discussion_scope_history_and_withdrawal(self):
        from datetime import timedelta
        from ..map_agent import linked_event
        from ..portal import discussion_card, published
        org = self.org.sudo()
        self.assertTrue(org.native_meetings)
        member, reviewer = self.members[self.first.id], self.members[self.second.id]
        ledger = self.ledger.with_user(self.second)
        topic = ledger._first(reviewer, dict(self.row["payload"], topic=ledger._new_form()["topic"],
                                             confirm_publish="yes"))
        calls = self.env["waveacross.call"].with_user(self.first)
        with self.assertRaises(UserError):
            calls._start_room(member, "", topic=topic, version=2)
        with self.assertRaises(AccessError):
            calls._start_room(reviewer, "", topic=topic, version=1)
        room = calls._start_room(member, "", topic=topic, version=1)
        self.assertEqual(room, calls._start_room(member, "", topic=topic, version=1))
        start = room.create_date
        until = start + timedelta(days=1)
        row = {"call": room.id, "title": room.name}
        self.assertEqual(calls._weekly(member, topic, start, until)["meetings"], [row])
        self.assertFalse(calls._weekly(member, topic, start - timedelta(days=1), start)["meetings"])
        self.assertFalse(calls._history(org, 0, 1)[0])
        self.assertEqual(calls._history(org, 0, 1, include_active=True)[0], room)
        room._end(member)
        unrelated = calls._start_room(member, room.name)
        self.assertIsNone(discussion_card(unrelated, member))
        card = discussion_card(room, member, {"items": []})
        self.assertEqual((card["topic"], card["started_version"], card["version"]), (topic, 1, 1))
        self.assertEqual(discussion_card(room, member)["href"], card["href"])
        with self.assertRaises(UserError):
            calls._start_room(member, "", topic=topic, version=1)
        newest, cursor = calls._history(org, 0, 1, include_active=True)
        self.assertEqual(newest, unrelated)
        self.assertEqual(calls._history(org, cursor, 1, include_active=True), (room, None))
        items = published(org, "findings")["items"]
        calls._agenda_links(org, items)
        self.assertEqual(items[0]["discussions"], [room.id])
        reader = member.with_user(self.first).sudo()
        self.assertTrue(linked_event(reader, topic, 1, f"call/{room.id}"))
        self.assertFalse(linked_event(reader, topic, 1, f"call/{unrelated.id}"))
        self.assertEqual(calls._weekly(member, topic, start, until)["meetings"], [row])
        params = dict(confirm="yes", expected=ledger._stamp(self.ledger._edition(org, topic)))
        ledger._remove_shared(reviewer, topic, 1, "withdraw_topic", params)
        self.assertIsNone(discussion_card(room, member))
        self.assertFalse(calls._weekly(member, topic, start, until)["meetings"])
        self.assertFalse(published(org, "findings")["items"])
        self.assertNotIn("Temperature", str(room._snapshot()))

    def test_native_first_edition_and_withdrawal(self):
        from ..portal import published
        from werkzeug.exceptions import NotFound
        org = self.org.sudo()
        self.assertTrue(org.native_editions)
        self.assertEqual(published(org, "findings"), {"items": [], "bound": True, "next": None})
        owner = self.members[self.second.id]
        member = self.members[self.first.id]
        ledger = self.ledger.with_user(self.second)
        first = dict(self.row["payload"], confirm_publish="yes", topic=ledger._new_form()["topic"])
        with self.assertRaises(AccessError):
            self.ledger.with_user(self.first)._first(member, first)
        for bad in ({"title": " "}, {"confirm_publish": "no"}, {"topic": "manual"}, {"next": "a" * 301}):
            with self.assertRaises(UserError):
                ledger._first(owner, dict(first, **bad))
        topic = ledger._first(owner, first)
        with self.assertRaises(UserError):
            ledger._first(owner, first)
        result = self.ledger._edition(org, topic)
        self.assertEqual(result["version"], 1)
        params = dict(confirm="yes", expected=ledger._stamp(result))
        with self.assertRaises(AccessError):
            self.ledger.with_user(self.first)._remove_shared(member, topic, 1, "withdraw_topic", params)
        with self.assertRaises(UserError):
            ledger._remove_shared(owner, topic, 1, "withdraw_topic", dict(params, expected="stale"))
        ledger._remove_shared(owner, topic, 1, "withdraw_topic", params)
        self.assertFalse(self.ledger._edition(org, topic, 1))
        self.assertFalse(self.ledger._directory(org, {})["items"])
        with self.assertRaises(NotFound):
            self.ledger._digest(org, topic, "2026-01-01", "2099-01-01")
        with self.assertRaises(UserError):
            ledger._first(owner, first)

    def test_withhold_old_excerpt_preserves_positions_and_requires_fresh_confirmation(self):
        org = self.org.sudo()
        member = self.members[self.second.id]
        ledger = self.ledger.with_user(self.second)
        items = [dict(name="Log", locator="L1", excerpt="Private"), dict(name="Report", locator="L2", excerpt="OK")]
        self.ledger._load_editions(org, [dict(self.row, current=False, version=1,
                                            payload=dict(self.row["payload"], evidence=items)), self.row])
        old = self.ledger._edition(org, "battery", 1)
        params = dict(confirm="yes", expected=ledger._stamp(old), slot="0")
        with self.assertRaises(UserError):
            ledger._remove_shared(member, "battery", 1, "withdraw_topic", params)
        ledger._remove_shared(member, "battery", 1, "withhold", params)
        with self.assertRaises(UserError):
            ledger._remove_shared(member, "battery", 1, "withhold", dict(params, slot="1"))
        result = self.ledger._edition(org, "battery", 1)
        self.assertEqual(result["evidence"][0]["share_status"], "withheld")
        self.assertNotIn("Private", str(result))
        self.assertEqual(result["evidence"][1], items[1])
        self.assertEqual(self.ledger._edition(org, "battery")["version"], 2)

    def test_history_and_withdrawal(self):
        hidden = dict(name="Removed", locator="", excerpt="", share_status="withheld", withheld_by="private")
        rows = [dict(self.row, current=False, version=1, payload=dict(self.row["payload"], evidence=[hidden])),
                self.row, dict(self.row, topic="gone", withdrawn=True, payload=False, legacy_audit=False)]
        saved = self.ledger._load_editions(self.org.sudo(), rows)
        self.assertEqual(saved._snapshot(), rows)
        self.assertFalse(self.ledger._edition(self.org, "gone", 2))
        self.assertEqual(self.ledger._edition(self.org, "battery")["version"], 2)
        old = self.ledger._edition(self.org, "battery", 1)
        self.assertEqual(old["current_version"], 2)
        self.assertEqual(old["evidence"][0]["share_status"], "withheld")
        self.assertNotIn("private", str(old))
        with self.assertRaises(ValidationError):
            self.ledger._load_editions(self.org.sudo(), rows)
        with self.assertRaises(AccessError):
            self.ledger.with_user(self.first).search_read([])
        with self.assertRaises(AccessError):
            saved.with_user(self.second)._snapshot()
        with self.assertRaises(AccessError):
            self.ledger.with_user(self.reviewer)._load_editions(self.org, [])

    def test_directory_cursor_and_tombstone(self):
        from ..portal import published
        from werkzeug.exceptions import BadRequest, NotFound
        org = self.org.sudo()
        self.ledger._load_editions(org, [dict(self.row, topic=f"topic-{i:02}") for i in range(31)] + [
            dict(self.row, topic="gone", withdrawn=True, payload=False, legacy_audit=False)])
        first = published(org, "findings")
        self.assertEqual(len(first["items"]), 30)
        self.assertEqual(first["next"], "topic-29")
        self.assertEqual(published(org, "findings", {"after": first["next"]})["items"][0]["topic"], "topic-30")
        cards = published(org, "findings", {"topics": "gone,topic-01"})
        self.assertEqual(cards["items"], [{"topic": "topic-01", "version": 2, "title": "Temperature"}])
        self.assertNotIn("private", str(first))
        with self.assertRaises(BadRequest):
            published(org, "findings", {"after": "bad/"})
        with self.assertRaises(NotFound):
            published(org, "findings/gone")
        with self.assertRaises(BadRequest):
            published(org, "findings/topic-01", {"version": "-1"})

    def test_no_partial_org_or_stale_restore(self):
        gone = dict(self.row, withdrawn=True, payload=False, legacy_audit=False)
        earlier = dict(self.row, version=1, current=False)
        for batch in [
            [dict(self.row, org="other")], [earlier], [self.row, dict(self.row, version=3, current=False)],
            [self.row, dict(self.row, version=1)], [gone, earlier], [earlier, gone],
            [dict(self.row, withdrawn=True)],
            [dict(self.row, payload=dict(self.row["payload"], evidence=[{"journal_seq": 1}]))],
            [dict(self.row, payload=dict(self.row["payload"], evidence=[{"excerpt": "old", "share_status": "withheld"}]))],
        ]:
            with self.assertRaises(ValidationError):
                self.ledger._load_editions(self.org.sudo(), batch)
            self.assertFalse(self.ledger.search_count([("organization_id", "=", self.org.id)]))

@tagged("post_install", "-at_install")
class TestAgentEditionComparison(TrustedMembers, HttpCase):
    def test_personal_updates_require_a_separate_grant_and_follow_current_invitation(self):
        org = self.org.sudo()
        host, peer = self.members[self.first.id], self.members[self.second.id]
        self.env["waveacross.publication"]._load_editions(org, [
            dict(org=org.external_key, topic="repairs", version=1, current=True, withdrawn=False,
                 published_at="2026-06-04T09:00:00+00:00", legacy_audit=False,
                 payload=dict(title="Repair hours", finding="Private to the member portal", conditions="Saturday", next="Count"))
        ])
        topic = dict(topic="repairs", version=1, current_version=1)
        contacts = self.env["waveacross.contact"]
        offers = contacts.with_user(self.first)
        offers._respond(host, topic, "open")
        offer = offers._for_topic(host, "repairs", 1)[0]
        contacts.with_user(self.second)._respond(peer, topic, "invite", offer.id)
        def grant(kind, member):
            return self.env["res.users.apikeys"].with_user(member.user_id)._generate(
                f"waveacross.{kind}.{member.id}", "QA scoped read", fields.Datetime.now()+timedelta(hours=1), readonly=True)
        def read(key, member, params="updates=1"):
            return self.url_open(f"/waveacross/api/agent/{member.id}/findings?{params}",
                                 headers={"Authorization": "Bearer " + key})
        for kind in ("publications", "research"):
            self.assertEqual(read(grant(kind, host), host).status_code, 403)
        key = grant("updates", host)
        self.assertEqual(read(key, peer).status_code, 403)
        self.assertFalse(read(grant("updates", peer), peer).json()["items"])
        data = read(key, host).json()
        self.assertEqual(data["items"], [{"topic":"repairs", "version":1, "title":"Repair hours", "actions":[
            {"kind":"invitation", "count":1, "href":f"/my/waveacross/research/{org.external_key}/repairs?version=1&people=incoming#contacts"}]}])
        self.assertEqual(read(key, host).json(), data)
        self.assertEqual(read(key, host, "").json()["items"][0]["topic"], "repairs")
        offers._respond(host, topic, "withdraw", offer.id)
        self.assertFalse(read(key, host).json()["items"])
        self.env["res.users.apikeys"].sudo().search([("scope","=",f"waveacross.updates.{host.id}")]).unlink()
        self.assertEqual(read(key, host).status_code, 403)

    def test_compare_with_last_read_edition_and_revoke(self):
        org = self.org.sudo()
        member = self.members[self.first.id]
        ledger = self.env["waveacross.publication"]
        rows = [
            dict(org=org.external_key, topic="repairs", version=n, current=n == 4, withdrawn=False,
                 published_at=f"2026-06-0{n}T09:00:00+00:00", legacy_audit=False,
                 payload=dict(title="Repair hours", finding=finding, conditions="Saturday", next=plan))
            for n, finding, plan in [(1, "30 minutes", "Count arrivals"), (3, "15 minutes", "Count arrivals"),
                                     (4, "15 minutes", "Check next Saturday")]
        ]
        rows[0]["payload"]["evidence"] = [dict(name="Initial log", locator="line 1", excerpt="QA original")]
        ledger._load_editions(org, rows)
        keys = self.env["res.users.apikeys"].with_user(self.first)
        scope = "waveacross.publications.%s" % member.id
        key = keys._generate(scope, "QA edition comparison", fields.Datetime.now() + timedelta(hours=1), readonly=True)
        def read(params):
            return self.url_open(f"/waveacross/api/agent/{member.id}/findings/repairs?{params}",
                                 headers={"Authorization": "Bearer " + key})

        latest = read("compare_from=1").json()
        changes = {item["field"]: (item["before"], item["after"]) for item in latest["comparison"]["fields"]}
        self.assertEqual(changes, {"finding": ("30 minutes", "15 minutes"), "next": ("Count arrivals", "Check next Saturday")})
        self.assertEqual(latest["version"], 4)
        self.assertEqual(latest["comparison"]["version"], 1)
        self.assertEqual(read("compare=1").json()["comparison"]["version"], 3)
        self.assertEqual(read("version=3&compare_from=1").json()["comparison"]["version"], 1)
        self.assertIsNone(read("compare_from=2").json()["comparison"])
        self.assertIsNone(read("compare_from=4").json()["comparison"])
        self.assertEqual(read("compare_from=-1").status_code, 400)
        self.assertEqual(read("version=1&compare_from=4").status_code, 400)
        self.assertFalse(latest["comparison"]["needs_review"])
        reviewer = self.members[self.second.id]
        original = ledger._edition(org, "repairs", 1)
        ledger.with_user(self.second)._remove_shared(reviewer, "repairs", 1, "withhold", {
            "slot": "0", "confirm": "yes", "expected": ledger._stamp(original),
        })
        fresh = read("compare_from=1").json()
        self.assertTrue(fresh["comparison"]["needs_review"])
        self.assertFalse(fresh["needs_review"])
        self.assertNotIn("QA original", str(fresh))
        keys.sudo().search([("scope", "=", scope), ("user_id", "=", self.first.id)]).unlink()
        self.assertEqual(read("compare_from=1").status_code, 403)
