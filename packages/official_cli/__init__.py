"""Resolve npm without passing a command or credentials through a shell."""
import os
from pathlib import Path
import shutil

CLI_PROJECT = Path(__file__).resolve().parent


def npm_command(node, env):
    if os.name == "nt":
        npm = shutil.which("npm.cmd", path=env.get("PATH"))
        if not npm or not node:
            return []
        cli = Path(npm).parent / "node_modules/npm/bin/npm-cli.js"
        return [node, str(cli)] if cli.is_file() else []
    npm = shutil.which("npm", path=env.get("PATH"))
    return [npm] if npm else []
