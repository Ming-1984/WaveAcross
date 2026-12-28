"""Install the repository's locked Pi dependencies only when the local owner requests it."""
import json
from hashlib import sha256
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from threading import Lock


class RuntimeInstaller:
    def __init__(self, env=None, project=None):
        self.env=dict(os.environ if env is None else env)
        self.project=Path(project) if project else Path(__file__).with_name("pi-harness")
        self.custom=self.env.get("WA_PI_INSTALL")
        self.root=Path(self.custom) if self.custom else self.project
        self.lock=Lock()
        self.process=None
        self.failed=False
        self.node=None
        self.version=None

    def _status(self):
        if self.process:
            result=self.process.poll()
            if result is None:return {"state":"installing","message":"正在下载并安装锁定版本的 Pi 组件。"}
            self.failed=result!=0
            self.process=None
        node=shutil.which("node",path=self.env.get("PATH"))
        if node and self.node!=node:
            self.node=node
            try:
                value=subprocess.check_output([node,"--version"],env=self.env,timeout=5,text=True,
                                              creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
                self.version=tuple(int(part) for part in value.strip().lstrip("v").split(".")[:3])
            except (ValueError,OSError,subprocess.SubprocessError):
                self.version=None
        if not node or not self.version or self.version<(22,19,0):
            return {"state":"unavailable","message":"请在部署电脑安装 Node.js 22.19 或更高版本，然后重新打开工作台。"}
        modules = self.root / "node_modules"
        try:
            packages = json.loads((self.project / "package-lock.json").read_text(encoding="utf-8"))["packages"]
            ready = all(
                (modules / name / "dist/index.js").is_file()
                and json.loads((modules / name / "package.json").read_text(encoding="utf-8"))["version"]
                == packages["node_modules/" + name]["version"]
                for name in ("@earendil-works/pi-ai", "@earendil-works/pi-coding-agent")
            )
        except (OSError, ValueError, KeyError, TypeError):
            ready = False
        if ready:return {"state":"ready","message":"整理组件已就绪。"}
        if self.custom:return {"state":"unavailable","message":"请由部署者在指定的 Pi 安装目录准备锁定版本的组件。"}
        if self.failed:return {"state":"failed","message":"安装没有完成，请检查部署电脑的网络和目录权限后重试。"}
        return {"state":"missing","message":"此工作台尚未安装整理组件。"}

    def status(self):
        with self.lock:return self._status()

    def command(self):
        if os.name=="nt":
            npm=shutil.which("npm.cmd",path=self.env.get("PATH"))
            cli=Path(npm).parent/"node_modules/npm/bin/npm-cli.js" if npm else None
            return [self.node,str(cli)] if cli and cli.is_file() else []
        npm=shutil.which("npm",path=self.env.get("PATH"))
        return [npm] if npm else []

    def install(self):
        # All local workspaces share one locked npm project. Recheck once earlier installs finish.
        marker=sha256(str(self.project.resolve()).encode()).hexdigest()[:24]
        with sqlite3.connect(Path(tempfile.gettempdir())/("waveacross-pi-"+marker+".lock"),timeout=240) as guard:
            guard.execute("BEGIN IMMEDIATE")
            status=self.status()
            if status["state"]=="ready":return 0
            command=self.command()
            if not command or status["state"] not in ("missing","failed"):return 1
            code=subprocess.call([*command,"ci","--ignore-scripts","--no-fund","--no-audit"],cwd=self.project,env=self.env)
            return 0 if code==0 and self.status()["state"]=="ready" else 1

    def start(self):
        with self.lock:
            status=self._status()
            if status["state"] not in ("missing","failed"):return status
            if not self.command():return {"state":"unavailable","message":"部署电脑缺少 npm，请安装完整的 Node.js 环境。"}
            env={k:v for k,v in self.env.items() if not k.upper().startswith(("WA_","OM_","PI_"))}
            try:
                self.process=subprocess.Popen([sys.executable,"-B",str(Path(__file__).resolve()),str(self.project.resolve())],
                      cwd=self.project,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,
                      stderr=subprocess.DEVNULL,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
            except OSError:
                self.failed=True
            return self._status()


if __name__=="__main__":
    raise SystemExit(RuntimeInstaller(project=sys.argv[1] if len(sys.argv)>1 else None).install())
