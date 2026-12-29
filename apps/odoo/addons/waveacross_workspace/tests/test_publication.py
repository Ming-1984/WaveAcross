from odoo.exceptions import AccessError, ValidationError

from .test_verification import TrustedMembers


class TestPublicationImport(TrustedMembers):
    def setUp(self):
        super().setUp()
        self.ledger = self.env["waveacross.publication"]
        self.row = dict(org=self.org.sudo().external_key, topic="battery", version=2, current=True,
                        published_at="2026-08-01T09:33:21.987654+00:00", withdrawn=False,
                        payload=dict(title="Temperature", finding="Repeat", conditions="5°C", next="Test"),
                        legacy_audit={"reviewer": "private", "task": {"draft": "private"}, "history": []})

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
