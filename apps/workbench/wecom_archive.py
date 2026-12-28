"""Private enterprise worker for one explicitly approved internal WeCom group."""
import argparse
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
import sys
import time

from wecom_finance import FinanceClient, FinanceError


WINDOW = 5 * 86400
MAX_SEQ = (1 << 64) - 1
SCHEMA = """
CREATE TABLE IF NOT EXISTS wecom_config (
    slot INTEGER PRIMARY KEY CHECK(slot=1), org TEXT NOT NULL, corp TEXT NOT NULL,
    room TEXT NOT NULL, enabled INTEGER NOT NULL, since_ms INTEGER NOT NULL,
    cursor TEXT NOT NULL, revision INTEGER NOT NULL, checked INTEGER,
    failed INTEGER NOT NULL, gap INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS wecom_text (
    msgid TEXT PRIMARY KEY, at_ms INTEGER NOT NULL, content TEXT, withdrawn INTEGER NOT NULL
);
"""


def connect(path, mode="rw"):
    db = sqlite3.connect(Path(path).resolve().as_uri() + "?mode=" + mode, uri=True, timeout=10)
    db.row_factory = sqlite3.Row
    if mode != "ro":
        db.execute("PRAGMA secure_delete=ON")
    return db


def enable(path, org, corp, room, notice_confirmed, now_ms=None):
    if not notice_confirmed or not all(isinstance(v, str) and v.strip() for v in (org, corp, room)):
        raise ValueError("需要组织、企业、内部群和员工告知确认")
    stamp = int(time.time()*1000) if now_ms is None else now_ms
    with closing(connect(path, "rwc")) as db, db:
        db.executescript(SCHEMA)
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT * FROM wecom_config").fetchone()
        if row:
            if (row["org"], row["corp"], row["room"]) != (org, corp, room):
                raise ValueError("每个组织、企业和内部群组合需要独立台账")
            if not row["enabled"]:
                db.execute("""UPDATE wecom_config SET enabled=1,since_ms=?,checked=NULL,
                              cursor='0',revision=revision+1,failed=0,gap=0""", (stamp,))
        else:
            db.execute("INSERT INTO wecom_config VALUES(1,?,?,?,1,?,'0',0,NULL,0,0)",
                       (org, corp, room, stamp))


def disable(path):
    with closing(connect(path)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("UPDATE wecom_config SET enabled=0,revision=revision+1,checked=NULL,cursor='0',gap=0")
        db.execute("DELETE FROM wecom_text")


def wecom_status(path, org, now=None):
    empty = dict(state="unconfigured", active=False, received=0, withdrawn=0,
                 lastSyncAt=None, historyGap=False)
    if not path:
        return dict(empty, setup="missing-path")
    if not Path(path).is_file():
        return dict(empty, setup="missing-ledger")
    now = int(time.time()) if now is None else now
    try:
        with closing(connect(path, "ro")) as db:
            db.execute("BEGIN")
            row = db.execute("SELECT enabled,checked,failed,gap FROM wecom_config WHERE org=?", (org,)).fetchone()
            if not row:
                return dict(empty, setup="unbound")
            if not row["enabled"]:
                return dict(empty, state="disabled")
            checked = row["checked"]
            status = dict(empty, lastSyncAt=checked, historyGap=bool(row["gap"] or
                          (checked is not None and now-checked > WINDOW)))
            if row["failed"]:
                return dict(status, state="unavailable")
            if checked is None:
                return dict(status, state="awaiting")
            if now-checked > 180:
                return dict(status, state="stale")
            counts = db.execute("SELECT withdrawn,count(*) FROM wecom_text GROUP BY withdrawn")
            totals = dict(counts)
            return dict(status, state="active", active=True, received=totals.get(0, 0), withdrawn=totals.get(1, 0))
    except (sqlite3.Error, OSError):
        return dict(empty, state="unavailable")


def project(row, room, members, since_ms):
    source_id, stamp = row["msgid"], row["msgtime"]
    if not isinstance(source_id, str) or not source_id or type(stamp) is not int:
        raise FinanceError("Invalid message envelope")
    if stamp < since_ms:
        return None
    target = row.get("roomid")
    if row.get("action") == "recall" and row.get("msgtype") == "revoke":
        original = row["revoke"]["pre_msgid"]
        if not isinstance(original, str) or not original:
            raise FinanceError("Invalid recall identifier")
        return ("withdraw" if target == room else "withdraw-existing", original, stamp, None)
    if (target == room and row.get("action") == "send" and row.get("msgtype") == "text"
            and row["from"] in members):
        body = row["text"]["content"]
        if not isinstance(body, str):
            raise FinanceError("Invalid text message")
        return ("receive", source_id, stamp, body)
    return None


def sync_once(path, client_factory=FinanceClient, clock=time.time):
    """Drain to an empty upstream page. Each page and its cursor commit together."""
    with closing(connect(path)) as db:
        row = db.execute("SELECT * FROM wecom_config WHERE enabled=1").fetchone()
        if not row:
            return False
        revision, cursor = row["revision"], int(row["cursor"])
        client = None
        try:
            client = client_factory(row["corp"])
            while True:
                members = client.internal_members(row["room"])
                page = client.page(cursor)
                changes = []
                next_cursor = cursor
                for item in page:
                    seq = item["seq"]
                    if type(seq) is not int or not cursor < seq <= MAX_SEQ:
                        raise FinanceError("Unexpected archive sequence")
                    next_cursor = max(seq, next_cursor)
                    if item["msgid"].endswith(("_external", "_updown_stream")):
                        continue
                    change = project(client.decode(item), row["room"], members, row["since_ms"])
                    if change:
                        changes.append(change)
                now = int(clock())
                last_coverage = row["checked"] if row["checked"] is not None else row["since_ms"] // 1000
                with db:
                    db.execute("BEGIN IMMEDIATE")
                    updated = db.execute("""UPDATE wecom_config SET cursor=?,revision=revision+1,
                        checked=CASE WHEN ? THEN ? ELSE checked END,failed=0,gap=max(gap,?)
                        WHERE enabled=1 AND revision=?""",
                        (str(next_cursor), int(not page), now, int(now-last_coverage > WINDOW), revision))
                    if not updated.rowcount:
                        return False
                    for action, ident, stamp, body in changes:
                        if action == "receive":
                            db.execute("INSERT OR IGNORE INTO wecom_text VALUES(?,?,?,0)", (ident, stamp, body))
                        elif action == "withdraw-existing":
                            db.execute("UPDATE wecom_text SET withdrawn=1,content=NULL WHERE msgid=?", (ident,))
                        else:
                            db.execute("""INSERT INTO wecom_text VALUES(?,?,NULL,1) ON CONFLICT(msgid)
                                          DO UPDATE SET content=NULL,withdrawn=1""", (ident, stamp))
                revision += 1
                cursor = next_cursor
                if not page:
                    return True
        except Exception:
            with db:
                db.execute("UPDATE wecom_config SET failed=1 WHERE enabled=1 AND revision=?", (revision,))
            raise
        finally:
            if client is not None:
                client.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", default=os.getenv("OM_WECOM_ARCHIVE_DB"))
    commands = parser.add_subparsers(dest="command", required=True)
    grant = commands.add_parser("enable")
    for key in ("org", "corp", "room"):
        grant.add_argument("--"+key, required=True)
    grant.add_argument("--notice-confirmed", action="store_true", required=True)
    commands.add_parser("disable")
    commands.add_parser("status").add_argument("--org", required=True)
    commands.add_parser("sync").add_argument("--watch", action="store_true")
    args = parser.parse_args()
    if not args.db:
        parser.error("请设置 OM_WECOM_ARCHIVE_DB 或 --db")
    os.umask(0o077)
    if args.command == "enable":
        enable(args.db, args.org, args.corp, args.room, args.notice_confirmed)
    elif args.command == "disable":
        disable(args.db)
    elif args.command == "status":
        print(json.dumps(wecom_status(args.db, args.org)))
    else:
        while True:
            try:
                if not sync_once(args.db):
                    return
            except Exception as exc:
                if not args.watch:
                    raise
                print("企微同步暂停：" + type(exc).__name__, file=sys.stderr, flush=True)
            if not args.watch:
                return
            time.sleep(60)


if __name__ == "__main__":
    try:
        main()
    except (Exception, KeyboardInterrupt) as exc:
        print("企微操作未完成：" + type(exc).__name__, file=sys.stderr)
        sys.exit(1)
