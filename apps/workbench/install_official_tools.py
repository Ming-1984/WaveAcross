"""Install the pinned official Windows x64 tools into WaveAcross' per-user tools directory."""
import hashlib
import os
from pathlib import Path
import platform
import shutil
import subprocess
import tempfile

from node_tools import npm_command
from official_sources import CLI_PROJECT, TOOLS, install_dir


def check_version(provider, output):
    name, version = TOOLS[provider]
    if output.split() not in ([name, "version", version], [name, "version", "v" + version]):
        raise RuntimeError(f"{name} 需要版本 {version}，请核对下载的安装包。")


def install_binary(provider, source):
    name, version = TOOLS[provider]
    flag = "-V" if provider == "tencent" else "--version"
    output = subprocess.check_output([str(source), flag], text=True, timeout=30)
    check_version(provider, output)
    dest = install_dir() / version / (name + ".exe")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=dest.parent, delete=False) as staged:
        stage = Path(staged.name)
    try:
        shutil.copyfile(source, stage)
        if not dest.exists() or digest(stage) != digest(dest):
            os.replace(stage, dest)
    finally:
        stage.unlink(missing_ok=True)
    print(output.strip())


def digest(path):
    with path.open("rb") as binary:
        return hashlib.file_digest(binary, "sha256").digest()


def install():
    if os.name != "nt" or platform.machine().lower() not in ("amd64", "x86_64"):
        raise SystemExit("此安装器支持 Windows x64。")
    node = shutil.which("node")
    command = npm_command(node, os.environ)
    if not node or not command:
        raise SystemExit("安装需要 Node.js LTS 和 npm。")
    with tempfile.TemporaryDirectory(prefix="wa-official-") as scratch:
        for name in ("package.json", "package-lock.json"):
            shutil.copyfile(CLI_PROJECT / name, Path(scratch) / name)
        subprocess.run([*command, "ci", "--ignore-scripts", "--no-audit", "--no-fund"], cwd=scratch, check=True)
        modules = Path(scratch) / "node_modules"
        lark = modules / "@larksuite/cli"
        subprocess.run([node, str(lark / "scripts/install.js")], check=True, cwd=lark)
        tmeet, = (modules / "@tencentcloud/tmeet/dist").rglob("tmeet-Windows-x86_64.exe")
        install_binary("feishu", lark / "bin/lark-cli.exe")
        install_binary("tencent", tmeet)


if __name__ == "__main__":
    install()
