"""Check one recovery point after the browser test on a disposable QA project."""
import argparse
from contextlib import closing, contextmanager
import hashlib
import io
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import tarfile
from tempfile import TemporaryDirectory
import time

from verify_publications import check_qa


def docker(*args, data=None):
    # Keep dumps and row comparisons in memory. Errors may include private record data.
    result = subprocess.run(["docker", *args], input=data, capture_output=True, timeout=120)
    if result.returncode:
        raise RuntimeError(f"QA restore failed during {args[0]} (exit {result.returncode})")
    return result.stdout


def frozen_libraries(path):
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as live, \
            closing(sqlite3.connect(":memory:")) as copy:
        live.backup(copy)
        if copy.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
            raise ValueError("SQLite integrity check failed")
        select = "SELECT org FROM odoo_edition_owners ORDER BY org"
        frozen = copy.execute(select).fetchall()
        if not frozen or frozen != live.execute(select).fetchall():
            raise ValueError("Missing or inconsistent handoff markers")
        for org, in frozen:
            try:
                copy.execute("UPDATE findings SET topic=topic WHERE org=?", (org,))
            except sqlite3.IntegrityError as exc:
                if "Edit this organization in Odoo" not in str(exc):
                    raise
            else:
                raise ValueError("Missing frozen library or inactive write guard")
    return {key for key, in frozen}


@contextmanager
def temporary_postgres(image):
    # No ports, shared volumes, source credentials or Odoo background jobs.
    container = docker(
        "run", "--rm", "-d", "--network", "none", "--user", "postgres",
        "--tmpfs", "/var/lib/postgresql/data:size=640m,mode=1777",
        "--entrypoint", "sh", image, "-ec",
        "initdb -U odoo -D /var/lib/postgresql/data/qa --encoding=UTF8 --locale=C >/dev/null; "
        "exec postgres -D /var/lib/postgresql/data/qa -c listen_addresses= -k /tmp",
    ).decode().strip()
    target = ["exec", "-e", "PGHOST=/tmp", container]
    try:
        for _ in range(60):
            if not subprocess.run(["docker", *target, "pg_isready", "-U", "odoo", "-d", "postgres"],
                                  capture_output=True, timeout=10).returncode:
                break
            time.sleep(.5)
        else:
            raise TimeoutError("Temporary PostgreSQL did not start")
        docker(*target, "createdb", "-U", "odoo", "waveacross")
        yield container
    finally:
        docker("stop", "--time", "5", container)


def snapshot(container, *options):
    statements = [f"SELECT row_to_json(t)::text FROM waveacross_{table} t ORDER BY id;"
                  for table in ("organization", "membership", "publication", "revision_draft", "call", "followup")]
    return docker("exec", container, "psql", *options, "-XAtq", "-v", "ON_ERROR_STOP=1",
                  "-U", "odoo", "-d", "waveacross", "-c", "\n".join(statements))


def attachments(container, *options):
    sql = """SELECT json_build_array(id, store_fname, file_size, checksum)
             FROM ir_attachment WHERE store_fname IS NOT NULL ORDER BY id"""
    rows = docker("exec", container, "psql", *options, "-XAtq", "-v", "ON_ERROR_STOP=1",
                  "-U", "odoo", "-d", "waveacross", "-c", sql)
    return [json.loads(row) for row in rows.splitlines()]


def restore_files(archive, rows):
    # Restore only regular objects referenced by this QA database. Never unpack arbitrary paths.
    if not rows:
        raise ValueError("No file-backed attachments in the QA database")
    with TemporaryDirectory() as directory, tarfile.open(fileobj=io.BytesIO(archive)) as store:
        restored = {}
        for _, name, size, checksum in rows:
            if not re.fullmatch(r"[0-9a-f]{2}/[0-9a-f]{40}", name):
                raise ValueError("Unexpected attachment storage path")
            if name not in restored:
                try:
                    member = store.getmember("./" + name)
                except KeyError:
                    raise ValueError("Missing attachment in QA filestore backup") from None
                if not member.isfile() or member.size != size:
                    raise ValueError("Invalid attachment in QA filestore backup")
                path = Path(directory) / name
                path.parent.mkdir(exist_ok=True)
                with store.extractfile(member) as data:
                    path.write_bytes(data.read())
                # Match Odoo's ir.attachment content identifier.
                restored[name] = (path.stat().st_size, hashlib.sha1(path.read_bytes(), usedforsecurity=False).hexdigest())
            if restored[name] != (size, checksum):
                raise ValueError("Restored attachment differs from the QA database")
        return len(restored)


def verify(port, path, container):
    project = check_qa(port, path, container)
    source = project + "-db-1"
    label = '{{index .Config.Labels "com.docker.compose.project"}}'
    if docker("inspect", "--format", label, source).decode().strip() != project:
        raise ValueError("The database container must belong to the same QA project")
    image = docker("inspect", "--format", "{{.Image}}", source).decode().strip()
    frozen = frozen_libraries(path) if path is not None else set()
    original = snapshot(source)
    index = attachments(source)
    with temporary_postgres(image) as target:
        archive = docker("exec", source, "pg_dump", "-Fc", "--no-owner", "--no-acl", "-U", "odoo", "waveacross")
        files = docker("exec", container, "tar", "-C", "/var/lib/odoo/filestore/waveacross", "-cf", "-", ".")
        docker("exec", "-i", target, "pg_restore", "-h", "/tmp", "-U", "odoo", "-d", "waveacross",
               "--no-owner", "--no-acl", "--exit-on-error", data=archive)
        if not original or snapshot(target, "-h", "/tmp") != original or original != snapshot(source):
            raise ValueError("Research records changed during backup or restore")
        restored = attachments(target, "-h", "/tmp")
        if index != restored or index != attachments(source):
            raise ValueError("Attachment index changed during backup or restore")
        count = restore_files(files, restored)
        print(f"Restored {count} distinct files for {len(restored)} QA attachments.")
        owners = docker("exec", target, "psql", "-h", "/tmp", "-U", "odoo", "-d", "waveacross", "-XAtq", "-c",
                        """SELECT DISTINCT o.external_key FROM waveacross_organization o
                           JOIN waveacross_publication p ON o.id=p.organization_id""")
        if not frozen.issubset(owners.decode().splitlines()):
            raise ValueError("A frozen organization has no restored ledger")
    print(f"Restored QA organizations, memberships, editions, drafts, meetings and reminders agree. {len(frozen)} libraries remain frozen.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--source-db", type=Path, help="Omit only for native-only QA")
    parser.add_argument("--container", required=True)
    args = parser.parse_args()
    verify(args.port, args.source_db, args.container)
