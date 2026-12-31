"""Run only on a disposable portal. Local SDK frames, real ORM, rolled back."""
import argparse
import asyncio
from contextlib import closing
from datetime import timedelta
import json
import logging
from time import monotonic, time
from unittest.mock import Mock, patch
from uuid import uuid4

import lark_oapi as lark
from lark_oapi.ws.client import Frame, loop
from websockets.asyncio.server import serve
from odoo import api, fields, SUPERUSER_ID
from odoo.tests.common import new_test_user

from worker import dispatcher, registry


async def exercise(env, count):
    from odoo.addons.waveacross_workspace import feishu

    tag = uuid4().hex
    owner = new_test_user(env, login="events-owner-" + tag, groups="base.group_portal")
    reviewer = new_test_user(env, login="events-review-" + tag, groups="waveacross_governance.group_platform_reviewer")
    org = env["waveacross.organization"].with_user(owner).create({"name": "QA", "proof": "test"})
    org.with_user(reviewer)._transition("approve", "QA")
    org = org.sudo()
    app = {"id": "cli_test", "secret": "local-fixture", "binding": tag}
    chat = "oc_" + tag
    sources = env["waveacross.source"]
    row = sources.create({"organization_id": org.id, "operator_id": owner.id, "state": "active",
                          "provider": "feishu", "channel": chat, "name": "local", "account": tag,
                          "since": fields.Datetime.now() - timedelta(minutes=1)})
    failures = []

    def deliver(event):
        try:
            sources._push_feishu(org.external_key, app["id"], tag, event)
            env.flush_all()
        except Exception as exc:
            failures.append(exc)
            raise

    handler = dispatcher(app["id"], deliver)
    client = lark.ws.Client(app["id"], app["secret"], event_handler=handler, log_level=lark.LogLevel.ERROR)
    peers = asyncio.Queue()
    durations = []

    async def accept(ws):
        await peers.put(ws)
        await ws.wait_closed()

    async def send(kind, data, app_id="cli_test"):
        start = monotonic()
        header = {"event_type": "im.message." + kind + "_v1", "app_id": app_id,
                  "event_id": uuid4().hex, "create_time": str(int(time() * 1000))}
        frame = Frame(SeqID=1, LogID=1, service=1, method=1)
        for key, value in {"type": "event", "message_id": header["event_id"], "sum": "1",
                           "seq": "0", "trace_id": "local"}.items():
            frame.headers.add(key=key, value=value)
        frame.payload = json.dumps({"schema": "2.0", "header": header, "event": data}).encode()
        await ws.send(frame.SerializeToString())
        frame.ParseFromString(await asyncio.wait_for(ws.recv(), 3))
        if failures:
            raise failures[0]
        assert json.loads(frame.payload)["code"] == 200
        durations.append(monotonic() - start)

    messages = env["waveacross.source.message"]
    domain = [("source_id", "=", row.id)]
    stamp = str(int(time() * 1000))
    identity = {"message_id": "om_local", "chat_id": chat}
    message = {**identity, "create_time": stamp, "chat_type": "group", "message_type": "text", "parent_id": "om_sdk_parent",
               "content": json.dumps({"text": "local SDK test"})}
    data = {"sender": {"sender_type": "user"}, "message": message}
    apps = Mock(read_text=lambda **kw: json.dumps({org.external_key: app}))
    async with serve(accept, "127.0.0.1", 0) as server:
        url = f"ws://127.0.0.1:{server.sockets[0].getsockname()[1]}/?device_id=qa&service_id=1"
        with patch.object(feishu, "APPS", apps), patch.object(client, "_get_conn_url", return_value=url):
            client._reconnect_nonce = 0
            await client._connect()
            ws = await asyncio.wait_for(peers.get(), 3)
            await send("receive", data, "cli_wrong")
            await send("receive", {**data, "message": {**message, "chat_type": "p2p"}})
            await send("receive", {**data, "message": {**message, "chat_id": "oc_other"}})
            assert not row.feishu_event_at and not messages.search_count(domain)
            await send("receive", data)
            item = messages.search(domain).ensure_one()
            assert row._citation(item.id)["text"] == "local SDK test"
            assert item.feishu_parent_key == "om_sdk_parent" and not item._feishu_parent_quote()
            await ws.close()
            ws = await asyncio.wait_for(peers.get(), 3)
            await send("receive", data)
            assert messages.search_count(domain) == 1
            await send("receive", {**data, "message": {
                **message, "message_id": "om_sdk_parent", "thread_id": "omt_sdk", "parent_id": None,
            }})
            parent = messages.search(domain + [("external_id", "=", "om_sdk_parent")]).ensure_one()
            assert parent.feishu_thread_key == "omt_sdk" and parent.feishu_thread_due
            assert item._feishu_parent_quote()["id"] == parent.id
            await send("recalled", {**identity, "recall_time": stamp})
            assert item.withdrawn and not item.body and not row._citation(item.id)
            for number in range(count):
                await send("receive", {**data, "message": {**message, "message_id": f"om_load_{number}"}})
            assert messages.search_count(domain) == count + 2
            row._stop("QA")
            await send("receive", {**data, "message": {**message, "message_id": "om_new"}})
            assert messages.search_count(domain) == count + 2
            # End the SDK receive task before closing the local endpoint.
            for task in asyncio.all_tasks() - {asyncio.current_task()}:
                if task.get_coro().__name__ == "_receive_message_loop":
                    task.cancel()
            await ws.close()
    print(f"Feishu SDK loopback: {len(durations)} ACKs, max {max(durations)*1000:.1f} ms, reconnect OK")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--messages", type=int, default=0, help="Additional sequential deliveries before disconnect")
    args = parser.parse_args()
    logging.getLogger("Lark").disabled = True  # deliberate disconnect below
    with closing(registry().cursor()) as cursor:
        loop.run_until_complete(exercise(api.Environment(cursor, SUPERUSER_ID, {}), args.messages))
        cursor.rollback()
