from datetime import datetime, timedelta, timezone
from http.client import HTTPConnection, HTTPException
import json
from pathlib import Path
import re
from time import monotonic
from urllib.parse import urlencode, urlsplit
from zoneinfo import ZoneInfo

from odoo import fields, http
from odoo.addons.portal.controllers.portal import CustomerPortal
from odoo.exceptions import UserError
from odoo.http import request
from odoo.http.session import STORED_SESSION_BYTES
from odoo.tools import api_key
from werkzeug.exceptions import BadRequest, Forbidden, NotFound, ServiceUnavailable

from odoo.addons.portal.controllers.portal import pager

from .contacts import member_name
from .edition_reader import changed_fields
from .measurement import highlights
from .topic_ranking import rank_evidence
from .verification import CITATION_LABELS, FREE_CLAIM, NOTICE_LISTS, revision as evidence_revision


PRIVATE = [("Cache-Control", "private, no-store")]
STATUS = {"observed": "最近已收录", "superseded": "来源已有新版", "withdrawn": "来源已撤回",
          "denied": "最近未获读取许可", "expired": "已超过原文读取窗口", "unknown": "来源状态待核验"}
TOPIC = re.compile(r"[A-Za-z0-9_-]{1,100}")


def secure_model_page():
    http_request = request.httprequest
    return http_request.is_secure or http_request.host.partition(":")[0] in ("127.0.0.1", "localhost")


def personal_pi_allowed(env, org):
    """Also checked between batches outside the HTTP request context."""
    return env["ir.config_parameter"].sudo().get_bool("waveacross.pi_deepseek." + org.external_key, False)


def agent_scopes(membership):
    return {kind: f"waveacross.{kind}.{membership}" for kind in ("publications", "briefing", "updates", "research")}


def annotate_member_topics(env, member, items):
    offers = env["waveacross.contact"]._summaries(member, items, include_calls=True, personal=True)
    env["waveacross.verification"]._map_origins(member, items, offers=offers)
    for row in items:
        if row.get("contact", {}).get("incoming"):
            row["incoming_href"] = topic_url(member.organization_id, row["topic"], row["version"]) + "&people=incoming#contacts"


def agent_updates(member, after, *, briefing=False):
    """Expose current actions, never the contents of private invitations or recordings."""
    org = member.organization_id
    env = member.env(user=member.user_id.id, su=False)
    page = cards(org, after)
    if page["items"]:
        annotate_member_topics(env, member, page["items"])
    items = []
    for row in page["items"]:
        actions = []
        if row.get("contact", {}).get("incoming"):
            actions.append({"kind": "invitation", "count": row["contact"]["incoming"], "href": row["incoming_href"]})
        if row.get("challenges") or row.get("comparisons"):
            actions.append({"kind": "evidence_changed", "count": len(row.get("challenges", [])) + len(row.get("comparisons", [])),
                            "href": row["href"]})
        if row.get("contribution"):
            actions.append({"kind": "contribution_adopted", "count": 1, "href": row["href"]})
        if actions:
            items.append({**{key: row[key] for key in ("topic", "version", "title")}, "actions": actions})
    inbox = []
    result = {"organization": org.name, "items": items, "inbox": inbox, "next": page["next"]}
    if not after:
        home = "/my/waveacross/workspace?" + urlencode({"org": org.external_key})
        reviews = env["waveacross.source.message"]._review_queue(member, personal_only=True)
        recordings = env["waveacross.recording.alert"]._unread_count(member)
        if reviews:
            inbox.append({"kind": "review_suggestions", "count": len(reviews), "href": home + "#suggested-evidence"})
        if briefing:
            result["review_candidates"] = [{
                "topic": review["topic"], "version": review["version"], "title": review["title"],
                "reason": "watched_version" if review["watching"] else "assigned_verification",
                "sent_at": review["sent_at"], "href": review["original"],
            } for review in reviews]
        if recordings:
            inbox.append({"kind": "private_recordings", "count": recordings, "href": home + "#new-recordings"})
    return result


def device_identifier():
    # Same non-authenticating identifier as res.device.log, stable through soft rotation.
    return request.session.sid[:STORED_SESSION_BYTES]


def published(org, resource, params=None):
    if resource.startswith(("findings", "digests/")):
        ledger = org.env["waveacross.publication"].sudo()
        if ledger._owns(org):
            if resource == "findings":
                return ledger._directory(org, params or {})
            kind, topic = resource.split("/", 1)
            if kind == "findings":
                return ledger._read_topic(org, topic, params or {})
            data = ledger._digest(org, topic, **params)
            if org.native_meetings:
                return data
            return {**data, **_legacy(org, "meetings/" + topic, params)}
    return _legacy(org, resource, params)


def _legacy(org, resource, params):
    path = "/v1/organizations/%s/%s" % (org.external_key, resource)
    if params:
        path += "?" + urlencode(params)
    conn = HTTPConnection("publications", 8877, timeout=5)
    try:
        token = Path("/run/secrets/publication_service").read_text().strip()
        conn.request("GET", path, headers={"Authorization": "Bearer " + token})
        response = conn.getresponse()
        if response.status == 404:
            raise NotFound()
        if response.status == 400:
            raise BadRequest()
        if response.status != 200:
            raise ServiceUnavailable()
        body = response.read(1_000_001)
        if len(body) > 1_000_000:
            raise ServiceUnavailable()
        return json.loads(body)
    except (OSError, HTTPException, ValueError) as exc:
        raise ServiceUnavailable() from exc
    finally:
        conn.close()


def meeting_id(value):
    return value if isinstance(value, str) and re.fullmatch(r"[1-9][0-9]{0,18}", value) else ""


def topic_url(org, topic, version=None):
    url = "/my/waveacross/research/%s/%s" % (org.external_key, topic)
    return url + ("?" + urlencode({"version": version}) if version else "")


def invitation_url(edition_url, invitation):
    return f"{edition_url}&invitation={invitation}#invitation"


def visible_evidence(source):
    return (source.get("excerpt") and source.get("share_status") != "withheld"
            and source.get("source_status") in (None, "observed"))


def detail(org, topic, version, before="0"):
    if not TOPIC.fullmatch(topic):
        raise NotFound()
    data = published(org, "findings/" + topic, {"version": version, "before": before})
    # Keep a reviewed judgment when its source changes. A prior edition's
    # citations remain available for comparison, but cannot fill the gap.
    sources = data.get("evidence", [])
    current = [source for source in sources if not source.get("from_version")]
    data["needs_review"] = bool(sources) and (not current or not all(map(visible_evidence, current)))
    data["href"] = topic_url(org, topic, data["version"])
    return data


def compare_edition(org, data, baseline):
    """Compare two readable projections of one topic under the same current head."""
    if not 0 < baseline < data["version"]:
        return None
    try:
        prior = detail(org, data["topic"], baseline)
    except NotFound:
        # Imported histories may begin at any version. Never infer missing changes.
        return None
    if prior["current_version"] != data["current_version"]:
        raise ServiceUnavailable()
    return {"version": prior["version"], "href": prior["href"], "needs_review": prior["needs_review"],
            "fields": changed_fields(prior, data)}


def local_time(value):
    if not value:
        return ""
    stamp = datetime.fromisoformat(value) if isinstance(value, str) else value
    local = (stamp if stamp.tzinfo else stamp.replace(tzinfo=timezone.utc)).astimezone(ZoneInfo(request.env.user.tz or "UTC"))
    return local.strftime("%Y-%m-%d %H:%M %Z")


def cards(org, after):
    data = published(org, "findings", {"after": after} if after else None)
    for row in data["items"]:
        row["href"] = topic_url(org, row["topic"], row["version"])
    return data


def current_topics(org, entries, visible):
    return resolve_topics(org, visible, entries["items"]) if entries and entries["bound"] else {}


def resolve_topics(org, visible, known=()):
    current = {c["topic"]: c for c in known}
    missing = sorted({r.topic for r in visible if r.topic and r.topic not in current})
    for start in range(0, len(missing), 30):
        try:
            data = published(org, "findings", {"topics": ",".join(missing[start:start + 30])})
        except (BadRequest, NotFound, ServiceUnavailable):
            # Keep local calls and recordings available during a publisher upgrade.
            break
        else:
            current.update((c["topic"], c) for c in data["items"])
    return current


def discussion_card(room, member, entries=None):
    """Look up the current edition even if it is outside the first directory page."""
    origin = room._discussion_origin(member)
    if not origin:
        return None
    org = member.organization_id
    try:
        if entries is None:
            items = published(org, "findings", {"topics": origin.topic})["items"]
            card = next((item for item in items if item["topic"] == origin.topic), None)
        else:
            card = next((item for item in entries["items"] if item["topic"] == origin.topic), None)
            if not card:
                card = detail(org, origin.topic, 0)
    except (BadRequest, NotFound, ServiceUnavailable):
        # An unavailable catalog must not prevent entry to a Discuss room.
        return None
    if not card:
        return None
    href = topic_url(org, origin.topic, card["version"])
    if not room.agenda_id and card["version"] == origin.version:
        href = invitation_url(href, origin.id)
    return dict(card, href=href, started_version=origin.version)


def matching_enabled(env):
    return env["ir.config_parameter"].sudo().get_bool("waveacross.topic_matching")


def topic_contacts(model, member, topic, version, page=1, meeting="", *, citations=(), invitation="", incoming_only=False):
    if incoming_only:
        pairs = model._visible(member, [topic], version=version, incoming_only=True)
        mine = offers = pairs.browse()
        matched, partner = {}, None
    else:
        mine, pairs, offers = model._for_topic(member, topic, version)
        # Keep a single invitation action beside the evidence that prompted it.
        matched = model._participants(member, citations, offers=offers)
        suggested = {offer.id for offer, _ in matched.values()}
        partner = model._edition_partner(member, topic, version, offers)
        offers = offers.filtered(lambda r: r.id not in suggested)
        if partner and partner[0] in offers:
            offers = partner[0] | offers
    params = {"version": version, "people": "incoming" if incoming_only else 1}
    if meeting:
        params["meeting"] = meeting
    size = 8
    focus = None
    if invitation:
        for index, pair_id in enumerate(pairs.ids):
            if str(pair_id) == invitation:
                focus = pair_id
                page = index // size + 1
                break
    pages = pager(topic_url(member.organization_id, topic), len(pairs) + len(offers),
                  page=page, step=size, url_args=params)
    start = pages["offset"]
    # Resolve names and render forms only for this page, including on mobile.
    visible = (pairs + offers)[start:start + size]
    return {
        "name": member_name(member), "mine": mine.id, "pager": pages, "total": len(offers),
        "invitation": focus, "invitation_missing": bool(invitation and not focus), "incoming_only": incoming_only,
        "participants": {ref: {"id": o.id, "role": role, "name": member_name(o.member_id)}
                         for ref, (o, role) in matched.items()},
        "offers": [dict(id=r.id, name=member_name(r.member_id),
                        **({"basis": partner[1], "href": partner[2]} if partner and r == partner[0] else {}))
                   for r in visible if not r.recipient_id],
        "requests": [{"id": r.id, "name": member_name(r._other(member)), "state": r.state,
                      "incoming": r.recipient_id == member, "room": r.call_id.id,
                      "ended": bool(r.call_id.ended_at)} for r in visible if r.recipient_id],
    }


def contact_links(member, entries, page):
    model = request.env["waveacross.contact"]
    rows = model._visible(member, inbox=True, limit=7, offset=(page - 1) * 6)
    if page > 1 and not rows:
        return contact_links(member, entries, 1)
    org = member.organization_id
    current = current_topics(org, entries, rows[:6])
    items = []
    for row in rows[:6]:
        card = current.get(row.topic)
        if not card or card["version"] != row.version:
            continue
        status = "等对方回应" if row.member_id == member else "待我回应"
        href = invitation_url(topic_url(org, row.topic, row.version), row.id)
        if row.state == "accepted":
            status = "已接受"
            if row.call_id and row.call_id.organization_id == org:
                status = "会后记录" if row.call_id.ended_at else "查看会议"
                href = f"/my/waveacross/calls/{row.call_id.id}"
        items.append({"href": href,
                      "title": card["title"], "name": member_name(row._other(member)), "status": status})
    return items, page, len(rows) > 6


def challenge_links(member, entries):
    org = member.organization_id
    citations = request.env["waveacross.challenge"]._mine(member).citation_id
    current = current_topics(org, entries, citations)
    eligible = citations.filtered(lambda r: current.get(r.topic, {}).get("version") == r.version)
    links = {}
    live = list(eligible._current_origins(org))
    suggestions = request.env["waveacross.contact"]._participants(member, [r for r, _, _ in live])
    # One link per edition. Prefer counterexamples, then someone who can
    # answer a question about the selected observation.
    live.sort(key=lambda entry: (NOTICE_LISTS[entry[0].report] == "comparisons", entry[0].id not in suggestions))
    for row, _, quote in live:
        key = (row.topic, row.version)
        if key not in links:
            text = " ".join(quote["text"].split())
            links[key] = {
                "title": current[row.topic]["title"], "version": row.version, "challenges": 0, "comparisons": 0,
                "role": suggestions[row.id][1] if row.id in suggestions else None,
                "href": topic_url(org, row.topic, row.version) + f"#report-{row.id}",
                "origin": quote["room"], "excerpt": text[:72] + ("…" if len(text) > 72 else ""),
            }
        links[key][NOTICE_LISTS[row.report]] += 1
    return links


def reminder_anchor(key):
    return "#followup" if key == "all" else "?review=1#request-" + key


def reminder_target(row, current):
    """Resolve a member's reminder using the caller's current authorized topics."""
    if row.topic:
        if row.topic in current:
            org = row.membership_id.organization_id
            card = current[row.topic]
            return card.get("title", ""), topic_url(org, row.topic, card["version"]) + "#followup"
        return None
    return next((target for _, target in meeting_targets(row)), None)


def meeting_targets(rows):
    """Resolve each meeting once per reader, including all their live requests."""
    if not rows:
        return
    org = rows.membership_id.ensure_one().organization_id
    for meeting, group in rows.grouped(lambda r: r.call_id or r.recording_id).items():
        if group[0].call_id:
            if meeting.organization_id != org or not meeting.ended_at:
                continue
            title, path = meeting.name, f"/my/waveacross/calls/{meeting.id}"
            quote = None
        else:
            if meeting.source_id.organization_id != org or not meeting.recording_title:
                continue
            quote = meeting.source_id._citation(meeting.id)
            if not quote:
                continue
            title, path = meeting.recording_title, f"/my/waveacross/recordings/{meeting.id}"
        texts = {}
        if any(r.request_key != "all" for r in group):
            entries = meeting._request_rows(quote) if quote else meeting._request_rows()
            texts = {entry["key"]: entry["text"] for entry in entries}
        for row in group:
            key = row.request_key
            if key == "all" or key in texts:
                label = title if key == "all" else texts[key] + " · " + title
                yield row, (label, path + reminder_anchor(key))


def map_meeting_reminders(member):
    rows = request.env["waveacross.followup"]._mine(member, meetings=True)
    return [
        {**({"callId": row.call_id.id} if row.call_id else {"recordingId": row.recording_id.id}),
         "title": title, "href": href, "request": row.request_key != "all", "followup": row._display()}
        for row, (title, href) in meeting_targets(rows)
    ]


def reminder_item(row, target):
    title, href = target
    return {**row._display(), "href": href, "title": title}


def reminder_links(member, entries, page, due=None):
    """Read one private page plus a lookahead. Never cache a withdrawn title."""
    model = request.env["waveacross.followup"]
    size = 6
    if due is not None:
        start = (page - 1) * size
        if start >= len(due):
            start, page = 0, 1
        return [reminder_item(*pair) for pair in due[start:start + size]], page, len(due) > start + size
    rows = model._mine(member, limit=size + 1, offset=(page - 1) * size)
    if page > 1 and not rows:
        page = 1
        rows = model._mine(member, limit=size + 1)
    visible = rows[:size]
    org = member.organization_id
    current = current_topics(org, entries, visible)
    items = []
    for row in visible:
        if target := reminder_target(row, current):
            items.append(reminder_item(row, target))
    return items, page, len(rows) > size


def candidates(org, deadline):
    """Match across the complete directory or give no suggestion."""
    result, after = [], ""
    while True:
        if monotonic() > deadline:
            raise ServiceUnavailable()
        page = cards(org, after)
        for row in page["items"]:
            result.append({k: row[k] for k in ("topic", "version", "title", "finding", "conditions")})
        if not page["next"]:
            return result
        if page["next"] <= after:
            raise ServiceUnavailable()
        after = page["next"]


def evidence_candidates(org, deadline):
    ledger = org.env["waveacross.publication"]
    if ledger.sudo()._owns(org):
        return [card for _, card in ledger._match_choices(org)]
    return candidates(org, deadline)


def evidence_check(stamp):
    """A visible tab can validate the page without receiving a second copy of the evidence."""
    current = request.httprequest.headers.get("X-WaveAcross-Evidence")
    return request.make_response("", headers=PRIVATE, status=204 if stamp == current else 409)


def meeting_page(template, fragment, scope, values):
    """Only replace a pending summary while the rest of this reader's page still matches."""
    values["topic_url"] = topic_url
    base = evidence_revision(scope)
    proposal = values.get("first_form")
    if values.get("pending"):
        state = "retrying" if values.get("retrying") else "pending"
    else:
        state = evidence_revision([values["card"], values["request_rows"], values.get("retry"),
                                   proposal and proposal["stamp"]])
    stamp = values["live_stamp"] = f"{base}.{state}"
    previous = request.httprequest.headers.get("X-WaveAcross-Evidence")
    if previous is not None:
        if previous == stamp or previous not in (f"{base}.pending", f"{base}.retrying"):
            return evidence_check(stamp)
        template = fragment
    return request.render("waveacross_workspace." + template, values,
                          headers=PRIVATE + [("Referrer-Policy", "no-referrer")])


def citation_stamp(member, quote, enabled, rows, suggestion=None):
    # Ignore display order and UI-only decorations. Include matches from later pages.
    visible = sorted((row["topic"], row["version"], row["title"], row["finding"], row.get("conditions"))
                     for row in rows)
    return evidence_revision([member.id, quote["revision"], quote["room"], enabled, visible, suggestion])


def citation_form(origin, member, message_id, after, revision, *, source_message=None, passage=""):
    """Render the same member-controlled preview and review form for both origins."""
    quote = origin._citation(message_id)
    if not quote:
        raise NotFound()
    org = member.organization_id
    recording = bool(source_message and source_message.recording_title)
    # The old revision identifies what the reader followed. It never authorizes
    # access or retrieves a historical copy. Read only the live source above.
    original = request.httprequest.args.get("original")
    if original is not None and request.httprequest.method == "GET":
        expected_reply = request.httprequest.args.get("reply") if origin._name == "waveacross.call" else None
        feishu_reply = bool(source_message and source_message.feishu_parent_key)
        reply = source_message._feishu_parent_quote() if feishu_reply else None
        if expected_reply:
            reply = origin._reply_quote(message_id)
        changed = original != quote["revision"]
        review = source_message._original_review(member, reply) if source_message and not changed else None
        signature = [member.id, quote["revision"], quote["room"]]
        if expected_reply or feishu_reply:
            signature.append(reply and reply["revision"])
        if review:
            signature.append(review["review_stamp"])
        stamp = evidence_revision(signature)
        if "X-WaveAcross-Evidence" in request.httprequest.headers:
            return evidence_check(stamp)
        external = origin._name == "waveacross.source"
        context = (f"/my/waveacross/sources?org={org.external_key}&" if external
                   else f"/my/waveacross/calls/{origin.id}?")
        context_url = f"{context}before={message_id + 1}#message-{message_id}"
        reply_changed = bool(expected_reply and (not reply or reply["revision"] != expected_reply))
        focus = None
        if recording:
            context_url = f"/my/waveacross/recordings/{message_id}"
            # Line numbers only describe the cited revision. Never mark the
            # same position in an edited document as the original observation.
            number = request.httprequest.args.get("line", type=int)
            if number and not changed:
                lines = quote["text"].split("\n")
                if 0 < number <= len(lines) and lines[number - 1].strip():
                    focus = dict(number=number, text=lines[number - 1],
                                 before="".join(t + "\n" for t in lines[:number - 1]),
                                 after="".join("\n" + t for t in lines[number:]))
        # A cited line already has its own marker. Otherwise show the exact
        # clauses this member is being asked to compare with the edition.
        comparison = review and not focus and review["comparison"]
        if comparison:
            quote["parts"] = highlights(quote["text"], comparison)
        return request.render("waveacross_workspace.original_message", {
            "organization": org, "quote": quote, "live_stamp": stamp,
            "changed": changed, "local_time": local_time, "focus": focus,
            "reply_changed": reply_changed, "reply": None if reply_changed else reply,
            "feishu_reply": feishu_reply,
            "context_url": context_url, "recording": recording,
            "external": external, "origin": origin, "labels": CITATION_LABELS,
            "hint": comparison and comparison["hint"],
            "match": dict(review, href=topic_url(org, review["topic"], review["version"])) if review else None,
            "claims": {review["topic"]: review["claim"]} if review and review["claim"] else {},
        }, headers=PRIVATE + [("Referrer-Policy", "no-referrer")])
    try:
        entries = cards(org, after)
    except ServiceUnavailable:
        entries = None
    enabled = bool(entries and (after or len(entries["items"]) > 1) and origin._matching_enabled())
    page_keys = {row["topic"] for row in entries["items"]} if entries else set()
    suggestion = None
    if not after and entries and source_message and origin.auto_matching:
        suggestion = source_message._suggestions(org, viewer=member, messages=source_message).get(message_id)
    suggestion_stamp = (suggestion["topic"], suggestion["version"], suggestion["comparison"]) if suggestion else None
    if request.httprequest.method == "GET" and "X-WaveAcross-Evidence" in request.httprequest.headers:
        if entries is None:
            raise ServiceUnavailable()
        extras = request.httprequest.headers.get("X-WaveAcross-Extra-Topics", "")
        keys = extras.split(",") if extras else []
        if len(keys) > 5 or not all(TOPIC.fullmatch(k) for k in keys):
            raise BadRequest()
        rows = list(entries["items"])
        rows.extend(detail(org, k, 0) for k in keys if k not in page_keys)
        return evidence_check(citation_stamp(member, quote, enabled, rows, suggestion_stamp))
    mentioned = set()
    nearby = []
    match, notice, hint = None, "", None
    if not after and entries and origin._name == "waveacross.call" and request.httprequest.method == "GET":
        discussion = discussion_card(origin, member, entries)
        if discussion:
            if discussion["started_version"] == discussion["version"]:
                match = discussion
                items = entries["items"]
                items[:] = [match] + [item for item in items if item["topic"] != match["topic"]]
            else:
                notice = ("会议发起时是 v%s，当前是 v%s。请核对新版后再选择议题。"
                          % (discussion["started_version"], discussion["version"]))
    if suggestion and request.httprequest.method == "GET":
        key = suggestion["topic"]
        items = entries["items"]
        match = next((row for row in items if row["topic"] == key), None)
        if match:
            items.remove(match)
        else:
            match = dict(suggestion, href=topic_url(org, key, suggestion["version"]))
        items.insert(0, match)
        comparison = suggestion["comparison"]
        if comparison and match["version"] == suggestion["version"]:
            hint = comparison["hint"]
            quote["parts"] = highlights(quote["text"], comparison)
    if request.httprequest.method == "POST" and entries and entries["items"]:
        retry_url = request.httprequest.path + ("?" + urlencode({"passage": passage, "after": after}) if passage else "")
        if not enabled or revision != quote["revision"]:
            return request.redirect(retry_url, code=303)
        deadline = monotonic() + 40
        try:
            rows = evidence_candidates(org, deadline)
            index, named = rank_evidence(org, quote["text"], rows, deadline, nearby=nearby)
        except (HTTPException, OSError, KeyError, ValueError, TypeError, OverflowError, ServiceUnavailable):
            rows, index, named = None, None, []
            notice = "本地匹配暂时不可用，可以手动选择。"
        # Recheck even the off-page competitors before returning an answer.
        with request.env.registry.cursor() as cursor:
            fresh = request.env(cr=cursor)
            current = ResearchWorkspace._trusted(request.env.uid, env=fresh, organization_id=org.id)
            if not current:
                raise NotFound()
            live = origin.with_env(fresh).sudo()
            if (
                not live._matching_enabled()
                or live._citation(message_id) != quote
                or cards(current.organization_id, after) != entries
                or (rows is not None and rows != evidence_candidates(current.organization_id, deadline))
            ):
                return request.redirect(retry_url, code=303)
        if rows is not None:
            # Preserve the page cursor and revalidate off-page choices like any other visible row.
            featured = [rows[index]] if index is not None else named[:5] or nearby
            leading = [dict(card, href=topic_url(org, card["topic"], card["version"])) for card in featured]
            keys = {card["topic"] for card in leading}
            entries["items"] = leading + [c for c in entries["items"] if c["topic"] not in keys]
            if index is not None:
                match = leading[0]
            elif nearby:
                notice = "有 %s 个相近议题，请核对适用条件。" % len(nearby)
            else:
                mentioned = keys
                notice = ("原文提到多个议题，请选择要关联的议题。" if len(named) > 1
                          else "没有明确匹配，请手动选择议题。")
    claims = {}
    if entries and entries["items"]:
        cards_by_topic = {c["topic"]: c["version"] for c in entries["items"]}
        for task in request.env["waveacross.verification"]._open_claims(member, cards_by_topic):
            if cards_by_topic[task.topic] == task.version:
                claims[task.topic] = task.id
    return request.render(
        "waveacross_workspace.cite",
        {
            "passage": passage,
            "next_page": "?" + urlencode(dict(after=entries["next"], **({"passage": passage} if passage else {})))
                         if entries and entries["next"] else "",
            "origin": origin,
            "external": origin._name == "waveacross.source",
            "live_stamp": citation_stamp(member, quote, enabled, entries["items"], suggestion_stamp) if entries else None,
            "extra_topics": ",".join(row["topic"] for row in entries["items"] if row["topic"] not in page_keys)
                            if entries else "",
            "quote": quote,
            "organization": org,
            "entries": entries,
            "labels": CITATION_LABELS,
            "claims": claims,
            "matching": enabled,
            "mentioned": mentioned,
            "nearby": {row["topic"] for row in nearby},
            "match": match,
            "hint": hint,
            "notice": notice,
            "local_time": local_time,
        },
        headers=PRIVATE,
        status=200 if entries is not None else 503,
    )

class ResearchWorkspace(http.Controller):
    @staticmethod
    def _trusted(uid, env=None, **selectors):
        authority = request.env if env is None else env
        return authority["waveacross.membership"].sudo().search([
            ("user_id", "=", uid), ("user_id.active", "=", True), ("state", "=", "trusted"),
            ("kind", "=", "internal"), ("organization_id.state", "=", "approved"),
            *[(f, "=", v) for f, v in selectors.items()],
        ], limit=1)

    def _member(self, org):
        member = self._trusted(request.env.uid, **{"organization_id.external_key": org})
        if not member:
            raise NotFound()
        return member

    @http.route("/my/waveacross/recordings/read", type="http", auth="user", methods=["POST"], csrf=True, sitemap=False)
    def read_alerts(self, org, shown="", **kw):
        member = self._member(org)
        # Only mark the rows rendered in this tab. A previously pending
        # transcript may become available after the form was rendered.
        if not re.fullmatch(r"[0-9]{1,10}(?:,[0-9]{1,10}){0,4}", shown):
            raise BadRequest()
        ids = [int(value) for value in shown.split(",") if 0 < int(value) < 2**31]
        request.env["waveacross.recording.alert"]._unread(member, [("id", "in", ids)])._mark_read()
        return request.redirect("/my/waveacross/workspace?" + urlencode({"org": org}) + "#new-recordings", code=303)

    @http.route("/my/waveacross/suggestions", type="http", auth="user", methods=["GET"], sitemap=False)
    def live_suggestions(self, org, **kw):
        member = self._member(org)
        return request.render("waveacross_workspace.review_suggestions", {
            "organization": member.organization_id, "local_time": local_time,
            "suggestions": request.env["waveacross.source.message"]._review_queue(member),
        }, headers=PRIVATE)

    @http.route("/my/waveacross/suggestions/ignore", type="http", auth="user", methods=["POST"], csrf=True, sitemap=False)
    def ignore_suggestion(self, org, message="", basis="", **kw):
        member = self._member(org)
        if not re.fullmatch(r"[1-9][0-9]{0,9}", message) or int(message) >= 2**31:
            raise BadRequest()
        request.env["waveacross.source.message"].browse(int(message))._ignore_match(member, basis)
        return request.redirect("/my/waveacross/workspace?" + urlencode({"org": org}) + "#suggested-evidence", code=303)

    @http.route("/my/waveacross/workspace", type="http", auth="user", methods=["GET"], sitemap=False)
    def workspace(self, org=None, inbox="1", reminders_page="1", contacts_page="1", **kw):
        if not all(re.fullmatch(r"[1-9][0-9]{0,8}", n) for n in (inbox, reminders_page, contacts_page)):
            raise BadRequest()
        memberships = request.env["waveacross.membership"]
        available = memberships._readable_organizations().sorted("name")
        selected = available.filtered(lambda record: record.external_key == org) if org else available[:1]
        if org and not selected:
            raise NotFound()
        invitations = memberships.sudo().search([
            ("user_id", "=", request.env.uid), ("organization_id.state", "=", "approved"),
            "|", ("state", "=", "rules"), "&", ("state", "=", "invited"),
            ("invitation_deadline", ">", fields.Datetime.now()),
        ], order="id desc", limit=5)
        entries = None
        ongoing, reviews, challenges, topics, contributions = [], [], {}, [], {}
        contacts, contact_page, more_contacts = [], 1, False
        devices = request.env["waveacross.push.device"]
        device = devices._current(device_identifier())
        due = device._due_groups() if device and kw.get("due") == "1" else None
        reminders, reminder_page, more_reminders = [], int(reminders_page) if selected else 1, False
        alerts = request.env["waveacross.recording.alert"]
        new_recordings, suggestions = [], []
        inbox_page = 1
        inbox_total = 0
        if selected:
            try:
                entries = cards(selected, "")
            except ServiceUnavailable:
                pass
            member = self._member(selected.external_key)
            suggestions = request.env["waveacross.source.message"]._review_queue(member)
            inbox_total = alerts._unread_count(member)
            inbox_page = min(int(inbox), max(1, (inbox_total + 4) // 5))
            new_recordings = alerts._unread(member, offset=(inbox_page - 1) * 5, limit=5)
            reminders, reminder_page, more_reminders = reminder_links(
                member, entries, reminder_page, due.get(selected.external_key, []) if due is not None else None)
            contacts, contact_page, more_contacts = contact_links(member, entries, int(contacts_page))
        if entries and entries["bound"]:
            current_cards = {(card["topic"], card["version"]): card for card in entries["items"]}
            challenges = challenge_links(member, entries)
            adopted = request.env["waveacross.publication"]._contributions(member)
            visible = current_topics(selected, entries, adopted)
            contributions = {(r.topic, r.version): {
                "title": visible[r.topic]["title"], "version": r.version, "plan": False,
                "href": topic_url(selected, r.topic, r.version),
            } for r in adopted if visible.get(r.topic, {}).get("version") == r.version}
            highlighted = challenges.keys() | contributions.keys()
            topics = [card for key, card in current_cards.items() if key not in highlighted][:5]
            verification = request.env["waveacross.verification"]
            recent = verification.sudo().search([
                ("membership_id", "=", member.id),
                ("state", "in", ("claimed", "returned", "pending")), FREE_CLAIM,
            ], order="write_date desc, id desc", limit=5)
            pending = verification._to_review(member)
            for report in recent | pending:
                if not report.source_revision and report in recent and (report.topic, report.version) in challenges:
                    continue
                card = current_cards.get((report.topic, report.version))
                if card is None:
                    try:
                        card = detail(selected, report.topic, report.version, "0")
                        current_cards[(report.topic, report.version)] = card
                    except NotFound:
                        continue
                    except ServiceUnavailable:
                        break
                reviewing = report in pending
                anchor = f"#report-{report.id}" if reviewing or report.source_revision else "#verification"
                group = reviews if reviewing else ongoing
                latest = card.get("current_version", report.version)
                outdated = report.version < latest
                if outdated and report.state == "claimed" and not report.source_revision:
                    if card.get("prior_plan_ended"):
                        continue
                    item = contributions.get((report.topic, latest))
                    if item:
                        item["plan"] = True
                        continue
                    anchor = "#next-test"
                else:
                    latest = report.version
                group.append({
                    "outdated": outdated, "target": latest, "title": card["title"], "version": report.version,
                    "citation": ("复测结果" if report.claim_id else "群消息" if report.source_message_id
                                 else "会议发言" if report.call_id else ""),
                    "state": report.state, "href": topic_url(selected, report.topic, latest) + anchor,
                })
        return request.render("waveacross_workspace.workspace", {
            "suggestions": suggestions,
            "contributions": list(contributions.values()),
            "challenges": list(challenges.values()), "desk_topics": topics,
            "push_enabled": bool(device),
            "due_only": due is not None,
            "due_counts": {key: len(items) for key, items in (due or {}).items()},
            "push_key": devices._public_key(),
            "organizations": available, "organization": selected, "invitations": invitations,
            "just_joined": bool(selected and request.session.pop("wa_joined_org", None) == selected.external_key),
            "manages_sources": not selected and not invitations and request.env["waveacross.organization"].sudo().search_count([
                ("owner_id", "=", request.env.uid), ("state", "=", "approved"),
            ], limit=1),
            "membership_in_progress": not selected and not invitations and memberships.sudo().search_count([
                ("user_id", "=", request.env.uid), ("state", "in", ("business", "security", "trial", "external")),
            ], limit=1),
            "entries": entries, "ongoing": ongoing, "reviews": reviews, "reminders": reminders, "new_recordings": new_recordings, "local_time": local_time,
            "inbox_page": inbox_page, "inbox_total": inbox_total,
            "reminder_page": reminder_page, "more_reminders": more_reminders,
            "contacts": contacts, "contact_page": contact_page, "more_contacts": more_contacts,
            "other_alerts": alerts._counts(available - selected) if len(available) > 1 else {},
        }, headers=PRIVATE)

    @http.route("/my/waveacross/research", type="http", auth="user", methods=["GET"], website=True, sitemap=False)
    def research(self, org=None, after="", **kw):
        available = request.env["waveacross.membership"]._readable_organizations()
        selected = available.filtered(lambda r: r.external_key == org) if org else available[:1]
        if org and not selected:
            raise NotFound()
        data, unavailable = {"items": [], "next": None, "bound": False}, False
        agent_key = None
        legacy_key = False
        if selected:
            member = self._member(selected.external_key)
            scopes = agent_scopes(member.id)
            agent_key = request.env["res.users.apikeys"].sudo().search([
                ("user_id", "=", request.env.uid), ("scope", "in", list(scopes.values())),
                "|", ("expiration_date", "=", False), ("expiration_date", ">", fields.Datetime.now()),
            ], order="id desc", limit=1)
            legacy_key = bool(agent_key and agent_key.scope == scopes["research"])
            try:
                data = cards(selected, after)
            except ServiceUnavailable:
                unavailable = True
        ledger = request.env["waveacross.publication"]
        notice = request.session.pop("wa_edition_notice", None)
        return request.render("waveacross_workspace.research", {
            "edition_notice": notice if notice and selected and notice[0] == selected.external_key else None,
            "first_form": ledger._new_form() if selected and not unavailable and ledger._can_manage(member, first=True, directory=data) else None,
            "organizations": available, "organization": selected, "entries": data, "unavailable": unavailable,
            "open_agent": kw.get("connect")=="agent", "agent_key": agent_key,
            "agent_updates_enabled": bool(agent_key and agent_key.scope == scopes["briefing"]),
            "count_only_updates": bool(agent_key and agent_key.scope == scopes["updates"]),
            "legacy_key": legacy_key, "local_time": local_time,
        }, status=503 if unavailable else 200, headers=PRIVATE)

    @http.route("/my/waveacross/editions/<string:org>", type="http", auth="user",
                methods=["POST"], csrf=True, website=True, sitemap=False)
    def manage_edition(self, org, action, **values):
        member = self._member(org)
        ledger = request.env["waveacross.publication"]
        index = "/my/waveacross/research?" + urlencode({"org": org})
        try:
            with request.env.cr.savepoint():
                if action == "first":
                    topic = ledger._first(member, values)
                    return request.redirect(topic_url(member.organization_id, topic, 1), code=303)
                topic = values.get("topic", "")
                if action not in ("withdraw_topic", "withhold") or not TOPIC.fullmatch(topic):
                    raise BadRequest()
                version = int(values.get("version", "0"))
                ledger._remove_shared(member, topic, version, action, values)
        except (TypeError, ValueError) as exc:
            raise BadRequest() from exc
        except UserError as exc:
            request.session["wa_edition_notice"] = (org, "warning", str(exc))
            return request.redirect(index, code=303)
        if action == "withdraw_topic":
            request.session["wa_edition_notice"] = (org, "success", "议题已撤回。")
            return request.redirect(index, code=303)
        return request.redirect(topic_url(member.organization_id, topic, version) + "#evidence", code=303)

    @http.route(["/my/waveacross/research/<string:org>/<string:topic>",
                 "/my/waveacross/research/<string:org>/<string:topic>/page/<int:page>"],
                type="http", auth="user", methods=["GET"], website=True, sitemap=False)
    def topic(self, org, topic, version="0", before="0", page=1, **kw):
        member = self._member(org)
        data = detail(member.organization_id, topic, version, before)
        reports = request.env["waveacross.verification"]._for_version(member, topic, data["version"])
        # Recheck visible evidence and reviewer access, without consuming flash
        # notices or reconstructing unrelated contact, task and reminder forms.
        sources = [(r["id"], r["state"], r["quote"], r["reviewable"]) for r in reports if r["citation"]]
        live_stamp = evidence_revision([member.id, data, sources, request.env["waveacross.verification"]._may_review(member)])
        if "X-WaveAcross-Evidence" in request.httprequest.headers:
            return evidence_check(live_stamp)
        mine = next((r["state"] for r in reports if r["mine"] and not r["citation"]), None)
        if mine is None and any(r["mine"] and (r["pending_result"] or (
                r["retest"] and r["state"] == "accepted" and not r["stale"])) for r in reports):
            mine = "submitted"
        current = data["version"] == data["current_version"]
        meeting = meeting_id(kw.get("meeting"))
        ledger = request.env["waveacross.publication"]
        can_publish = ledger._can_manage(member)
        unread = {}
        if current:
            live = {r["id"] for r in reports if r["quote"]}
            citations = request.env["waveacross.challenge"]._mine(member, [topic]).citation_id
            unread = {r.id: r for r in citations if r.id in live}
        people = {
            "organization": member.organization_id, "data": data, "source_meeting": meeting,
            "contacts": topic_contacts(request.env["waveacross.contact"], member, topic, data["version"],
                                       page, meeting, citations=unread.values(), invitation=kw.get("invitation", ""),
                                       incoming_only=kw.get("people") == "incoming") if current else None,
        }
        if kw.get("people") == "panel":
            if not current:
                return request.make_response("", headers=PRIVATE, status=409)
            return request.render("waveacross_workspace.contacts", {
                **people, "contact_notice": None,
            }, headers=PRIVATE)
        can_claim = current and not data.get("plan_status") and mine in (None, "released", "withdrawn")
        prior = request.env["waveacross.verification"]._prior_claim(member, topic, data["version"]) if can_claim else None
        return request.render("waveacross_workspace.topic", {
            "live_stamp": live_stamp,
            "prior": prior,
            "edition_stamp": ledger._stamp(data) if can_publish or prior else None,
            **people,
            "can_publish": can_publish,
            "drafts": request.env["waveacross.revision.draft"]._prepare(member, data, reports),
            "open_draft": kw.get("draft"),
            "changes": ledger.sudo()._previous_changes(member.organization_id, data),
            "watch": ledger._watch_state(member, data) if current else None,
            "contribution": current and bool(ledger._contributions(member, topic=topic)),
            "unread_challenges": unread.keys(),
            "condition_label": CITATION_LABELS["conditions"],
            "can_follow_revision": current and ledger.sudo()._owns(member.organization_id),
            "reminder": request.env["waveacross.followup"]._mine(member, [topic]),
            "current": current,
            "contact_notice": request.session.pop("waveacross_contact_notice", None),
            "reports": reports, "status_names": STATUS,
            "local_time": local_time,
            "can_claim": can_claim,
            "other_work": any(not r["mine"] and (r["pending_result"] or (
                not r["citation"] and r["state"] in ("claimed", "pending", "returned"))) for r in reports),
            "mine": mine,
            "can_submit": current and mine in ("claimed", "returned"),
            "flash": request.session.pop("waveacross_verification_notice", None),
        }, headers=PRIVATE)

    @http.route("/my/waveacross/research/<string:org>/<string:topic>/contact", type="http", auth="user",
                methods=["POST"], csrf=True, sitemap=False)
    def contact(self, org, topic, version, action, target="0", meeting="", **kw):
        member = self._member(org)
        if not re.fullmatch(r"[1-9][0-9]{0,9}", version) or not re.fullmatch(r"[0-9]{1,10}", target):
            raise BadRequest()
        data = detail(member.organization_id, topic, version)
        if data["current_version"] != data["version"]:
            return request.make_response("议题已更新，请打开最新版。", headers=PRIVATE, status=409)
        try:
            with request.env.cr.savepoint():
                room = request.env["waveacross.contact"]._respond(
                    member, data, action, int(target), basis=kw.get("basis", ""))
                if room:
                    return request.redirect(f"/my/waveacross/calls/{room.id}?enter=1", code=303)
        except UserError as exc:
            if kw.get("response") == "json":
                return request.make_json_response({"message": str(exc)}, headers=PRIVATE, status=409)
            request.session["waveacross_contact_notice"] = str(exc)
        if kw.get("response") == "json":
            return request.make_json_response({"saved": True}, headers=PRIVATE)
        context = "&" + urlencode({"meeting": meeting}) if meeting_id(meeting) else ""
        href = data["href"] + context
        if action == "decline" and kw.get("people") == "incoming":
            href += "&people=incoming"
        return request.redirect(invitation_url(href, int(target)) if action == "accept" else href + "#contacts", code=303)

    @http.route("/my/waveacross/research/<string:org>/<string:topic>/followup", type="http", auth="user",
                methods=["POST"], csrf=True, sitemap=False)
    def followup(self, org, topic, version, action, meeting="", **kw):
        member = self._member(org)
        data = detail(member.organization_id, topic, version)
        if data["version"] != data["current_version"] or (action == "revision" and version != str(data["version"])):
            return request.make_response("议题已更新，请打开最新版。", headers=PRIVATE, status=409)
        try:
            request.env["waveacross.followup"]._set(member, topic, action, version=data["version"])
        except UserError as exc:
            raise BadRequest() from exc
        if kw.get("response") == "json":
            return request.make_json_response({"saved": True}, headers=PRIVATE)
        context = "&" + urlencode({"meeting": meeting}) if meeting_id(meeting) else ""
        return request.redirect(data["href"] + context + "#followup", code=303)

    @http.route("/my/waveacross/research/<string:org>/<string:topic>/verify", type="http", auth="user",
                methods=["POST"], csrf=True, website=True, sitemap=False)
    def verify(self, org, topic, version, action, meeting="", **values):
        member = self._member(org)
        if action in ("invite_contributor", "invite_reviewer", "mute_challenges", "resume_challenges",
                      "continue_claim", "cite", "claim", "submit"):
            member.organization_id._lock()
        data = detail(member.organization_id, topic, version)
        try:
            with request.env.cr.savepoint():
                if action in ("watch_edition", "unwatch_edition"):
                    request.env["waveacross.publication"]._set_watch(
                        member, topic, data["version"], action == "watch_edition")
                    context = "&" + urlencode({"meeting": meeting}) if meeting_id(meeting) else ""
                    return request.redirect(data["href"] + context + "#next-test", code=303)
                if action == "read_contribution":
                    request.env["waveacross.publication"]._read_contribution(member, topic, data["version"])
                    context = "&" + urlencode({"meeting": meeting}) if meeting_id(meeting) else ""
                    return request.redirect(data["href"] + context + "#next-test", code=303)
                if action == "publish_revision":
                    version = request.env["waveacross.revision.draft"]._publish(member, data, values)
                    context = "&" + urlencode({"meeting": meeting}) if meeting_id(meeting) else ""
                    request.session["waveacross_verification_notice"] = ("success", f"已发布 v{version}。")
                    return request.redirect(topic_url(member.organization_id, topic, version) + context, code=303)
                if action == "save_revision":
                    ref = request.env["waveacross.revision.draft"]._save(member, data, values)
                    return self._open_revision(data, meeting, ref)
                if action in ("claim", "submit", "cite", "read_challenge", "mute_challenges", "resume_challenges") and data["version"] != data["current_version"]:
                    raise UserError("判断已有新版，请在最新版本上提交验证。")
                if action in ("invite_contributor", "invite_reviewer"):
                    values["role"] = action.removeprefix("invite_")
                    request.env["waveacross.contact"]._respond(
                        member, data, "invite", int(values.get("offer", 0)), challenge=values)
                    return request.redirect(data["href"] + "#contacts", code=303)
                checks = request.env["waveacross.verification"]
                if action == "continue_claim":
                    checks._continue_claim(member, data, values)
                else:
                    checks._decide(member, topic, data["version"], action, values)
            if action == "accept" and values.get("category") in NOTICE_LISTS:
                return self._open_revision(data, meeting, int(values["record_id"]))
            if action in ("read_challenge", "mute_challenges", "resume_challenges"):
                return request.redirect(data["href"] + f"#report-{int(values['record_id'])}", code=303)
            notice = ("success", {"cite": "已提交复测结果，等待复核。" if values.get("claim") else "已提交引用，请查看复核状态。",
                                  "continue_claim": f"已转到 v{data['version']} 继续验证。"}.get(action, "验证记录已更新。"))
        except UserError as exc:
            notice = ("warning", str(exc))
        except (TypeError, ValueError):
            raise BadRequest()
        request.session["waveacross_verification_notice"] = notice
        context = "&" + urlencode({"meeting": meeting}) if meeting_id(meeting) else ""
        return request.redirect(data["href"] + context + "#verification", code=303)

    @staticmethod
    def _open_revision(data, meeting, ref):
        context = "&" + urlencode({"meeting": meeting}) if meeting_id(meeting) else ""
        # The URL only expands an already-authorized draft. No per-session state shared by tabs.
        return request.redirect(data["href"] + context + f"&draft={ref}#report-{ref}", code=303)

    @http.route("/my/waveacross/meetings", type="http", auth="user", methods=["GET"], sitemap=False)
    def shared_meetings(self, org=None, after="0", before="0", minutes_before="0", **kw):
        organizations = request.env["waveacross.membership"]._readable_organizations().sorted("name")
        selected = organizations.filtered(lambda item: item.external_key == org) if org else organizations[:1]
        if org and not selected:
            raise NotFound()
        if not re.fullmatch(r"[0-9]{1,19}", after) or int(after) >= 2**63:
            raise BadRequest()
        rows, next_url, unavailable, bound = [], "", False, False
        if selected and selected.native_meetings:
            # The call list and shared recordings below are the native directory.
            bound = True
        elif selected:
            key = selected.external_key
            try:
                batch = published(selected, "meetings", {"after": after, "limit": 60})
                bound = batch["bound"]
                for entry in batch["items"]:
                    card = entry["card"]
                    if card:
                        start = datetime(2020, 1, 1, tzinfo=timezone.utc) + timedelta(minutes=card["start"] - 480)
                        rows.append({"title": card["title"], "when": local_time(start),
                                     "href": "/my/waveacross/map?" + urlencode({"org": key, "meeting": entry["id"]})})
                if batch["more"]:
                    next_url = "/my/waveacross/meetings?" + urlencode({"org": key, "after": batch["after"]})
            except ServiceUnavailable:
                unavailable = True
        model = request.env["waveacross.call"].sudo()
        active = model._active_for(selected) if selected else model
        if not re.fullmatch(r"[0-9]{1,10}", before) or int(before) >= 2**31:
            raise BadRequest()
        history, older = model._history(selected, int(before), 30) if selected and after == "0" else (model, None)
        if not re.fullmatch(r"[0-9]{1,10}", minutes_before) or int(minutes_before) >= 2**31:
            raise BadRequest()
        minutes = request.env["waveacross.source.message"].sudo()
        if selected and after == "0" and before == "0":
            sources = request.env["waveacross.source"]._visible(selected)
            domain = minutes._shared_domain(sources) + [("recording_title", "!=", False)]
            if int(minutes_before):
                domain.append(("id", "<", int(minutes_before)))
            minutes = minutes.search_fetch(domain, ["source_id", "recording_title", "sent_at"], order="id desc", limit=6)
        return request.render("waveacross_workspace.shared_meetings", {
            "minutes": minutes[:5], "more_minutes": len(minutes) > 5, "older_minutes": bool(int(minutes_before)),
            "call_notice": request.session.pop("waveacross_call_notice", None),
            "hosting": active.filtered(lambda row: row.host_id.user_id.id == request.env.uid),
            "recaps_enabled": bool(model._recap_model()),
            "calls": active | history, "older": older, "local_time": local_time,
            "organizations": organizations, "organization": selected, "rows": rows, "next_url": next_url,
            "unavailable": unavailable, "bound": bound,
        }, headers=PRIVATE)

    @http.route("/my/waveacross/map", type="http", auth="user", methods=["GET"], website=True, sitemap=False)
    def map(self, org=None, **kw):
        all_orgs = request.env["waveacross.membership"]._readable_organizations()
        shown = all_orgs.filtered(lambda r: r.external_key == org) if org else all_orgs
        if org and not shown:
            raise NotFound()
        groups = [{"id": r.external_key, "name": r.name, "native": bool(r.native_meetings)} for r in shown]
        return request.render("waveacross_workspace.map", {"all_orgs": all_orgs, "groups": json.dumps(groups),
                              "shown": shown, "org_key": org or "", "can_match": matching_enabled(request.env),
                              "byok": len(shown) == 1 and secure_model_page() and personal_pi_allowed(request.env, shown),
                              "can_ask": bool(request.env["ir.config_parameter"].sudo().get_str("waveacross.summary_model"))},
                              headers=PRIVATE)

    @http.route("/my/waveacross/atlas", type="http", auth="user", methods=["GET"], sitemap=False)
    def atlas(self, org=None, **kw):
        if org:
            self._member(org)
        page = Path("/opt/waveacross/web/member.html").read_bytes()
        return request.make_response(page, headers=PRIVATE + [("Content-Type", "text/html; charset=utf-8"),
                                                              ("Content-Security-Policy", "frame-ancestors 'self'")])

    def _digest(self, org, topic, period):
        member = self._member(org)
        if not TOPIC.fullmatch(topic) or period not in ("recent", "last-week", "this-week"):
            raise BadRequest()
        zone = ZoneInfo(request.env.user.tz or "UTC")
        today = datetime.now(zone).replace(hour=0, minute=0, second=0, microsecond=0)
        monday = today - timedelta(days=today.weekday())
        if period == "last-week":
            start, until = monday-timedelta(days=7), monday
        else:
            start = monday if period == "this-week" else today-timedelta(days=6)
            until = today+timedelta(days=1)
        data = published(member.organization_id, "digests/"+topic, {
            "start":start.astimezone(timezone.utc).isoformat(), "until":until.astimezone(timezone.utc).isoformat(),
        })
        if member.organization_id.native_meetings:
            data.update(request.env["waveacross.call"]._weekly(
                member, topic, start.astimezone(timezone.utc).replace(tzinfo=None),
                until.astimezone(timezone.utc).replace(tzinfo=None)))
        data["timezone"] = zone.key
        data["range_label"] = f"{start:%Y-%m-%d} 至 {until-timedelta(days=1):%Y-%m-%d} · {zone.key}"
        return data

    @http.route("/my/waveacross/map/<string:org>/digest/<string:topic>",
                type="http", auth="user", methods=["GET"], sitemap=False)
    def map_digest(self, org, topic, period="recent", **kw):
        data = self._digest(org, topic, period)
        data["can_generate"] = bool(request.env["ir.config_parameter"].sudo().get_str("waveacross.summary_model"))
        return request.make_json_response(data, headers=PRIVATE)

    @http.route("/my/waveacross/map/<string:org>/digest/<string:topic>/generate",
                type="http", auth="user", methods=["POST"], sitemap=False)
    def generate_digest(self, org, topic, period="recent", **kw):
        data = self._digest(org, topic, period)
        model = request.env["ir.config_parameter"].sudo().get_str("waveacross.summary_model")
        answer = None
        if data["records"] and model:
            from waveacross_runtime.inference import local_brief
            try:
                answer = local_brief(model, data["records"])
            except (OSError, HTTPException, ValueError, KeyError, TypeError):
                pass
        # Recheck membership, excerpts and versions after inference.
        with request.env.registry.cursor() as cursor:
            if not self._trusted(request.env.uid, env=request.env(cr=cursor), **{"organization_id.external_key": org}):
                raise NotFound()
        if self._digest(org, topic, period) != data:
            return request.make_json_response({"changed": True}, headers=PRIVATE, status=409)
        return request.make_json_response({"answer":answer, "basis":data}, headers=PRIVATE)

    @http.route("/my/waveacross/map/<string:org>/<string:resource>", type="http", auth="user", methods=["GET"], sitemap=False)
    def map_data(self, org, resource, after="", limit="100", **kw):
        member = self._member(org)
        if resource == "meetings" and not member.organization_id.native_meetings:
            data = published(member.organization_id, "meetings", {"after": after or "0", "limit": limit})
        elif resource in ("calls", "meetings"):
            if not re.fullmatch(r"[0-9]{1,10}", after or "0") or int(after or "0") >= 2**31:
                raise BadRequest()
            if not re.fullmatch(r"[1-9][0-9]{0,3}", limit) or int(limit) > 1000:
                raise BadRequest()
            history, cursor = request.env["waveacross.call"]._history(
                member.organization_id, int(after or "0"), min(200, int(limit)),
                include_active=resource == "meetings" and kw.get("history") != "1")
            data = {"items": [room._snapshot() for room in history], "next": cursor}
        elif resource == "call-cards":
            room = kw.get("room", "")
            if (room and after) or any(value and (not re.fullmatch(r"[1-9][0-9]{0,9}", value) or int(value) >= 2**31)
                                       for value in (room, after)):
                raise BadRequest()
            data = request.env["waveacross.call"]._map_cards(member.organization_id, int(room or 0), int(after or 0))
        elif resource == "changes":
            previous = kw.get("previous", "")
            if not previous or len(previous) > 2048:
                raise BadRequest()
            sources = request.env["waveacross.source"]._visible(member.organization_id)
            data = sources._map_changes(previous)
        elif resource == "messages":
            if not re.fullmatch(r"[0-9]{1,10}", after or "0") or int(after or "0") >= 2**31:
                raise BadRequest()
            until = kw.get("until", "2147483647")
            if not re.fullmatch(r"[0-9]{1,10}", until) or int(until) >= 2**31:
                raise BadRequest()
            sources = request.env["waveacross.source"]._visible(member.organization_id)
            messages = request.env["waveacross.source.message"].sudo()
            if not re.fullmatch(r"[1-9][0-9]{0,3}", limit) or int(limit) > 1000:
                raise BadRequest()
            batch = messages.search(messages._shared_domain(sources) + [
                ("id", ">", int(after or "0")), ("id", "<=", int(until))], order="id", limit=int(limit) + 1)
            data = batch._map_page(sources._map_revision(), int(limit))
        elif resource == "findings":
            data = cards(member.organization_id, after)
            data["revisionReminders"] = request.env["waveacross.publication"].sudo()._owns(member.organization_id)
            if not after:
                model = request.env["waveacross.call"].sudo()
                data["calls"] = [room._snapshot() for room in model._active_for(member.organization_id)]
                data["meetingReminders"] = map_meeting_reminders(member)
                data["reviewSuggestions"] = [
                    {"source": match["message"].id, "edit": match["message"].edit_number,
                     "topic": match["topic"], "version": match["version"], "title": match["title"],
                     "watching": match["watching"], "original": match["original"], "when": local_time(match["sent_at"]),
                     "reviewLabel": match["review_label"]}
                    for match in request.env["waveacross.source.message"]._review_queue(member, personal_only=True)
                ]
                data["newRecordings"] = request.env["waveacross.recording.alert"]._unread_count(member)
                data["closedCalls"] = model.search_count([
                    ("organization_id", "=", member.organization_id.id), ("ended_at", "!=", False)])
                data["messageRevision"] = request.env["waveacross.source"]._visible(member.organization_id)._map_revision()
            if data["items"]:
                model = request.env["waveacross.call"]
                model._agenda_links(member.organization_id, data["items"])
                annotate_member_topics(request.env, member, data["items"])
            visible = {item["topic"]: item for item in data["items"]}
            for row in request.env["waveacross.followup"]._mine(member, visible):
                visible[row.topic]["followup"] = row._display()
        else:
            raise NotFound()
        response = request.make_json_response(data, headers=PRIVATE)
        if resource == "findings":
            # Recheck membership and the current publication (including source status)
            # before accepting a validator from the member's live map.
            response.add_etag()
            tag, _ = response.get_etag()
            if request.httprequest.if_none_match.contains_weak(tag):
                response.status_code = 304
                response.set_data(b"")
        return response

    @http.route("/my/waveacross/agent", type="http", auth="user", methods=["POST"], csrf=True, website=True, sitemap=False)
    def agent(self, org, action, **kw):
        member = self._member(org)
        if action not in ("issue", "revoke"):
            raise BadRequest()
        scopes = agent_scopes(member.id)
        # Forms opened before contextual review links were introduced post "yes".
        kind = {"yes": "updates", "briefing": "briefing"}.get(kw.get("updates"), "publications")
        scope = scopes[kind]
        keys = request.env["res.users.apikeys"]
        request.env.cr.execute("SELECT id FROM waveacross_membership WHERE id=%s FOR UPDATE", (member.id,))
        keys.sudo().search([("user_id", "=", request.env.uid),
                            ("scope", "in", list(scopes.values()))])._remove()
        if action == "revoke":
            return request.redirect("/my/waveacross/research?" + urlencode({"org": org, "connect": "agent"}) + "#agent-access", code=303)
        token = keys._generate(scope, "WaveAcross · " + member.organization_id.name, fields.Datetime.now() + timedelta(hours=24), readonly=True)
        origin = urlsplit(request.httprequest.url_root)
        setup = None
        if origin.scheme == "http" and origin.hostname in {"localhost", "127.0.0.1"}:
            port = origin.port or 80
            variable = f"WA_AGENT_{port}_{member.id}"
            # Only integers and an unexpanded environment reference enter the command.
            setup = {"variable": variable, "command": (
                f"pi mcp add --local wa-{port}-{member.id} --exposure direct "
                f"--env OM_ODOO_PORT={port} --env OM_ODOO_MEMBERSHIP={member.id} "
                f"--env 'OM_ODOO_AGENT_TOKEN=${{{variable}}}' -- python apps/mcp/odoo_server.py"
            )}
        return request.render("waveacross_workspace.agent_key", {"key": token, "membership": member.id, "setup": setup, "grant_kind": kind,
                              "organization": member.organization_id}, headers=PRIVATE + [("Referrer-Policy", "no-referrer")])

    @http.route(["/waveacross/api/agent/<int:membership>/findings",
                 "/waveacross/api/agent/<int:membership>/findings/<string:topic>"],
                type="http", auth="public", methods=["GET"], sitemap=False, save_session=False)
    def agent_findings(self, membership, topic=None, after="", version="0", before="0", compare="", compare_from="", updates="", **kw):
        header = request.httprequest.headers.get("Authorization", "")
        if not header.startswith("Bearer ") or not api_key.is_api_key(header[7:]):
            raise Forbidden()
        keys = request.env["res.users.apikeys"]
        scopes = agent_scopes(membership)
        if updates and (updates != "1" or topic or (after and not TOPIC.fullmatch(after))):
            raise BadRequest()
        allowed = ["briefing", "updates"] if updates else ["publications", "briefing", "updates"]
        if not topic and not updates:
            allowed.append("research")
        for kind in allowed:
            uid = keys._check_credentials(scope=scopes[kind], key=header[7:])
            if uid:
                break
        member = self._trusted(uid, id=membership) if uid else None
        if not member:
            raise Forbidden()
        if updates:
            return request.make_json_response(agent_updates(member, after, briefing=kind == "briefing"), headers=PRIVATE)
        org = member.organization_id
        data = detail(org, topic, version, before) if topic else cards(org, after)
        if compare_from:
            if not topic or not compare_from.isascii() or not compare_from.isdecimal() or len(compare_from) > 10:
                raise BadRequest()
            baseline = int(compare_from)
            if not 0 < baseline <= data["version"]:
                raise BadRequest()
            data["comparison"] = compare_edition(org, data, baseline)
        elif compare == "1" and topic:
            data["comparison"] = compare_edition(org, data, data["version"] - 1)
        return request.make_json_response(data, headers=PRIVATE)


class MemberDashboard(CustomerPortal):
    @http.route()
    def home(self, **kw):
        return request.redirect("/my/waveacross/workspace")
