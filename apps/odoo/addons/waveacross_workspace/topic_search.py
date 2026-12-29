"""Suggest one published topic. Neither availability nor identity is a model input."""
from http.client import HTTPException
from time import monotonic

from odoo import http
from odoo.http import request
from werkzeug.exceptions import BadRequest, NotFound, ServiceUnavailable

from .portal import PRIVATE, ResearchWorkspace, cards, matching_enabled
from .topic_ranking import rank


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


class TopicSearch(http.Controller):
    @http.route("/my/waveacross/map/<string:org>/match", type="http", auth="user",
                methods=["POST"], csrf=True, sitemap=False)
    def match(self, org, question="", **kw):
        def current(env):
            member = ResearchWorkspace._trusted(request.env.uid, env=env, **{"organization_id.external_key": org})
            if not member:
                raise NotFound()
            return member

        def reply(state, match=None, status=200):
            return request.make_json_response({"state": state, "match": match}, headers=PRIVATE, status=status)

        member = current(request.env)
        if not question.strip() or len(question) > 360:
            raise BadRequest()
        if not matching_enabled(request.env):
            return reply("off")
        deadline = monotonic() + 40
        try:
            rows = candidates(member.organization_id, deadline)
            choice = rank(member.organization_id, question, rows, introduction=True, deadline=deadline)
        except (OSError, HTTPException, ValueError, TypeError, OverflowError, KeyError, ServiceUnavailable):
            return reply("unavailable", status=503)

        # Identity, publication and consent may change while the model runs.
        with request.env.registry.cursor() as cursor:
            fresh = request.env(cr=cursor)
            actor = current(fresh)
            if not matching_enabled(fresh):
                return reply("off")
            if rows != candidates(actor.organization_id, deadline):
                return reply("changed", status=409)
            if choice is None:
                return reply("uncertain")
            row = rows[choice]
            match = {"topic": row["topic"], "version": row["version"]}
            fresh["waveacross.contact"]._summaries(actor, [match])
            return reply("suggested", match)
