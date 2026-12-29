"""Serve only currently published research cards to the private portal network."""
from contextlib import closing, contextmanager
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import secrets
import sqlite3
from urllib.parse import parse_qs, urlsplit

from room import Room
from catalog import MeetingCatalog

ORG_ROUTE = re.compile(r"/v1/organizations/([a-f0-9-]{36})/(findings|meetings|digests)(?:/([A-Za-z0-9_-]{1,100}))?")
PAGE_SIZE = 30


def member_excerpt(item):
    """Preserve the citation slot without returning stale text, source names or locators."""
    state = item.get("source_status")
    if state not in (None, "observed"):
        return {"name": "", "locator": "", "excerpt": "", "source_status": state}
    return {k: item[k] for k in ("name", "locator", "excerpt", "source_status", "share_status") if k in item}


class PublishedRoom(Room):
    @contextmanager
    def db(self):
        uri = self.path.resolve().as_uri() + "?mode=ro"
        with closing(sqlite3.connect(uri, uri=True, timeout=3)) as db:
            db.row_factory = sqlite3.Row
            yield db

    def digest(self, topic, params):
        if not topic or set(params) != {"start", "until"}:
            raise ValueError("Invalid digest range")
        start, until = (datetime.fromisoformat(params[key]) for key in ("start", "until"))
        if not start.tzinfo or not until.tzinfo or not 0 < (until-start).total_seconds() <= 8*86400:
            raise ValueError("Invalid digest range")
        with self.db() as db:
            db.execute("BEGIN")
            if not self.governed(db, self.org) or not db.execute(
                "SELECT 1 FROM findings WHERE org=? AND topic=? AND withdrawn=0", (self.org, topic)
            ).fetchone():
                return None
            versions = db.execute("""SELECT version,at,payload FROM finding_versions
                WHERE org=? AND topic=? AND at>=? AND at<? ORDER BY version DESC LIMIT 7""",
                (self.org, topic, start.isoformat(), until.isoformat())).fetchall()
            clipped = len(versions) > 6
            versions = list(reversed(versions[:6]))
            baseline = None
            if versions:
                baseline = db.execute("""SELECT version,at,payload FROM finding_versions
                    WHERE org=? AND topic=? AND at<? ORDER BY version DESC LIMIT 1""",
                    (self.org, topic, start.isoformat())).fetchone()
            records = []
            for row in ([baseline] if baseline else []) + versions:
                payload = json.loads(row["payload"])
                self._project_sources(db, [payload])
                # Only review-approved fields. A masked or no longer verifiable excerpt stays out of the brief.
                evidence = [{key: item[key] for key in ("name", "locator", "excerpt")}
                            for item in payload.get("evidence", []) if item.get("excerpt")
                            and item.get("share_status") != "withheld"
                            and item.get("source_status") in (None, "observed")]
                records.append({**{key:payload.get(key,"") for key in ("title","finding","conditions","next","change")},
                                "version":row["version"], "at":row["at"], "evidence":evidence,
                                "baseline":row is baseline})
            return {"records": records, "clipped": clipped, **self._meetings(db, topic, start, until)}

    def _meetings(self, db, topic, start, until):
        meetings = []
        if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='meeting_cards'").fetchone():
            def minute(stamp):
                return int((stamp.timestamp()-1577836800)//60)+480
            meetings = [dict(r) for r in db.execute("""SELECT id,json_extract(card,'$.title') AS title
                FROM meeting_cards WHERE org=? AND json_extract(card,'$.topic')=?
                AND json_extract(card,'$.start')>=? AND json_extract(card,'$.start')<?
                ORDER BY json_extract(card,'$.start') DESC,id LIMIT 9""",
                (self.org, topic, minute(start), minute(until)))]
        return {"meetings": meetings[:8], "more_meetings": len(meetings) > 8}

    def publication(self, resource, topic, params):
        if resource == "meetings" and topic:
            if set(params) != {"start", "until"}:
                raise ValueError("Invalid meeting range")
            start, until = (datetime.fromisoformat(params[key]) for key in ("start", "until"))
            if not start.tzinfo or not until.tzinfo or not 0 < (until-start).total_seconds() <= 8*86400:
                raise ValueError("Invalid meeting range")
            with self.db() as db:
                if not self.governed(db, self.org):
                    return {"meetings": [], "more_meetings": False}
                return self._meetings(db, topic, start, until)
        if resource == "digests":
            return self.digest(topic, params)
        with self.db() as db:
            bound = self.governed(db, self.org)
            empty = bound and not db.execute("SELECT 1 FROM findings WHERE org=? LIMIT 1", (self.org,)).fetchone()
            has_catalog = bool(db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='meeting_cards'").fetchone())
        if resource == "meetings":
            if topic or set(params) - {"after", "limit"}:
                raise ValueError("Invalid meeting query")
            after = int(params.get("after", "0"))
            limit = int(params.get("limit", "100"))
            if not 0 <= after < 2**63 or not 1 <= limit <= 1000:
                raise ValueError("Invalid meeting page")
            page = {"items": [], "after": after, "more": False, "visibility": 0}
            if bound and has_catalog:
                page = MeetingCatalog(self, initialize=False).page({"id": "governed-portal-viewer"}, after, limit)
                size = 256
                for index, item in enumerate(page["items"]):
                    item.pop("key", None)
                    size += len(json.dumps(item, ensure_ascii=False).encode())
                    if index and size >= 900_000:
                        page["items"] = page["items"][:index]
                        page["after"] = page["items"][-1]["revision"]
                        page["more"] = True
                        break
            return {**page, "bound": bound}
        if not topic and set(params) == {"topics"}:
            # Resolve reminder links outside the research index without reading
            # full versions, history or evidence for each individual topic.
            topics = params["topics"].split(",")
            if len(topics) > PAGE_SIZE or any(not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", t) for t in topics):
                raise ValueError("Invalid topic selection")
            with self.db() as db:
                rows = db.execute("""SELECT topic,version,title FROM findings
                    WHERE org=? AND withdrawn=0 AND topic IN (SELECT value FROM json_each(?))
                    AND EXISTS(SELECT 1 FROM governed_rooms WHERE org=findings.org)
                    ORDER BY topic""", (self.org, json.dumps(topics))) if bound else []
                return {"items": [dict(row) for row in rows]}
        if not topic:
            after = params.get("after", "")
            if set(params) - {"after"} or not re.fullmatch(r"[A-Za-z0-9_-]{0,100}", after):
                raise ValueError("Invalid page")
            cards = self.findings(after_topic=after, limit=PAGE_SIZE + 1, governed_only=True) if bound else []
            return {**({"empty_library": True} if empty else {}), "bound": bound, "items": cards[:PAGE_SIZE],
                    "next": cards[PAGE_SIZE - 1]["topic"] if len(cards) > PAGE_SIZE else None}
        if set(params) - {"version", "before"}:
            raise ValueError("Invalid version query")
        version = int(params.get("version", "0"))
        before = int(params.get("before", "0"))
        if not 0 <= version < 2**31 or not 0 <= before < 2**31:
            raise ValueError("Invalid version")
        if not bound:
            return None
        # Read one approved payload and a bounded history index in a single SQLite snapshot.
        # The private task/review history is outside the published document.
        with self.db() as db:
            db.execute("BEGIN")
            row = db.execute("""SELECT f.version AS current, v.version, v.payload, v.at
                FROM findings f JOIN finding_versions v ON v.org=f.org AND v.topic=f.topic
                AND v.version=CASE WHEN ?=0 THEN f.version ELSE ? END
                WHERE f.org=? AND f.topic=? AND f.withdrawn=0""", (version, version, self.org, topic)).fetchone()
            if not row:
                return None
            selected = {**json.loads(row["payload"]), "topic": topic, "version": row["version"], "at": row["at"]}
            self._project_sources(db, [selected])
            recent = db.execute("""SELECT version,at,COALESCE(json_extract(payload,'$.change'),'') AS change
                FROM finding_versions WHERE org=? AND topic=? AND version<?
                ORDER BY version DESC LIMIT ?""", (self.org, topic, before or 2**31, PAGE_SIZE + 1)).fetchall()
        evidence = [member_excerpt(item) for item in selected.get("evidence", [])]
        return {
            "topic": topic, "current_version": row["current"],
            **{k: selected.get(k, "") for k in ("title", "finding", "conditions", "next", "change", "version", "at")},
            "evidence": evidence,
            "versions": [dict(v) for v in recent[:PAGE_SIZE]],
            "next_before": recent[PAGE_SIZE - 1]["version"] if len(recent) > PAGE_SIZE else None,
        }


def handler(path, token):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            header = self.headers.get("Authorization", "")
            if not header.isascii() or not secrets.compare_digest(header, "Bearer " + token):
                return self.send_error(403)
            target = urlsplit(self.path)
            route = ORG_ROUTE.fullmatch(target.path)
            if not route:
                return self.send_error(404)
            try:
                raw = parse_qs(target.query, max_num_fields=2, strict_parsing=True)
                if any(len(values) != 1 for values in raw.values()):
                    raise ValueError("Duplicate parameter")
                room = PublishedRoom(path, route.group(1), initialize=False)
                resource = route.group(2)
                payload = room.publication(resource, route.group(3), {k: v[0] for k, v in raw.items()})
                # Only the offline migration comparison can inspect a frozen library.
                # Check after projection in case ownership changed during the read.
                if resource != "meetings":
                    with room.db() as db:
                        if room.editions_frozen(db):
                            return self.send_error(503, "Edition handoff in progress or completed")
            except ValueError:
                return self.send_error(400)
            except sqlite3.Error:
                return self.send_error(503, "Publication store unavailable")
            if payload is None:
                return self.send_error(404)
            encoded = json.dumps(payload, ensure_ascii=False).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(encoded)))
            self.send_header("Cache-Control", "private, no-store")
            self.end_headers()
            self.wfile.write(encoded)
    return Handler


if __name__ == "__main__":
    service_token = Path("/run/secrets/publication_service").read_text().strip()
    if len(service_token) < 32:
        raise ValueError("Missing publication service secret")
    ThreadingHTTPServer(("0.0.0.0", 8877), handler(Path("/source/rooms.sqlite3"), service_token)).serve_forever()
