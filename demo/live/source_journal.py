"""Owner-only receipt history. Persist identifiers, never source bodies or credentials."""
from hashlib import sha256
import json
from pathlib import Path
import re


_rules = json.loads(Path(__file__).with_name("source_signals.json").read_text(encoding="utf-8"))
_split = re.compile(_rules["split"], re.ASCII)
_excludes = [re.compile(pattern, re.ASCII) for pattern in _rules["exclude"]]
_change = re.compile(_rules["change"])
_hypothesis = re.compile(_rules["hypothesis"])
_symptoms = [(re.compile(pattern, re.ASCII), label) for pattern, label in _rules["symptoms"]]


def exception_signal(body):
    for clause in _split.split(body.lower()):
        for pattern in _excludes:
            clause = pattern.sub(" ", clause)
        change = _change.search(clause)
        if change and float(change[1]) > float(change[2]) and not _hypothesis.search(clause):
            return _rules["decline"]
        for pattern, label in _symptoms:
            if pattern.search(clause):
                return label
    return ""


def tencent_scope(conf):
    """Keep pinned installations' original scope digest. Discovery has a distinct shape."""
    user = conf.get("OM_TENCENT_OPEN_ID")
    if not user:
        return ()
    if conf.get("OM_TENCENT_MEETING_ID"):
        return (user, conf["OM_TENCENT_MEETING_ID"])
    if conf.get("OM_TENCENT_DISCOVERY") == "user-recordings":
        return (user, "user-recordings", 1)
    return ()


class SourceJournal:
    def __init__(self, room, conf):
        self.room = room
        self.scopes = {}
        with room.db() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS source_scan(
                    scope TEXT PRIMARY KEY, since INTEGER NOT NULL, through INTEGER NOT NULL);
                CREATE TABLE IF NOT EXISTS source_gap(
                    seq INTEGER PRIMARY KEY, scope TEXT NOT NULL, after INTEGER NOT NULL, until INTEGER NOT NULL);
                CREATE INDEX IF NOT EXISTS source_gap_scope ON source_gap(scope,seq);
                CREATE TABLE IF NOT EXISTS source_receipt(
                    seq INTEGER PRIMARY KEY, scope TEXT NOT NULL, source_id TEXT NOT NULL,
                    version TEXT NOT NULL, revision INTEGER NOT NULL, origin_at TEXT NOT NULL,
                    seen INTEGER NOT NULL, state TEXT NOT NULL, UNIQUE(scope,source_id,version));
                CREATE INDEX IF NOT EXISTS receipt_head ON source_receipt(scope,source_id,seq);
                CREATE INDEX IF NOT EXISTS receipt_history ON source_receipt(scope,seq);
                CREATE TABLE IF NOT EXISTS source_candidate(
                    receipt_seq INTEGER PRIMARY KEY, handled INTEGER NOT NULL DEFAULT 0, meeting_seq INTEGER);
                CREATE TABLE IF NOT EXISTS source_scope(
                    scope TEXT PRIMARY KEY, org TEXT NOT NULL, provider TEXT NOT NULL,
                    last_scan_state TEXT NOT NULL DEFAULT 'waiting');
            """)
            columns = {row[1] for row in db.execute("PRAGMA table_info(source_scope)")}
            if "last_scan_state" not in columns:
                db.execute("ALTER TABLE source_scope ADD COLUMN last_scan_state TEXT NOT NULL DEFAULT 'waiting'")
            if "meeting_seq" not in {row[1] for row in db.execute("PRAGMA table_info(source_candidate)")}:
                db.execute("ALTER TABLE source_candidate ADD COLUMN meeting_seq INTEGER")
            if "rechecked_at" not in {row[1] for row in db.execute("PRAGMA table_info(source_receipt)")}:
                db.execute("ALTER TABLE source_receipt ADD COLUMN rechecked_at INTEGER")
            if "access_state" not in {row[1] for row in db.execute("PRAGMA table_info(source_receipt)")}:
                db.execute("ALTER TABLE source_receipt ADD COLUMN access_state TEXT")
        for provider in ("feishu","tencent"):
            self.bind(provider,conf)

    def bind(self, provider, conf):
        identity = tencent_scope(conf) if provider=="tencent" else (conf.get("OM_FEISHU_APP_ID"),conf.get("OM_FEISHU_CHAT_ID"))
        scope = sha256(json.dumps([self.room.org,provider,*identity],ensure_ascii=False).encode()).hexdigest() if identity and all(identity) else ""
        with self.room.db() as db:
            db.execute("""UPDATE source_scope SET last_scan_state='unconfigured'
                          WHERE org=? AND provider=? AND scope<>?""",(self.room.org,provider,scope))
            if scope:
                db.execute("""INSERT INTO source_scope(scope,org,provider) VALUES(?,?,?)
                              ON CONFLICT(scope) DO UPDATE SET last_scan_state='waiting'""",(scope,self.room.org,provider))
        if scope:
            self.scopes[provider]=scope
        else:
            self.scopes.pop(provider,None)

    def record(self, provider, start, through, events, unavailable, *, received=None, single=False):
        """Commit a completed pagination window and its versions in one transaction."""
        scope = self.scopes[provider]
        received = through if received is None else max(through,received)
        newest = {}
        for row in events:
            prior = newest.get(row["id"])
            if not prior or row.get("deleted") or (
                    not prior.get("deleted") and row.get("sourceRevision", 0) >= prior.get("sourceRevision", 0)):
                newest[row["id"]] = row
        current = []
        with self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            scan = db.execute("SELECT since,through FROM source_scan WHERE scope=?", (scope,)).fetchone()
            if not single and scan and through < scan["through"]:
                raise ValueError("source scan superseded")
            if not single and scan and start > scan["through"]:
                db.execute("INSERT INTO source_gap(scope,after,until) VALUES(?,?,?)",
                           (scope, scan["through"], start))
            if not single:
                db.execute("""INSERT INTO source_scan VALUES(?,?,?) ON CONFLICT(scope)
                              DO UPDATE SET through=excluded.through""", (scope, start, through))
                db.execute("UPDATE source_scope SET last_scan_state='ready' WHERE scope=?", (scope,))
                db.execute("""UPDATE source_receipt SET access_state='missing' WHERE scope=? AND state='observed'
                              AND unixepoch(origin_at) BETWEEN ? AND ?""", (scope,start,through))
            for event in newest.values():
                key, version = event["id"], event["version"]
                revision = int(event.get("sourceRevision") or 0)
                previous = db.execute("""SELECT seq,version,revision,seen,state FROM source_receipt
                                         WHERE scope=? AND source_id=? ORDER BY seq DESC LIMIT 1""",
                                      (scope, key)).fetchone()
                deleting = bool(event.get("deleted"))
                if previous and previous["state"] == "withdrawn":
                    if deleting:
                        current.append(dict(event, receivedAt=previous["seen"], journalSeq=previous["seq"]))
                    else:
                        unavailable[key] = "deleted"
                    continue
                if key in unavailable and not deleting:
                    continue
                if previous and (previous["version"] == version or provider == "tencent" and
                                 previous["version"].partition(".")[2] == version):
                    accepted = dict(event, version=previous["version"], receivedAt=previous["seen"], journalSeq=previous["seq"])
                    if provider == "feishu":
                        self._candidate(db, accepted)
                    current.append(accepted)
                    continue
                if previous:
                    obsolete = db.execute("SELECT 1 FROM source_receipt WHERE scope=? AND source_id=? AND version=?",
                                          (scope, key, version)).fetchone()
                    if obsolete and provider == "tencent":
                        # The read API supplies the current text without a monotonic revision.
                        # Preserve the identity of the first edition, give a restored edition its own.
                        version = f"{previous['seq']}.{version}"
                    elif not deleting and (revision < previous["revision"] or obsolete):
                        unavailable[key] = "retry"
                        continue
                    db.execute("""UPDATE source_receipt SET state='superseded'
                                  WHERE scope=? AND source_id=? AND version=?""", (scope, key, previous["version"]))
                state = "withdrawn" if deleting else "observed"
                seq = db.execute("""INSERT INTO source_receipt(scope,source_id,version,revision,origin_at,seen,state)
                              VALUES(?,?,?,?,?,?,?)""", (scope, key, version, revision, event["at"], received, state))
                accepted = dict(event, version=version, receivedAt=received, journalSeq=seq.lastrowid)
                if provider == "feishu":
                    self._candidate(db, accepted)
                current.append(accepted)
            if single:
                db.executemany("UPDATE source_receipt SET rechecked_at=? WHERE seq=? AND state='observed'",
                               ((through, row["journalSeq"]) for row in current))
            db.executemany("UPDATE source_receipt SET access_state='ready' WHERE seq=? AND state='observed'",
                           ((row["journalSeq"],) for row in current))
            db.executemany("UPDATE source_receipt SET access_state=? WHERE scope=? AND source_id=? AND state='observed'",
                           ((reason,scope,mid) for mid,reason in unavailable.items()))
        return current

    @staticmethod
    def _candidate(db, event):
        if not event.get("deleted") and exception_signal(event.get("body", "")):
            seq = event["journalSeq"]
            db.execute("INSERT OR IGNORE INTO source_candidate(receipt_seq) VALUES(?)", (seq,))
            event["candidateHandled"] = bool(db.execute("SELECT handled FROM source_candidate WHERE receipt_seq=?", (seq,)).fetchone()[0])

    def scan_state(self, provider, state):
        with self.room.db() as db:
            db.execute("UPDATE source_scope SET last_scan_state=? WHERE scope=?", (state, self.scopes.get(provider)))

    def candidates(self, before=0, *, seq=None):
        if type(before) is not int or not 0 <= before < 2**63:
            raise ValueError("invalid cursor")
        query = """SELECT r.seq,r.source_id AS id,r.version,r.origin_at AS at,m.seq AS meetingSeq FROM source_candidate c
                   JOIN source_receipt r ON r.seq=c.receipt_seq JOIN source_scope s ON s.scope=r.scope
                   LEFT JOIN source_receipt m ON m.seq=c.meeting_seq AND m.scope=? AND m.state='observed'
                   AND m.access_state='ready' AND (SELECT last_scan_state FROM source_scope WHERE scope=m.scope)='ready'
                   WHERE r.scope=? AND s.org=? AND s.last_scan_state='ready' AND c.handled=0 AND r.state='observed'"""
        params = [self.scopes.get("tencent"), self.scopes.get("feishu"), self.room.org]
        if seq is not None:
            query += " AND r.seq=?"
            params.append(seq)
        if before:
            query += " AND r.seq<?"
            params.append(before)
        with self.room.db() as db:
            rows = db.execute(query + " ORDER BY r.seq DESC LIMIT 41", params).fetchall()
        return {"items":[dict(row) for row in rows[:40]], "next":rows[39]["seq"] if len(rows)>40 else None}

    def link_candidates(self, chat, meetings, keywords):
        """Record only unambiguous keyword matches. Model conflicts require human review."""
        if not chat or not meetings or not keywords:
            return
        labels = re.compile(r"\b([A-Z][A-Z0-9_-]{0,20})\s*型(?:机|号|设备)?|(?:型号|机型|设备|样机)\s*[:：]?\s*([A-Z][A-Z0-9_-]{0,20})\b|\b([A-Z][A-Z\d-]{0,12})\s+(?=[\u4e00-\u9fff])", re.ASCII)
        def model_names(text):
            return {name for match in labels.findall(text) for name in match if name}
        def words(text):
            return {word for word in keywords if word in text.lower()}
        indexed = [(row["journalSeq"], words(row["body"]),model_names(row.get("name","")+" "+row["body"]))
                   for row in meetings if row.get("journalSeq")]
        pairs = []
        for event in chat:
            if event.get("candidateHandled") is not False:
                continue
            tags, models = words(event["body"]), model_names(event["body"])
            matches = [(len(tags & other_tags), seq) for seq,other_tags,other_models in indexed
                       if tags & other_tags and not (models and other_models and not models <= other_models)]
            matches.sort(reverse=True)
            paired = matches[0][1] if matches and (len(matches)==1 or matches[0][0]>matches[1][0]) else None
            pairs.append((paired,event["journalSeq"]))
        if pairs:
            with self.room.db() as db:
                db.executemany("UPDATE source_candidate SET meeting_seq=? WHERE receipt_seq=? AND handled=0", pairs)

    def handle_candidate(self, seq):
        with self.room.db() as db:
            return db.execute("""UPDATE source_candidate SET handled=1 WHERE receipt_seq=? AND receipt_seq IN
                (SELECT r.seq FROM source_receipt r JOIN source_scope s USING(scope) WHERE r.scope=?
                 AND s.org=? AND s.last_scan_state='ready' AND r.state='observed')""",
                (seq, self.scopes.get("feishu"), self.room.org)).rowcount > 0

    def summary(self, provider):
        scope = self.scopes.get(provider)
        if not scope:
            return None
        with self.room.db() as db:
            scan = db.execute("SELECT since,through FROM source_scan WHERE scope=?", (scope,)).fetchone()
            if not scan:
                return None
            counts = db.execute("""SELECT count(DISTINCT source_id), count(*) FROM source_receipt
                                   WHERE scope=?""", (scope,)).fetchone()
            gap_count = db.execute("SELECT count(*) FROM source_gap WHERE scope=?", (scope,)).fetchone()[0]
            return dict(since=scan["since"], through=scan["through"], objects=counts[0], versions=counts[1], gaps=gap_count)

    def history(self, provider, kind, before=0):
        scope = self.scopes.get(provider)
        if not scope or kind not in ("receipts", "gaps") or before < 0 or before > (1 << 63) - 1:
            raise ValueError("invalid journal request")
        query = ("SELECT seq,source_id AS id,version,origin_at AS at,seen,state FROM source_receipt"
                 if kind == "receipts" else "SELECT seq,after,until FROM source_gap")
        with self.room.db() as db:
            rows = db.execute(query + " WHERE scope=?" + (" AND seq<?" if before else "") +
                              " ORDER BY seq DESC LIMIT 41", (scope, before) if before else (scope,)).fetchall()
        return {"items": [dict(row) for row in rows[:40]], "next": rows[39]["seq"] if len(rows) > 40 else None}
