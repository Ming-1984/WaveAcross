"""Open a headless registry for optional event receivers."""

from pathlib import Path
from multiprocessing import get_context
import json
from time import sleep


def registry():
    from odoo import tools
    from odoo.orm.registry import Registry

    tools.config.parse_config(
        [
            "--no-http",
            "--db_host=db",
            "--db_user=odoo",
            "-d",
            "waveacross",
            "--addons-path=/usr/lib/python3/dist-packages/odoo/addons,/mnt/extra-addons",
        ],
        setup_logging=False,
    )
    tools.config["db_password"] = Path("/run/secrets/database").read_text().strip()
    return Registry("waveacross")


def supervise(apps, listen):
    # Each SDK client owns its connection loop. A bad app must not stop the others.
    workers = dict.fromkeys(json.loads(apps.read_text() or "{}"))
    if not workers:
        raise SystemExit("No applications configured")
    context = get_context("spawn")
    print(f"Starting {len(workers)} event listener(s)")
    while True:
        for org, process in workers.items():
            if not process or not process.is_alive():
                workers[org] = context.Process(target=listen, args=(org,), daemon=True)
                workers[org].start()
        sleep(30)
