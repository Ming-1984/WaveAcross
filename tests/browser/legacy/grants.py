"""Issue disposable credentials for the legacy room fixture."""
import argparse
import json
from pathlib import Path
import os
import sys
from tempfile import gettempdir

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "apps" / "workbench"))
from room import Room, default_path

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=default_path())
    parser.add_argument("--org", default=os.getenv("OM_ORG_ID","local"))
    commands = parser.add_subparsers(dest="command", required=True)
    issue = commands.add_parser("issue")
    issue.add_argument("--kind", choices=["person","agent"], required=True)
    issue.add_argument("--name", required=True)
    commands.add_parser("revoke").add_argument("id")
    args = parser.parse_args()
    if Path(gettempdir()).resolve() not in args.db.resolve().parents:
        parser.error("Use a temporary QA database")
    room = Room(args.db,args.org)
    if args.command == "issue":
        grant_id, bearer = room.issue(args.kind,args.name)
        print(json.dumps({"grant_id":grant_id,"token":bearer}))
    else:
        print("已撤销" if room.revoke(args.id) else "未找到授权")

