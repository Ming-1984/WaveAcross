"""Scoped Pi tools. The optional personal model receives only the current question."""
import json
import re
from http.client import HTTPConnection, HTTPException, HTTPSConnection
from time import monotonic

from odoo import api, http
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound, ServiceUnavailable

from .portal import PRIVATE, TOPIC, ResearchWorkspace, candidates, compare_edition, detail, matching_enabled, personal_pi_allowed, secure_model_page, visible_evidence
from .topic_ranking import named_topics, rank, worker_cache
from .verification import revision


PERSONAL_MODEL = ("personal", "deepseek-flash")


def current(env, org, provider=""):
    member = ResearchWorkspace._trusted(env.uid, env=env, **{"organization_id.external_key": org})
    if not member:
        raise NotFound()
    if provider:
        if provider != "deepseek" or not personal_pi_allowed(env, member.organization_id):
            return member, None
        return member, PERSONAL_MODEL
    return member, env["ir.config_parameter"].sudo().get_str("waveacross.summary_model")


def resolve(org, question, rows, semantic, named=None):
    """Pin a unique topic before Pi receives a question. A model cannot expand the scope."""
    if named is None:
        named = named_topics(question, rows)
    if named or not semantic:
        return named[0] if len(named) == 1 else None
    index = rank(org, question, rows, deadline=monotonic() + (40 if len(rows) > 30 else 15))
    return rows[index] if index is not None else None


def tool_result(member, row, limit=3):
    """Resolve reviewed references against the current meeting or shared message."""
    reports = member.env["waveacross.verification"].sudo().search([
        ("organization_id", "=", member.organization_id.id), ("state", "=", "accepted"),
        ("topic", "=", row["topic"]), ("version", "=", row["version"]),
        ("source_revision", "!=", False),
    ], order="id desc", limit=12)
    ledger = member.env["waveacross.publication"].sudo()
    versions = {row["topic"]: row["version"]}
    reports = ledger._linked(member.organization_id, versions) | reports
    excerpts = []
    for report, target, quote in reports._current_origins(member.organization_id):
        label = f"复测 · {report.report}" if report.claim_id else report.report
        # A published revision adopts a report on the preceding edition.
        # New submissions on the current edition are still supplementary.
        if report.version + 1 < row["version"]:
            label = f"早期记录 · v{report.version + 1} · {label}"
        excerpts.append({"report": report.id, "label": label, "text": quote["text"][:240], "room": quote["room"],
                         "href": quote["href"], **target})
        if len(excerpts) == limit:
            break
    if len(excerpts) < limit:
        for _, source in ledger._meeting_sources(member.organization_id, versions):
            # The first excerpt is expanded on the map. Keep the edition
            # chronological but surface the adopted quote before background.
            chosen = source["finding_slots"]
            quotes = enumerate(source["evidence"])
            for index, quote in sorted(quotes, key=lambda pair: pair[0] not in chosen):
                if quote and not any(item["href"] == quote["href"] for item in excerpts):
                    label = "首版依据" if index in chosen else "首版背景"
                    if row["version"] > 1:
                        label = "早期记录 · " + label
                    excerpts.append({"label": label, "text": quote["excerpt"], "room": quote["name"],
                                     "href": quote["href"], **source["target"]})
                    if len(excerpts) == limit:
                        break
    return {**row, "excerpts": excerpts}


def reference(member, model, row):
    fields = [row[k] for k in ("topic", "version", "title", "finding", "conditions")]
    return row["topic"] + "." + revision([member.id, model, fields])


def linked_event(member, topic, version, event):
    """Reuse the member map's reviewed sources and explicit agendas, never a title match."""
    org = member.organization_id
    item = {"topic": topic, "version": version}
    if event.startswith("call/"):
        member.env["waveacross.call"]._agenda_links(org, [item])
        if any(event == f"call/{number}" for number in item.get("discussions", ())):
            return True
    member.env["waveacross.verification"]._map_origins(member, [item])
    for ref in item.get("origins", ()):
        marker = f"call/{ref['call']}" if ref.get("call") else f"source/{ref['source']}/{ref['edit']}"
        if marker == event:
            return True
    return False


def current_finding(member, model, key, *, evidence=False, event=""):
    topic, _, stamp = key.partition(".")
    if not TOPIC.fullmatch(topic) or len(stamp) != 64:
        raise BadRequest()
    row = _published_finding(member, topic, evidence=evidence, event=event)
    return row if row and reference(member, model, row) == key else None


def _published_finding(member, topic, *, evidence, event):
    try:
        published = detail(member.organization_id, topic, 0)
    except NotFound:
        return None
    row = {k: published.get(k, "") for k in ("topic", "version", "title", "finding", "conditions", "next")}
    if event.startswith("revision/"):
        # Only this member's released reminder may select a non-adjacent baseline.
        # Recheck on every tool read and before streaming a follow-up.
        reminder = member.env["waveacross.followup"]._mine(member, [topic])
        baseline = reminder.after_edition_id
        if (not baseline or not reminder._display()["ready"] or event != f"revision/{baseline.version}"
                or baseline.organization_id != member.organization_id or baseline.topic != topic
                or baseline.withdrawn or baseline.version >= row["version"]):
            return None
        if evidence:
            row["comparison"] = compare_edition(member.organization_id, published, baseline.version)
            if not row["comparison"]:
                return None
    elif event and not linked_event(member, topic, row["version"], event):
        return None
    row["needs_review"] = published["needs_review"]
    if published.get("plan_status"):
        row["plan_status"] = published["plan_status"]
    if evidence:
        row["sources"] = [
            {field: (source.get(field) or "")[:240] for field in ("name", "locator", "excerpt")}
            for source in published.get("evidence", []) if visible_evidence(source)
            and not source.get("href") and not source.get("from_version")
        ][:6]
    return row


# Shared declarations for Pi and Ollama. Scope and identity never come from tool arguments.
TOOLS = {
    "read_finding": "读取当前议题的研究结论、适用条件与下一步计划。",
    "read_evidence": "核对当前议题的原始来源、会议记录、反例和证据。",
    "read_reminder": "查看我为这个议题设置的个人提醒，或准备提醒我跟进。仅本人确认后生效。",
    "read_contacts": "查看当前议题谁愿意一起讨论、合作或核对，以及我的交流邀请状态。只查询，不发邀请。",
}


def provider_stream(model, row, prompts, credential=None):
    """Forward the model's SSE bytes. No client-supplied endpoint, model, settings or tools."""
    if not isinstance(prompts, list) or not 1 <= len(prompts) <= 6 or not all(
            isinstance(q, str) and q.strip() and len(q) <= 360 for q in prompts):
        raise BadRequest()
    tools = [{"type": "function", "function": {
        "name": name, "description": description, "parameters": {"type": "object", "properties": {}, "required": []},
    }} for name, description in TOOLS.items()]
    messages = [{"role": "system", "content": "你是研究助手。研究相关的提问必须调用工具获取资料，其他问题回答无关。"
                                         "只按最新问题选择工具。之前的问题仅用于理解指代。"}]
    headers = {"Content-Type": "application/json"}
    payload = dict(temperature=0, stream=True, max_tokens=256, tools=tools, messages=messages)
    if model == PERSONAL_MODEL:
        if not re.fullmatch(r"[A-Za-z0-9._-]{12,256}", credential or ""):
            return request.make_json_response({"state": "credential"}, status=422, headers=PRIVATE)
        # Never forward a directory title, past questions or the results of a tool.
        messages.append({"role": "user", "content": prompts[-1]})
        payload.update(model=PERSONAL_MODEL[1], thinking={"type": "disabled"})
        headers["Authorization"] = "Bearer " + credential
        conn = HTTPSConnection("api.deepseek.com", timeout=45)
        path = "/chat/completions"
    else:
        # Mark the latest request explicitly for small chat templates.
        previous = "上次的问题：" + " / ".join(prompts[:-1]) + "。" if len(prompts) > 1 else ""
        messages.append({"role": "user", "content": "议题：" + row["title"][:120] + "。" + previous + "当前请求：" + prompts[-1]})
        payload.update(model=model)
        conn = HTTPConnection("summary", 11434, timeout=35)
        path = "/v1/chat/completions"
    try:
        conn.request("POST", path, json.dumps(payload).encode(), headers)
        upstream = conn.getresponse()
        if model == PERSONAL_MODEL and upstream.status in (401, 402, 403, 429):
            conn.close()
            return request.make_json_response({"state": "provider"}, status=429 if upstream.status == 429 else 422,
                                              headers=PRIVATE)
        if upstream.status != 200 or upstream.headers.get_content_type() != "text/event-stream":
            raise ValueError("Model stream unavailable")
    except (OSError, HTTPException, ValueError):
        conn.close()
        raise

    def events():
        try:
            yield from upstream
        finally:
            conn.close()

    return http.Response(events(), headers=PRIVATE + [("X-Accel-Buffering", "no")], content_type="text/event-stream")


def resolving(member, model, question, rows, provider=""):
    """Release the request cursor while Ollama works. Recheck access between batches."""
    from waveacross_runtime.inference import topic_steps

    org = member.organization_id
    registry, uid = request.env.registry, request.env.uid
    member_id, org_key = member.id, org.external_key
    steps = topic_steps(question, rows, deadline=monotonic() + 40, cache=worker_cache(org))

    def checked(index=None):
        with registry.cursor() as cr:
            actor, configured = current(api.Environment(cr, uid, {}), org_key, provider)
            if (actor.id != member_id or configured != model or not matching_enabled(actor.env)
                    or rows != candidates(actor.organization_id, monotonic() + 8)):
                raise ValueError("Directory changed")
            if index is not None:
                return reference(actor, model, rows[index])

    def events():
        try:
            while True:
                try:
                    done, total = next(steps)
                except StopIteration as final:
                    key = checked(final.value)
                    yield json.dumps({"key": key, "tools": TOOLS} if key else {"key": None}) + "\n"
                    return
                checked()
                yield json.dumps({"done": done, "total": total}) + "\n"
        except TimeoutError:
            yield '{"state":"timeout"}\n'
        except (NotFound, ServiceUnavailable, OSError, HTTPException, ValueError, TypeError, KeyError, OverflowError):
            yield '{"state":"unavailable"}\n'
        finally:
            steps.close()

    return http.Response(events(), headers=PRIVATE + [("X-Accel-Buffering", "no")],
                         content_type="application/x-ndjson")


class MapAgent(http.Controller):
    @http.route("/my/waveacross/map/<string:org>/evidence", type="http", auth="user",
                methods=["GET"], sitemap=False)
    def evidence(self, org, target="", version="", event="", provider="", **kw):
        """One authorized read for the selected event, with optional Pi follow-up context."""
        if provider and not secure_model_page():
            raise BadRequest()
        member, model = current(request.env, org, provider)
        if provider and not model:
            return request.make_json_response({"state": "off"}, status=409, headers=PRIVATE)
        if not TOPIC.fullmatch(target) or not version.isdecimal() or not event:
            raise BadRequest()
        row = _published_finding(member, target, evidence=True, event=event)
        if not row or str(row["version"]) != version:
            return request.make_json_response({"state": "changed"}, status=409, headers=PRIVATE)
        result = {"record": tool_result(member, row, 6)}
        if model:
            result.update(key=reference(member, model, row), tools=TOOLS)
        return request.make_json_response(result, headers=PRIVATE)

    @http.route("/my/waveacross/map/<string:org>/pi/<string:action>", type="http", auth="user",
                methods=["POST"], csrf=True, sitemap=False)
    def ask(self, org, action, question="", key="", prompts="", tool="", include_sources="", include_contacts="",
            target="", version="", event="", include_finding="", provider="", **kw):
        def reply(data, status=200):
            return request.make_json_response(data, status=status, headers=PRIVATE)

        if provider and not secure_model_page():
            raise BadRequest()
        member, model = current(request.env, org, provider)
        if not model:
            return reply({"state": "off"}, 409)
        if action == "resolve":
            if target or version or event or not question.strip() or len(question) > 360:
                raise BadRequest()
            rows = candidates(member.organization_id, monotonic() + 8)
            semantic = matching_enabled(request.env)
            # An unnamed follow-up stays on the pinned edition. Never rebind
            # an expired key or run a second semantic search for a pronoun.
            named = named_topics(question, rows)
            if key:
                topic = key.partition(".")[0]
                if not any(r["topic"] == topic and reference(member, model, r) == key for r in rows):
                    return reply({"state": "changed"}, 409)
                if not named or (len(named) == 1 and named[0]["topic"] == topic):
                    return reply({"key": key})
            if semantic and not named and len(rows) > 30 and kw.get("progress") == "1":
                return resolving(member, model, question, rows, provider)
            try:
                row = resolve(member.organization_id, question, rows, semantic, named)
            except TimeoutError:
                return reply({"state": "timeout"}, 504)
            except (OSError, HTTPException, ValueError, TypeError, KeyError, OverflowError):
                return reply({"state": "unavailable"}, 503)
            with request.env.registry.cursor() as cursor:
                actor, configured = current(request.env(cr=cursor), org, provider)
                if (actor.id != member.id or configured != model or semantic != matching_enabled(actor.env)
                        or rows != candidates(actor.organization_id, monotonic() + 8)):
                    return reply({"state": "changed"}, 409)
                if not row:
                    # The client resolves these references against its visible directory.
                    choices = [{"topic": r["topic"], "version": r["version"]} for r in named[:6]]
                    return reply({"key": None, "choices": choices})
                return reply({"key": reference(actor, model, row), "tools": TOOLS})

        if action not in ("read", "stream"):
            raise NotFound()
        if action == "read" and tool not in TOOLS:
            raise BadRequest()
        if action == "stream":
            if len(prompts) > 16000:
                raise BadRequest()
            try:
                prompts = json.loads(prompts)
            except ValueError as exc:
                raise BadRequest() from exc
        # Re-resolve membership and the pinned version for every tool invocation, including refreshes.
        with request.env.registry.cursor() as cursor:
            actor, configured = current(request.env(cr=cursor), org, provider)
            if actor.id != member.id or configured != model:
                return reply({"state": "changed"}, 409)
            # Revalidate citations still visible in earlier turns against this same version.
            evidence = action == "read" and (tool == "read_evidence" or include_sources == "1")
            fresh = current_finding(actor, configured, key, evidence=evidence, event=event)
            if not fresh:
                return reply({"state": "changed"}, 409)
            if action == "read":
                if tool == "read_contacts" or include_contacts == "1":
                    # Only aggregate my live, edition-specific options. Names and
                    # invitation actions stay on the authenticated topic page.
                    fresh["contact"] = {}
                    actor.env["waveacross.contact"]._summaries(actor, [fresh], personal=True)
                if tool == "read_reminder":
                    reminder = actor.env["waveacross.followup"]._mine(actor, [fresh["topic"]])
                    fresh["followup"] = reminder._display() if reminder else None
                if not evidence and include_finding != "1" and tool in ("read_contacts", "read_reminder"):
                    return reply({**fresh, "excerpts": []})
                return reply(tool_result(actor, fresh, 6 if evidence else 3))
        try:
            credential = request.httprequest.headers.get("X-WaveAcross-Model-Key", "") if provider else None
            return provider_stream(model, fresh, prompts, credential)
        except TimeoutError:
            return reply({"state": "timeout"}, 504)
        except (OSError, HTTPException, ValueError):
            return reply({"state": "unavailable"}, 503)
