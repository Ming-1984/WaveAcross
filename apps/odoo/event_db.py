"""Open a headless registry for optional event receivers."""

from pathlib import Path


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
