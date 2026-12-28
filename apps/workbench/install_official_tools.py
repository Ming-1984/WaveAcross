"""Install the pinned official Windows x64 tools into WaveAcross' per-user tools directory."""
from pathlib import Path
import hashlib
import os
import platform
import shutil
import subprocess
import tempfile
from official_sources import TOOLS,install_dir


def install():
    if os.name!="nt" or platform.machine().lower() not in ("amd64","x86_64"):
        raise SystemExit("此安装器支持 Windows x64。")
    npm,node=shutil.which("npm.cmd"),shutil.which("node")
    if not npm or not node:raise SystemExit("安装需要 Node.js LTS 和 npm。")
    with tempfile.TemporaryDirectory(prefix="wa-official-") as scratch:
        # Use Node to launch npm's JS entry, never ask a shell to interpret a path or a token.
        npm_cli=Path(npm).parent/"node_modules/npm/bin/npm-cli.js"
        if not npm_cli.exists():raise SystemExit("未找到标准 Node.js 安装目录中的 npm-cli.js。")
        subprocess.run([node,str(npm_cli),"install","--registry=https://registry.npmjs.org","--ignore-scripts","--no-audit","--no-fund",
            "--prefix",scratch,"@tencentcloud/tmeet@"+TOOLS["tencent"][1],"@larksuite/cli@"+TOOLS["feishu"][1]],check=True)
        modules=Path(scratch)/"node_modules"
        lark=modules/"@larksuite/cli"
        subprocess.run([node,str(lark/"scripts/install.js")],check=True,cwd=lark)
        binaries={"feishu":lark/"bin/lark-cli.exe","tencent":next((modules/"@tencentcloud/tmeet/dist").rglob("tmeet-Windows-x86_64.exe"))}
        for provider,source in binaries.items():
            name,version=TOOLS[provider]
            output=subprocess.check_output([str(source),"-V" if provider=="tencent" else "--version"],text=True)
            if version not in output:raise RuntimeError("工具版本与固定版本不符。")
            dest=install_dir()/version/(name+".exe")
            dest.parent.mkdir(parents=True,exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=dest.parent,delete=False) as f:stage=Path(f.name)
            try:
                shutil.copyfile(source,stage)
                if not dest.exists() or hashlib.sha256(stage.read_bytes()).digest()!=hashlib.sha256(dest.read_bytes()).digest():
                    os.replace(stage,dest)
            finally:stage.unlink(missing_ok=True)
            print(output.strip())
if __name__=="__main__":install()
