"""Optional outbound Feishu event receiver. No listener and no browser credentials."""
import json
import logging
from pathlib import Path

from event_db import registry, supervise

APPS = Path("/run/secrets/feishu_apps")


def dispatcher(app_id, deliver):
    import lark_oapi as lark

    def receive(data):
        if data.header.app_id != app_id or not data.event.sender or data.event.sender.sender_type != "user":
            return
        message = data.event.message
        if not message or message.chat_type != "group" or message.message_type not in ("text", "post"):
            return
        deliver({"chat_id": message.chat_id, "message_id": message.message_id,
                 "create_time": message.create_time, "update_time": message.update_time, "parent_id": message.parent_id,
                 "thread_id": message.thread_id, "root_id": message.root_id,
                 "msg_type": message.message_type, "body": {"content": message.content},
                 "sender": {"sender_type": "user"}})

    def recall(data):
        if data.header.app_id != app_id:
            return
        item = data.event
        when = int(item.recall_time or data.header.create_time)
        deliver({"chat_id": item.chat_id, "message_id": item.message_id,
                 "deleted": True, "recall_time": when * 1000 if when < 10**11 else when})

    return (lark.EventDispatcherHandler.builder("", "")
            .register_p2_im_message_receive_v1(receive)
            .register_p2_im_message_recalled_v1(recall).build())


def run(organization):
    # The SDK can log frame contents or the connection URL, including on errors.
    logging.disable(logging.CRITICAL)
    import lark_oapi as lark
    from odoo import api, SUPERUSER_ID
    from psycopg2.errors import SerializationFailure, UniqueViolation

    app = json.loads(APPS.read_text())[organization]
    db = registry()

    def deliver(event):
        # A concurrent history page may have committed first. Retry with a new
        # snapshot. Never acknowledge a failed write as successful.
        for attempt in range(2):
            try:
                with db.cursor() as cr:
                    cr.execute("SET LOCAL lock_timeout = '500ms'")
                    env = api.Environment(cr, SUPERUSER_ID, {})
                    env["waveacross.source"]._push_feishu(organization, app["id"], app["binding"], event)
                return
            except (SerializationFailure, UniqueViolation):
                if attempt:
                    raise

    def accept(event):
        try:
            deliver(event)
        except Exception as error:
            print(f"Feishu event not committed ({type(error).__name__}). History sync remains enabled.")
            raise

    handler = dispatcher(app["id"], accept)
    client = lark.ws.Client(app["id"], app["secret"], event_handler=handler)
    client.on_reconnecting = lambda: print("Feishu disconnected. Retrying.")
    client.on_reconnected = lambda: print("Feishu reconnected.")
    client.start()


def listen(organization):
    try:
        run(organization)
    except Exception as error:
        print(f"Feishu listener stopped ({type(error).__name__}). Retrying in 30 seconds or less.")
        raise SystemExit(1) from None


if __name__ == "__main__":
    supervise(APPS, listen)
