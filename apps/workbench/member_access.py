"""Member-facing projections for one authenticated organization."""
from datetime import datetime, timezone
from hashlib import sha256
import json
from urllib.parse import urlencode

from wecom_archive import wecom_status


def coverage_state(feed, conf, instance_org, active_org):
    if active_org != instance_org:
        return {"bound": False, "items": []}
    items = []
    with feed.lock:
        for provider in ("tencent", "feishu"):
            coverage = feed.coverage.get(provider, {})
            state = coverage.get("state", "waiting") if feed.configured(provider) else "unconfigured"
            item = {"provider": provider, "state": state if state in {
                "unconfigured", "waiting", "ready", "denied", "retry"} else "unknown"}
            if state == "ready":
                for time_key in ("from", "through"):
                    if coverage.get(time_key):
                        item[time_key] = coverage[time_key]
                if coverage.get("unavailable"):
                    item["partial"] = True
            items.append(item)
    archive = wecom_status(conf.get("OM_WECOM_ARCHIVE_DB"), active_org)
    wecom = {"provider": "wecom", "state": archive["state"]}
    if archive.get("lastSyncAt"):
        wecom["through"] = datetime.fromtimestamp(archive["lastSyncAt"], timezone.utc).isoformat()
    if archive.get("historyGap"):
        wecom["historyGap"] = True
    items.append(wecom)
    return {"bound": True, "items": items}


def snapshot(active_room, actor, org_name, origin):
    """Export only the published version and its approved excerpts, in one read transaction."""
    evidence, topics = [], []
    for card in active_room.findings(include_evidence=True):
        topic, version = card["topic"], card["version"]
        link = origin + "/room?" + urlencode({"org": active_room.org, "topic": topic, "version": version})
        ids = []
        for index, item in enumerate(card.get("evidence", [])):
            if item.get("share_status") == "withheld":
                continue
            ident = f"{topic}:{version}:{index+1}"
            ids.append(ident)
            excerpt = {"id": ident, "topic": topic, "name": item["name"], "kind": "组织共享摘录",
                       "body": item["excerpt"], "locator": item["locator"], "link": link}
            if item.get("source_status"):
                excerpt["source_status"] = item["source_status"]
            evidence.append(excerpt)
        topics.append({"id": topic, "version": version, "publication_status": "published",
                       **{name: card[name] for name in ("title", "finding", "conditions", "next")},
                       "versions": [{"number": version, "finding": card["finding"], "date": card["at"]}],
                       "evidence_ids": ids, "link": link})
    scope = json.dumps([active_room.org, actor["id"]], ensure_ascii=False).encode()
    return {"format": "openminutes.snapshot/1", "kind": "static_export", "contents": "current_publications",
            "generated_at": datetime.now(timezone.utc).isoformat(), "scope_id": sha256(scope).hexdigest(),
            "scope": org_name, "member": actor["name"], "meetings": [], "topics": topics,
            "evidence": evidence, "changes": []}
