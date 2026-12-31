"""Start the local Odoo portal with a persistent Compose project and state directory."""
import argparse
from contextlib import contextmanager
import hashlib
import json
from uuid import UUID
from getpass import getpass
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
PACKAGES = HERE.parents[1] / "packages"


def prepare(directory, legacy=False):
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    if os.name == "posix" and directory.stat().st_mode & 0o077:
        raise ValueError("Use an owner-only state directory (mode 0700)")
    (directory / "tools").mkdir(exist_ok=True, mode=0o755)
    for name in ("telegram.bot", "feishu.apps", "slack.apps"):
        path = directory / name
        if not path.exists():
            path.touch(mode=0o444 if os.name == "posix" else 0o600)
    for key in ("pg_admin", "database", "master", "administrator") + (("publications",) if legacy else ()):
        path = directory / (key + ".secret")
        if path.exists():
            if len(path.read_bytes().strip()) < 32:
                raise ValueError(f"Existing secret is incomplete: {path}")
            continue
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "w", encoding="ascii") as stream:
            stream.write(secrets.token_urlsafe(36))
        # Compose mounts these files at /run/secrets for non-root container users.
        # On POSIX the enclosing, owner-only directory controls host access.
        if os.name == "posix":
            path.chmod(0o444)


def replace_secret(path, value):
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, encoding="utf-8", delete=False) as tmp:
        tmp.write(value)
    if os.name == "posix":
        Path(tmp.name).chmod(0o444)
    os.replace(tmp.name, path)


def teams_path(directory, install):
    """Only portals explicitly provisioned for Teams load the optional clients."""
    lock = HERE / "teams-requirements.txt"
    target = directory / ("teams-" + hashlib.sha256(lock.read_bytes()).hexdigest()[:16])
    if install and not target.exists():
        with tempfile.TemporaryDirectory(dir=directory) as tmp:
            staging = Path(tmp) / "packages"
            subprocess.run([sys.executable, "-m", "pip", "install", "--only-binary=:all:", "--no-deps",
                            "--require-hashes", "--no-compile", "--target", str(staging), "-r", str(lock)], check=True)
            staging.rename(target)
    return ":/opt/waveacross/tools/" + target.name if target.is_dir() else ""


def install_tmeet(directory):
    """Install the Linux binary from the same locked npm distribution as the Windows workbench."""
    import shutil
    sys.path.insert(0, str(PACKAGES))
    from official_cli import CLI_PROJECT, npm_command
    npm = npm_command(shutil.which("node"), os.environ)
    if not npm:
        raise SystemExit("Install Node.js and npm to provision the Tencent Meeting CLI.")
    arch = subprocess.check_output(["docker", "version", "--format", "{{.Server.Arch}}"], text=True).strip()
    target = {"amd64": "x86_64", "arm64": "ARM64"}.get(arch)
    if not target:
        raise SystemExit("Tencent Meeting requires an x86-64 or ARM64 Docker server.")
    with tempfile.TemporaryDirectory() as tmp:
        for name in ("package.json", "package-lock.json"):
            shutil.copyfile(CLI_PROJECT / name, Path(tmp) / name)
        subprocess.run([*npm, "ci", "--ignore-scripts", "--no-audit", "--no-fund"], cwd=tmp, check=True)
        binary, = (Path(tmp) / "node_modules/@tencentcloud/tmeet/dist").rglob("tmeet-Linux-" + target)
        target_file = directory / "tmeet"
        with tempfile.TemporaryDirectory(dir=directory) as staging:
            stage = Path(staging) / "tmeet"
            shutil.copyfile(binary, stage)
            # Windows maps 0555 to a read-only attribute that blocks subsequent updates.
            if os.name == "nt" and target_file.is_file():
                target_file.chmod(0o755)
            stage.chmod(0o755)
            os.replace(stage, target_file)


def register_feishu(command, env, project, org):
    # Registration creates a vendor resource. Check the target before requesting it.
    found = subprocess.check_output(command + ["exec", "-T", "db", "psql", "-U", "postgres", "-d", "waveacross",
        "-Atc", f"SELECT count(*) FROM waveacross_organization WHERE state='approved' AND external_key='{UUID(org)}'"],
        env=env, text=True).strip()
    if found != "1":
        raise SystemExit("Choose an approved organization in this running deployment.")
    subprocess.run(command + ["--profile", "feishu-events", "build", "feishu-events"], env=env, check=True)
    # Run the pinned SDK outside the deployment networks and credential mounts.
    result = subprocess.run(["docker", "run", "--rm", "-i", "--log-driver=none", "--read-only",
        "--cap-drop=ALL", "--security-opt=no-new-privileges", "--entrypoint", "python3",
        project + "-feishu-events", "-B", "-"], input=(HERE / "feishu_registration.py").read_bytes(),
        stdout=subprocess.PIPE, timeout=900)
    if result.returncode:
        raise SystemExit("Feishu connection was not saved.")
    return json.loads(result.stdout)


@contextmanager
def feishu_bindings(path):
    # Lock a stable sibling; replace_secret atomically replaces the data file.
    with path.with_suffix(".lock").open("a+b") as lock:
        if os.name == "nt":
            import msvcrt
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        apps = json.loads(path.read_text(encoding="utf8") or "{}")
        yield apps
        replace_secret(path, json.dumps(apps))


def configure_feishu(path, org, remove, register=None):
    if remove:
        with feishu_bindings(path) as apps:
            if not apps.pop(org, None):
                raise ValueError("This organization has no Feishu app.")
        return
    if register:
        if org in json.loads(path.read_text(encoding="utf8") or "{}"):
            raise ValueError("This organization already has a Feishu app.")
        registration = register()
        app, secret = registration["id"], registration["secret"]
    else:
        app = input("Feishu custom App ID: ").strip()
        secret = getpass("Feishu App Secret: ").strip()
    if not isinstance(app, str) or not re.fullmatch(r"cli_[A-Za-z0-9_-]{4,100}", app):
        raise ValueError("Invalid Feishu App ID.")
    if not isinstance(secret, str) or not secret.strip():
        raise ValueError("Empty App Secret.")
    with feishu_bindings(path) as apps:
        if register and org in apps:
            raise ValueError("A Feishu app was connected while waiting for confirmation.")
        if any(key != org and row["id"] == app for key, row in apps.items()):
            raise ValueError("Use a dedicated app for each organization.")
        previous = apps.get(org)
        binding = previous["binding"] if previous and previous["id"] == app else secrets.token_hex(16)
        apps[org] = {"id": app, "secret": secret, "binding": binding}


def configure_slack(path, org, remove):
    apps = json.loads(path.read_text(encoding="utf8") or "{}")
    if remove:
        if not apps.pop(org, None):
            raise ValueError("This organization has no Slack app.")
    else:
        bot = getpass("Slack bot token (xoxb): ").strip()
        app = getpass("Slack Socket Mode app token (xapp): ").strip()
        if not bot.startswith("xoxb-") or not app.startswith("xapp-"):
            raise ValueError("Use a Slack bot token and its Socket Mode app token.")
        if any(k != org and (v["bot"] == bot or v["app"] == app) for k, v in apps.items()):
            raise ValueError("Use a dedicated Slack app for each organization.")
        if any(apps.get(org, {}).get(k) != value for k, value in (("bot", bot), ("app", app))):
            apps[org] = {"bot": bot, "app": app, "binding": secrets.token_hex(16)}
    replace_secret(path, json.dumps(apps))


def runtime_revision(*paths):
    """Compose sees bind mount paths. Include the mounted code in its service configuration."""
    digest = hashlib.sha256()
    for path in sorted(paths):
        digest.update(path.relative_to(HERE.parent.parent).as_posix().encode() + b"\0")
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def publish_map(atlas, page):
    if atlas.is_file() and atlas.read_bytes() == page:
        return
    with tempfile.NamedTemporaryFile(dir=atlas.parent, delete=False) as output:
        output.write(page)
    staged = Path(output.name)
    try:
        staged.chmod(0o644)
        staged.replace(atlas)
    finally:
        staged.unlink(missing_ok=True)


def check_retirement(command, env, state, source):
    # Check the running deployment before changing mounts or stopping any workers.
    for service, target, expected in (("odoo", "/opt/waveacross/web", state / "web"),
                                      ("publications", "/source", source)):
        container = subprocess.check_output(command + ["ps", "-q", service], env=env, text=True).strip()
        if not container:
            raise SystemExit(f"Start the existing {service} service before retiring publications.")
        mounts = json.loads(subprocess.check_output(["docker", "inspect", "--format", "{{json .Mounts}}", container]))
        paths = {expected}
        if os.name == "nt" and expected.drive.endswith(":"):
            # Docker Desktop may report the VM path instead of the host drive.
            paths.add(Path("/run/desktop/mnt/host", expected.drive[0], *expected.parts[1:]))
        if not any(m["Destination"] == target and Path(m["Source"]) in paths for m in mounts):
            raise SystemExit(f"Directory mismatch for {service}. Use the original project and state directory.")
    ports = subprocess.check_output(command + ["port", "odoo", "8069"], env=env, text=True)
    if ports.strip() != "127.0.0.1:" + env["WA_ODOO_PORT"]:
        raise SystemExit("Use the original portal port when retiring publications.")
    # Use the current check even when upgrading a container with an older entrypoint.
    result = subprocess.run(command + ["exec", "-T", "odoo", "python3", "-B", "-", "--check-native"],
                            env=env, input=(HERE / "start_odoo.py").read_bytes())
    if result.returncode:
        raise SystemExit("Publications retirement cancelled. Services have not been changed.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--state-dir", type=Path, default=Path.home() / ".waveacross" / "governance")
    parser.add_argument("--source-dir", type=Path, help="Directory containing the WaveAcross rooms.sqlite3 to publish from")
    parser.add_argument("--legacy-publications", action="store_true", help="Initialize the optional SQLite bridge for migration tests")
    parser.add_argument("--retire-publications", action="store_true", help="Disconnect a running SQLite bridge after migration")
    parser.add_argument("--port", type=int, default=18875)
    parser.add_argument("--project", default="waveacross-governance")
    parser.add_argument("--stop", action="store_true", help="Stop the services and retain the data volumes")
    parser.add_argument("--teams", action="store_true", help="Install Microsoft MSAL and WebVTT for Teams transcripts")
    parser.add_argument("--tencent-meeting", action="store_true", help="Install the pinned Tencent Meeting CLI for member connections")
    parser.add_argument("--tencent-events", action=argparse.BooleanOptionalAction, default=None,
                        help="Notify the Odoo scheduler through the official Tencent Meeting event stream")
    parser.add_argument("--feishu-events", action=argparse.BooleanOptionalAction, default=None,
                        help="Run the optional Feishu WebSocket worker for configured custom apps")
    connector = parser.add_mutually_exclusive_group()
    connector.add_argument("--slack-org", type=UUID, help="Enable a dedicated Slack Socket Mode app for an organization")
    connector.add_argument("--remove-slack-org", type=UUID, help="Remove the Slack binding and stop sharing")
    connector.add_argument("--feishu-org", type=UUID, help="Assign a dedicated Feishu custom app to an organization UUID")
    connector.add_argument("--register-feishu-org", type=UUID, help="Create a dedicated app with Feishu confirmation")
    connector.add_argument("--remove-feishu-org", type=UUID, help="Remove a Feishu app binding and stop sharing")
    connector.add_argument("--telegram-bot", action="store_true", help="Provision a dedicated Telegram bot via a hidden prompt")
    parser.add_argument("--summary-model", help="Enable the private Ollama service and provision this local model for member briefs")
    parser.add_argument("--call-recaps", action=argparse.BooleanOptionalAction, default=None,
                        help="Allow the private summary model to select excerpts from new Discuss meetings")
    parser.add_argument("--topic-matching", action=argparse.BooleanOptionalAction, default=None,
                        help="Enable local BGE-M3 for member questions and permitted meeting or group quotes")
    args = parser.parse_args()
    if args.stop and args.topic_matching is not None:
        parser.error("Change topic matching when starting the workspace")
    if args.call_recaps is not None and not args.summary_model:
        parser.error("Specify --summary-model when changing meeting recaps")
    if args.summary_model and (args.stop or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:/-]{0,95}",args.summary_model)):
        parser.error("Use a local Ollama model name when starting the workspace")
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", args.project) or not 1 <= args.port <= 65535:
        parser.error("Invalid compose project or port")
    state = args.state_dir.resolve()
    saved_source = state / "publication-source.txt"
    retired = state / "publications-retired"
    if retired.exists() and retired.read_text(encoding="utf-8") != args.project:
        parser.error("Use the original Compose project for this state directory")
    # A retired deployment can start with the old drive disconnected.
    configured = args.source_dir
    if not configured and (not retired.exists() or args.legacy_publications) and saved_source.is_file():
        configured = Path(saved_source.read_text(encoding="utf-8").strip())
    source = configured.resolve() if configured else state / "source"
    env = dict(os.environ, WA_STATE_DIR=state.as_posix(), WA_SOURCE_DIR=source.as_posix(), WA_ODOO_PORT=str(args.port))
    command = ["docker", "compose", "-p", args.project, "-f", str(HERE / "compose.yaml")]
    bridge = command + ["-f", str(HERE / "compose.legacy.yaml")]
    if args.retire_publications:
        if any(value != parser.get_default(name) for name, value in vars(args).items()
               if name not in {"state_dir", "project", "port", "retire_publications"}):
            parser.error("Run --retire-publications separately from other configuration changes")
        if retired.exists() or not (source / "rooms.sqlite3").is_file():
            parser.error("Retirement requires an active bridge and its original rooms.sqlite3")
        check_retirement(bridge, env, state, source)
    legacy = not args.retire_publications and bool(
        configured or args.legacy_publications or (not retired.exists() and (source / "rooms.sqlite3").is_file()))
    if legacy and (configured or retired.exists()) and not args.stop and not (source / "rooms.sqlite3").is_file():
        parser.error("The configured legacy source must contain rooms.sqlite3")
    prepare(state, legacy)
    if args.tencent_meeting and not args.stop:
        install_tmeet(state / "tools")
    if args.slack_org or args.remove_slack_org:
        if args.stop or (args.slack_org and not sys.stdin.isatty()):
            parser.error("Configure Slack in an interactive terminal when starting the portal.")
        configure_slack(state / "slack.apps", str(args.slack_org or args.remove_slack_org), bool(args.remove_slack_org))
    feishu_org = args.register_feishu_org or args.feishu_org or args.remove_feishu_org
    if feishu_org:
        if args.stop or (args.feishu_org and not sys.stdin.isatty()):
            parser.error("Configure the app in an interactive terminal when starting the portal.")
        register = (lambda: register_feishu(command, env, args.project, str(feishu_org))) if args.register_feishu_org else None
        configure_feishu(state / "feishu.apps", str(feishu_org), bool(args.remove_feishu_org), register)
    if args.telegram_bot:
        if args.stop or not sys.stdin.isatty():
            parser.error("Configure the bot in an interactive terminal when starting the portal.")
        token = getpass("Dedicated Telegram bot token: ").strip()
        if not re.fullmatch(r"[1-9][0-9]{4,19}:[A-Za-z0-9_-]{20,128}", token):
            parser.error("Invalid Telegram bot token format.")
        replace_secret(state / "telegram.bot", token)
    if args.legacy_publications and not args.stop and not configured:
        source.mkdir(mode=0o755, exist_ok=True)
        if not (source / "rooms.sqlite3").exists():
            sys.path.insert(0, str(HERE.parent / "workbench"))
            from room import Room
            Room(source / "rooms.sqlite3", "local")
    if not args.stop:
        # Build before changing services. Keep the last working page until Odoo is healthy.
        atlas = state / "web" / "member.html"
        page = subprocess.check_output([sys.executable, str(HERE.parent / "web/build.py"), "--member"])
        atlas.parent.mkdir(exist_ok=True)
    if not args.stop:
        addons = (p for p in (HERE / "addons").rglob("*") if p.is_file()
                  and p.suffix in {".py", ".xml", ".po", ".csv", ".js", ".css", ".png", ".webmanifest"}
                  and "tests" not in p.relative_to(HERE).parts)
        env["WA_ODOO_REVISION"] = runtime_revision(
            HERE / "start_odoo.py", HERE.parent.parent / "assets/brand/png/wordmark-black.png",
            *(PACKAGES / "waveacross_runtime").rglob("*.py"), *addons)
        if legacy:
            workbench = HERE.parent / "workbench"
            env["WA_READER_REVISION"] = runtime_revision(
                HERE / "publications.py", workbench / "room.py", workbench / "catalog.py")
    env["WA_TEAMS_PATH"] = teams_path(state / "tools", args.teams and not args.stop)
    if legacy:
        command = bridge
    slack_apps = json.loads((state / "slack.apps").read_text(encoding="utf8") or "{}")
    env["WA_SLACK_BINDINGS"] = json.dumps({org: app["binding"] for org, app in slack_apps.items()})
    slack_command = command + ["--profile", "slack-events"]
    if args.stop or slack_apps or args.remove_slack_org:
        subprocess.run(slack_command + ["stop", "slack-events"], env=env, check=True)
    meeting_setting = state / "tencent-events-enabled"
    meeting_events = meeting_setting.exists() if args.tencent_events is None else args.tencent_events
    meeting_command = command + ["--profile", "tencent-events"]
    if meeting_events and not args.stop and not (state / "tools/tmeet").is_file():
        parser.error("Install the official tool with --tencent-meeting first")
    if meeting_setting.exists() or args.tencent_events is not None or args.stop:
        subprocess.run(meeting_command + ["stop", "tencent-events"], env=env, check=True)
        if not meeting_events:
            meeting_setting.unlink(missing_ok=True)
    event_setting = state / "feishu-events-enabled"
    events = event_setting.exists() if args.feishu_events is None else args.feishu_events
    event_command = command + ["--profile", "feishu-events"]
    if events and not args.stop and not json.loads((state / "feishu.apps").read_text(encoding="utf8") or "{}"):
        if args.feishu_events and not args.remove_feishu_org:
            parser.error("Configure a dedicated Feishu app with --feishu-org first")
        events = False
    # Release old credentials and ORM registries before changing mounts or upgrading.
    if event_setting.exists() or args.feishu_events is not None or args.stop:
        subprocess.run(event_command + ["stop", "feishu-events"], env=env, check=True)
        if not events:
            event_setting.unlink(missing_ok=True)
    model_setting = state / "summary-enabled"
    matching_setting = state / "matching-enabled"
    use_summary = args.summary_model or model_setting.exists()
    use_matching = matching_setting.exists() if args.topic_matching is None else args.topic_matching
    profile = ["--profile", "summary"] if args.stop or use_summary or use_matching else []
    action = ["stop"] if args.stop else ["up", "-d", "--wait", "--wait-timeout", "360"]
    if args.telegram_bot or feishu_org:
        # Replacing a bind-mounted file requires a new mount. Leave PostgreSQL running.
        action.extend(["--force-recreate", "--no-deps", "odoo"])
        subprocess.run(command + profile + ["up", "-d", "--wait", "db"] + (["publications"] if legacy else []) +
                       (["summary"] if profile else []), env=env, check=True)
    subprocess.run(command + profile + action, env=env, check=True)
    if not args.stop:
        publish_map(atlas, page)
    if args.slack_org or args.remove_slack_org:
        shell = 'exec odoo shell --no-http -c "$(ls -t /tmp/wa-*.conf | head -1)" -d waveacross'
        subprocess.run(command + ["exec", "-T", "odoo", "sh", "-ec", shell], env=env, text=True, check=True,
                       input="env['waveacross.slack.directory']._prune()\nenv.cr.commit()\n")
    if slack_apps and not args.stop:
        subprocess.run(slack_command + ["up", "-d", "--build", "--force-recreate", "--no-deps", "--wait", "slack-events"],
                       env=env, check=True)
    if meeting_events and not args.stop:
        subprocess.run(meeting_command + ["up", "-d", "--force-recreate", "--no-deps", "--wait", "tencent-events"],
                       env=env, check=True)
        meeting_setting.touch()
    if events and not args.stop:
        subprocess.run(event_command + ["up", "-d", "--build", "--force-recreate", "--no-deps", "--wait", "feishu-events"],
                       env=env, check=True)
        event_setting.touch()
    if args.summary_model or args.topic_matching is not None:
        ollama = command + ["exec", "-T", "summary", "ollama"]
        provision = [args.summary_model] if args.summary_model else []
        if args.topic_matching:
            provision.append("bge-m3")
        for model in provision:
            available = subprocess.run(ollama + ["show", model], env=env, capture_output=True)
            if available.returncode:
                subprocess.run(ollama + ["pull", model], env=env, check=True)
        shell = 'exec odoo shell --no-http -c "$(ls -t /tmp/wa-*.conf | head -1)" -d waveacross'
        configure = "params = env['ir.config_parameter'].sudo()\n"
        if args.summary_model:
            configure += f"params.set_str('waveacross.summary_model', {args.summary_model!r})\n"
        if args.call_recaps is not None:
            configure += f"params.set_bool('waveacross.call_recaps', {args.call_recaps!r})\n"
        if args.topic_matching is not None:
            configure += f"params.set_bool('waveacross.topic_matching', {args.topic_matching!r})\n"
        subprocess.run(command + ["exec", "-T", "odoo", "sh", "-ec", shell],
                       input=configure + "env.cr.commit()\n", text=True, env=env, check=True)
        if args.summary_model:
            model_setting.touch()
        if args.topic_matching:
            matching_setting.touch()
        elif args.topic_matching is False and matching_setting.exists():
            if not use_summary:
                subprocess.run(command + ["--profile", "summary", "stop", "summary"], env=env, check=True)
            matching_setting.unlink()
    if not args.stop:
        if legacy and (args.source_dir or not saved_source.exists()):
            with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=state, delete=False) as tmp:
                tmp.write(str(source))
            os.replace(tmp.name, saved_source)
        if args.retire_publications:
            subprocess.run(bridge + ["rm", "--stop", "--force", "publications"], env=env, check=True)
            replace_secret(retired, args.project)
        elif legacy:
            retired.unlink(missing_ok=True)
        print(f"http://127.0.0.1:{args.port}/")
        print(f"Initial admin login: admin. Password file: {state / 'administrator.secret'}")


if __name__ == "__main__":
    main()
