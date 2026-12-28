"""Optional outbound Feishu event receiver. No listener and no browser credentials."""
import json
import logging
from multiprocessing import get_context
from pathlib import Path
from time import sleep

APPS = Path("/run/secrets/feishu_apps")


def registry():
    from odoo import tools
    from odoo.orm.registry import Registry

    tools.config.parse_config(["--no-http", "--db_host=db", "--db_user=odoo", "-d", "waveacross",
                               "--addons-path=/usr/lib/python3/dist-packages/odoo/addons,/mnt/extra-addons"],
                              setup_logging=False)
    tools.config["db_password"] = Path("/run/secrets/database").read_text().strip()
    return Registry("waveacross")


def dispatcher(app_id, deliver):
    import lark_oapi as lark

    def receive(data):
        if data.header.app_id != app_id or not data.event.sender or data.event.sender.sender_type != "user":
            return
        message = data.event.message
        if not message or message.chat_type != "group" or message.message_type not in ("text", "post"):
            return
        deliver({"chat_id": message.chat_id, "message_id": message.message_id,
                 "create_time": message.create_time, "update_time": message.update_time,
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


def main():
    # Each SDK client owns a blocking asyncio loop. A bad app must not stop the others.
    workers = dict.fromkeys(json.loads(APPS.read_text() or "{}"))
    if not workers:
        raise SystemExit("No Feishu applications configured")
    context = get_context("spawn")
    print(f"Starting {len(workers)} Feishu listener(s)")
    while True:
        for org, process in workers.items():
            if not process or not process.is_alive():
                workers[org] = context.Process(target=listen, args=(org,), daemon=True)
                workers[org].start()
        sleep(30)


if __name__ == "__main__":
    main()
