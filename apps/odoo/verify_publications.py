"""Rehearse an organization-by-organization edition import on a disposable Odoo database."""
from contextlib import closing
import json
from pathlib import Path
import sqlite3
import subprocess


def editions(db, org):
    heads = {r["topic"]: r for r in db.execute("SELECT * FROM findings WHERE org=?", (org,))}
    rows = []
    for row in db.execute("SELECT * FROM finding_versions WHERE org=? ORDER BY topic,version", (org,)):
        head = heads.get(row["topic"])
        if not head or head["withdrawn"] or row["version"] > head["version"]:
            raise ValueError("Orphan or withdrawn version")
        payload = json.loads(row["payload"])
        current = head["version"] == row["version"]
        if current and (head["at"] != row["at"] or any(
                head[k] != payload[k] for k in ("title", "conditions", "finding", "next"))):
            raise ValueError("Current version differs from its index")
        rows.append(dict(org=org, topic=row["topic"], version=row["version"], current=current, withdrawn=False,
                         published_at=row["at"], payload=payload, legacy_audit={
                             "reviewer": row["reviewer"], "history": json.loads(row["history"]),
                             "task": json.loads(row["task"])}))
    for head in heads.values():
        if head["withdrawn"]:
            if any(head[k] for k in ("title", "conditions", "finding", "next")):
                raise ValueError("Withdrawal still contains text")
            rows.append(dict(org=org, topic=head["topic"], version=head["version"], current=True, withdrawn=True,
                             published_at=head["at"], payload=False, legacy_audit=False))
    if sum(row["current"] for row in rows) != len(heads):
        raise ValueError("Current edition missing")
    return rows


def references(db, reader, rows):
    """Bind each ordinal to its original receipt. Do not send unavailable text to Odoo."""
    linked = [item for row in rows if row["payload"] for item in row["payload"].get("evidence", [])
              if "journal_seq" in item]
    states = reader._source_states(db, {item["journal_seq"] for item in linked})
    for item in linked:
        sequence = item.pop("journal_seq")
        record = db.execute("""
            SELECT s.org, s.provider, r.scope, r.source_id AS external_id, r.version, r.origin_at AS created
            FROM source_receipt r JOIN source_scope s ON s.scope=r.scope
            WHERE r.seq=? AND s.org=?""", (sequence, reader.org)).fetchone()
        if not record or sequence not in states:
            raise ValueError("Missing receipt or organization mismatch")
        if states[sequence] != "observed":
            item.clear()
        item["receipt"] = dict(record, sequence=sequence, state=states[sequence])
    return bool(linked)


def snapshot(path, only=None):
    from publications import PublishedRoom

    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        db.row_factory = sqlite3.Row
        db.execute("BEGIN")
        selected, referenced = [], set()
        locked = set()
        if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='odoo_edition_owners'").fetchone():
            locked = {k for k, in db.execute("SELECT org FROM odoo_edition_owners")}
        for key, in db.execute("SELECT org FROM governed_rooms ORDER BY org"):
            if (only and key != only) or (not only and key in locked):
                continue
            rows = editions(db, key)
            if rows:
                reader = PublishedRoom(path, key, initialize=False)
                if references(db, reader, rows):
                    referenced.add(key)
                expected = [reader.publication("findings", r["topic"], {"version": r["version"]}) for r in rows]
                selected.append((key, rows, expected))
    return selected, referenced


# Keep the data on stdin. Never interpolate user content into executable code or report it in logs.
CHECK = """
import sys
from odoo import SUPERUSER_ID, api
pool = registry()
activate, batches = json.load(sys.stdin)
counts = dict(organizations=0, versions=0, withdrawn=0, pending=0, linked=0, hidden=0)
with pool.cursor() as cr:
    try:
        env = api.Environment(cr, SUPERUSER_ID, {})
        model = env["waveacross.publication"]
        before = model.search_count([])
        if activate and len(batches) != 1:
            raise ValueError("Activate one organization at a time")
        for key, rows, expected in batches:
            org = env["waveacross.organization"].search([("external_key","=",key)])
            if len(org) != 1:
                raise ValueError("No matching Odoo organization")
            model._load_editions(org, rows)
            model.flush_model()
            model.invalidate_model()
            actual = model.search([("organization_id","=",org.id)], order="id")._snapshot()
            pending = False
            for row, saved, previous in zip(rows, actual, expected, strict=True):
                visible = model._edition(org, row["topic"], row["version"])
                if row["payload"]:
                    old = row["payload"].get("evidence", [])
                    new = saved["payload"].get("evidence", [])
                    for i, (source, stored) in enumerate(zip(old, new, strict=True)):
                        if "receipt" not in source:
                            continue
                        if source["receipt"] != stored.get("receipt") or "excerpt" in stored:
                            raise ValueError("Receipt identity changed or duplicate quote stored")
                        if not stored.get("message"):
                            if set(stored) != {"receipt"}:
                                raise ValueError("Unverified reference retained private fields")
                            previous["evidence"][i] = dict(name="", locator="", excerpt="", source_status="unknown")
                            counts["hidden"] += 1
                            pending = True
                        else:
                            counts["linked"] += 1
                        old[i] = {"receipt": source["receipt"]}
                        new[i] = {"receipt": stored["receipt"]}
                if saved != row:
                    raise ValueError("Round trip mismatch")
                if visible != previous or (visible is None) != row["withdrawn"]:
                    raise ValueError("Member detail differs")
            counts["pending"] += int(pending)
            counts["organizations"] += 1
            counts["withdrawn"] += sum(row["withdrawn"] for row in actual)
            counts["versions"] += sum(not row["withdrawn"] for row in actual)
        if activate:
            if counts["pending"] or counts["linked"]:
                raise ValueError("Live receipts require separate authorization")
            org._log(env.user, "迁入议题版本", note=str(len(actual)))
            cr.commit()
    finally:
        cr.rollback()
with pool.cursor() as cr:
    if api.Environment(cr, SUPERUSER_ID, {})["waveacross.publication"].search_count([]) != before + (len(actual) if activate else 0):
        raise ValueError("Unexpected ledger size after import")
print(json.dumps(counts))
"""


def check_qa(port, source_path, container):
    if not container.startswith("waveacross-governance-qa") or (source_path is not None and not source_path.is_file()):
        raise ValueError("Use a disposable WaveAcross QA container and its existing source database")

    def inspect_container(name):
        return json.loads(subprocess.check_output(["docker", "inspect", name]))[0]

    server = inspect_container(container)
    project = server["Config"]["Labels"]["com.docker.compose.project"]
    bindings = server["HostConfig"]["PortBindings"]["8069/tcp"]
    if not project.startswith("waveacross-governance-qa") or not any(
            entry["HostPort"] == str(port) and entry["HostIp"] == "127.0.0.1" for entry in bindings):
        raise ValueError("The supplied port is not the QA container's loopback endpoint.")
    if source_path is None:
        services = subprocess.check_output([
            "docker", "ps", "-a", "--filter", "label=com.docker.compose.project=" + project,
            "--format", '{{.Label "com.docker.compose.service"}}',
        ], text=True).splitlines()
        if "publications" in services or any(m["Destination"] in ("/source", "/run/secrets/publication_service")
                                             for m in server["Mounts"]):
            raise ValueError("Expected a native deployment without a legacy service or mount")
        return project
    mounts = inspect_container(project+"-publications-1")["Mounts"]
    source_mount = next(Path(m["Source"]) for m in mounts if m["Destination"] == "/source")
    if not source_path.samefile(source_mount/"rooms.sqlite3"):
        raise ValueError("The source database does not belong to this QA installation.")
    return project


def freeze(path, org):
    """Close the SQLite write path before importing. Leave it closed on ambiguous PG outcomes."""
    with closing(sqlite3.connect(path, timeout=8)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("BEGIN IMMEDIATE")
        if not db.execute("SELECT 1 FROM governed_rooms WHERE org=?", (org,)).fetchone():
            raise ValueError("Unknown organization")
        rows = editions(db, org)
        if not rows or any("journal_seq" in e for row in rows if row["payload"]
                           for e in row["payload"].get("evidence", [])):
            raise ValueError("Only receipt-independent editions are eligible for this handoff")
        db.execute("CREATE TABLE IF NOT EXISTS odoo_edition_owners(org TEXT PRIMARY KEY)")
        for table in ("findings", "finding_versions"):
            for action, keys in (("INSERT", "NEW.org"), ("DELETE", "OLD.org"), ("UPDATE", "OLD.org, NEW.org")):
                db.execute(f"""CREATE TRIGGER IF NOT EXISTS migrated_{table}_{action}
                    BEFORE {action} ON {table}
                    WHEN EXISTS(SELECT 1 FROM odoo_edition_owners WHERE org IN ({keys}))
                    BEGIN SELECT RAISE(ABORT, 'Edit this organization in Odoo'); END""")
        db.execute("INSERT INTO odoo_edition_owners VALUES (?)", (org,))


def handoff(port, path, container, org):
    """Pin one newly seeded QA organization. Never switch any other workspace."""
    check_qa(port, path, container)
    freeze(path, org)
    selected, _ = snapshot(path, only=org)
    if len(selected) != 1:
        raise ValueError("Missing frozen organization")
    run_import(container, selected, activate=True)


def run_import(container, selected, activate=False):
    program = Path(__file__).with_name("event_db.py").read_text(encoding="utf-8") + CHECK
    run = subprocess.run(["docker", "exec", "-i", container, "python3", "-B", "-c", program],
                         input=json.dumps([activate, selected]).encode(), stdout=subprocess.PIPE, check=True)
    return json.loads(run.stdout)


def rehearse(port, path, container, *, linked_org=None, eligible=None):
    check_qa(port, path, container)
    selected, referenced = snapshot(path)
    if linked_org and linked_org not in referenced:
        raise ValueError("Expected a journal-linked organization")
    if eligible:
        check = next(rows for key, rows, _ in selected if key == eligible)
        if (not any(r["withdrawn"] for r in check) or
                not any(e.get("share_status") == "withheld" for r in check if r["payload"]
                        for e in r["payload"].get("evidence", []))):
            raise ValueError("Missing withdrawal or redaction fixture")
    if not selected:
        raise ValueError("No eligible governed rooms to compare")
    counts = run_import(container, selected)
    print(f"Edition rehearsal: {counts['organizations']} organizations, {counts['versions']} versions, "
          f"{counts['withdrawn']} withdrawals checked in PostgreSQL including masked detail, then rolled back. "
          f"{counts['linked']} linked, {counts['hidden']} unresolved slots masked. "
          f"{counts['pending']} organizations still require authorization before cutover.")
