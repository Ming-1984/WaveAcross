"""Outbound Socket Mode. Only committed events are acknowledged to Slack."""
import json
import logging
from pathlib import Path
from time import sleep

from event_db import registry, supervise

APPS = Path("/run/secrets/slack_apps")


def joined_channels(web):
    channels = {}
    for page in web.users_conversations(types="public_channel", limit=200, exclude_archived=True):
        for row in page["channels"]:
            if (row.get("is_channel") and row.get("is_private") is False and row.get("is_shared") is False
                    and not any(row.get(key) for key in ("is_archived", "is_ext_shared", "is_org_shared",
                                                         "is_pending_ext_shared", "is_im", "is_mpim"))):
                channels[row["id"]] = row["name"]
    return channels


def receiver(identity, deliver):
    from slack_sdk.socket_mode.response import SocketModeResponse

    def handle(client, request):
        data = request.payload
        team = identity["team_id"]
        if (request.type == "events_api" and data.get("team_id") == team
                and not data.get("is_ext_shared_channel") and data.get("event_id")
                and any(a.get("is_bot") and a.get("user_id") == identity["user_id"] and a.get("team_id") == team
                        for a in data.get("authorizations", []))):
            deliver(data["event"])
        client.send_socket_mode_response(SocketModeResponse(envelope_id=request.envelope_id))
    return handle


def listen(organization):
    # Do not log raw messages, credentials or Socket Mode URLs, including in exceptions.
    logging.disable(logging.CRITICAL)
    try:
        run(organization)
    except Exception as error:
        print(f"Slack connection interrupted ({type(error).__name__}). Retrying.")
        raise SystemExit(1) from None


def run(organization):
    from slack_sdk import WebClient
    from slack_sdk.socket_mode import SocketModeClient
    from slack_sdk.errors import SlackApiError
    from odoo import api, SUPERUSER_ID

    app = json.loads(APPS.read_text())[organization]
    db = registry()
    web = WebClient(token=app["bot"], timeout=10)
    identity = web.auth_test()
    team = identity["team_id"]
    if not identity.get("bot_id") or not team or not identity.get("user_id"):
        raise ValueError("Workspace bot required")
    key = app["binding"]

    def write(*, event=None, channels=None):
        with db.cursor() as cr:
            cr.execute("SET LOCAL lock_timeout = '500ms'")
            env = api.Environment(cr, SUPERUSER_ID, {})
            org = env["waveacross.organization"].search([("external_key", "=", organization)], limit=1)
            if not org:
                return
            if event is None:
                env["waveacross.slack.directory"]._refresh(org, key, team, identity["team"], channels)
            else:
                env["waveacross.source"]._push_slack(org, key, team, event)

    client = SocketModeClient(app_token=app["app"], web_client=web, concurrency=1)
    client.socket_mode_request_listeners.append(receiver(identity, lambda event: write(event=event)))
    try:
        channels = joined_channels(web)
        client.connect()
        while True:
            write(channels=channels if client.is_connected() else None)
            sleep(60)
            try:
                channels = joined_channels(web)
            except SlackApiError as error:
                write(channels=None)
                if error.response.status_code != 429:
                    raise
                sleep(max(1, int(error.response.headers.get("Retry-After", "60"))))
                channels = joined_channels(web)
    finally:
        client.close()
        write(channels=None)


if __name__ == "__main__":
    supervise(APPS, listen)
