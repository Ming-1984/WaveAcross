"""Initialize only the dedicated, named WaveAcross database, then serve the portal."""
import ast
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import psycopg2
from odoo import release

DB = "waveacross"
MODULES = ("waveacross_governance", "waveacross_workspace")


def secret(name):
    return (Path("/run/secrets") / name).read_text().strip()


def require_native(cur):
    # Mirror portal.published and EditionReader._owns, including withdrawn editions.
    # Paused organizations may be reactivated, so check the whole database.
    cur.execute("""
        SELECT count(*) FROM waveacross_organization o
        WHERE o.native_meetings IS NOT TRUE OR (
            o.native_editions IS NOT TRUE AND NOT EXISTS (
                SELECT 1 FROM waveacross_publication p WHERE p.organization_id = o.id
            )
        )
    """)
    pending = cur.fetchone()[0]
    if pending:
        raise SystemExit(f"{pending} organization(s) still need the publications bridge. "
                         "Start with --legacy-publications and the original source directory.")


def main():
    password = secret("database")
    if sys.argv[1:] == ["--check-native"]:
        with psycopg2.connect(host="db", dbname=DB, user="odoo", password=password) as conn:
            with conn.cursor() as cur:
                require_native(cur)
        return
    with tempfile.NamedTemporaryFile(mode="w", prefix="wa-", suffix=".conf", delete=False) as config:
        config.write("\n".join((
            "[options]", "db_host = db", "db_user = odoo", "db_password = " + password,
            "db_name = " + DB, "dbfilter = ^waveacross$", "list_db = False",
            "admin_passwd = " + secret("master"), "addons_path = /usr/lib/python3/dist-packages/odoo/addons,/mnt/extra-addons",
            "data_dir = /var/lib/odoo", "without_demo = True", "http_interface = 0.0.0.0",
        )))
    with psycopg2.connect(host="db", dbname="postgres", user="odoo", password=password) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT 1 FROM pg_database WHERE datname=%s", (DB,))
            empty = cur.fetchone() is None
    # Keep HTTP closed during installation and before setting a non-default administrator password.
    if empty:
        # A URL-safe random password can begin with a dash. Keep it attached
        # to the option so the CLI never parses it as another flag.
        result = subprocess.run(["odoo", "db", "-c", config.name, "init", "--language", "zh_CN",
                                 "--password=" + secret("administrator"), DB])
        if result.returncode:
            raise RuntimeError("Could not initialize the portal database")
    with psycopg2.connect(host="db", dbname=DB, user="odoo", password=password) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT latest_version FROM ir_module_module WHERE name='base' AND state='installed'")
            base = cur.fetchone()
            if not base or not base[0].startswith(release.series + "."):
                raise RuntimeError("The database major version differs from the Odoo runtime. Restore a migrated copy before starting.")
            cur.execute("SELECT name, latest_version FROM ir_module_module WHERE state='installed' AND name IN %s", (MODULES,))
            installed = dict(cur.fetchall())
    versions = {module: ast.literal_eval((Path("/mnt/extra-addons") / module / "__manifest__.py").read_text())["version"]
                for module in MODULES}
    for module, installed_version in installed.items():
        if tuple(map(int, installed_version.split("."))) > tuple(map(int, versions[module].split("."))):
            raise RuntimeError(f"Installed {module} is newer than the mounted addon; use matching code or a matching backup.")
    missing = [m for m in MODULES if m not in installed]
    upgrades = [m for m in MODULES if m in installed and installed[m] != versions[m]]
    flags = (["-i", ",".join(missing)] if missing else []) + (["-u", ",".join(upgrades)] if upgrades else [])
    if flags:
        subprocess.run(["odoo", "-c", config.name, "-d", DB, "--no-http", "--stop-after-init", *flags], check=True)
    with psycopg2.connect(host="db", dbname=DB, user="odoo", password=password) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT name, latest_version FROM ir_module_module WHERE state='installed' AND name IN %s", (MODULES,))
            actual = dict(cur.fetchall())
            if actual != versions:
                raise RuntimeError(f"WaveAcross addon versions differ after setup: expected {versions}, installed {actual}")
            if not Path("/run/secrets/publication_service").is_file():
                require_native(cur)
            cur.execute("SELECT key,value FROM ir_config_parameter WHERE key IN ('waveacross.self_signup_initialized','waveacross.portal_initialized','web.base.url','web.base.url.freeze')")
            settings = dict(cur.fetchall())
            cur.execute("""
                SELECT p.enabled FROM auth_oauth_provider p
                JOIN ir_model_data d ON d.res_id = p.id AND d.model = 'auth.oauth.provider'
                WHERE d.module = 'auth_oauth' AND d.name = 'provider_openerp'
            """)
            odoo_com_enabled = any(row[0] for row in cur.fetchall())
    defaults = (None, "http://localhost:8069")
    needs_local_url = settings.get("web.base.url") in defaults and not settings.get("web.base.url.freeze")
    if needs_local_url or odoo_com_enabled or settings.get("waveacross.self_signup_initialized") != "1" or settings.get("waveacross.portal_initialized") != "1":
        configure = """
from pathlib import Path
import os
from odoo.tools import BinaryBytes
settings = env['ir.config_parameter'].sudo()
if not settings.get_bool('web.base.url.freeze') and settings.get_str('web.base.url') in (None, '', 'http://localhost:8069'):
    port = int(os.environ.get('WA_LOCAL_PORT', '18875'))
    settings.set_str('web.base.url', f'http://127.0.0.1:{port}')
odoo_com = env.ref('auth_oauth.provider_openerp', raise_if_not_found=False)
if odoo_com and odoo_com.enabled:
    odoo_com.enabled = False
if settings.get_str('waveacross.self_signup_initialized') != '1':
    settings.set_str('auth_signup.invitation_scope', 'b2c')
    settings.set_str('waveacross.self_signup_initialized', '1')
if settings.get_str('waveacross.portal_initialized') != '1':
    company = env.ref('base.main_company')
    if company.uses_default_logo:
        company.write({'logo': BinaryBytes(Path('/opt/waveacross/wordmark.png').read_bytes(), filename='WaveAcross.png')})
    if company.with_context(lang='en_US').name == 'My Company':
        company.write({'name': 'WaveAcross'})
    settings.set_str('waveacross.portal_initialized', '1')
env.cr.commit()
"""
        subprocess.run(["odoo", "shell", "-c", config.name, "-d", DB, "--no-http"],
                       input=configure,
                       text=True, check=True)
    # Only this subdirectory is mounted into the optional meeting event receiver.
    (Path("/var/lib/odoo") / "waveacross-tmeet").mkdir(mode=0o700, exist_ok=True)
    os.execvp("odoo", ["odoo", "-c", config.name])


if __name__ == "__main__":
    main()
