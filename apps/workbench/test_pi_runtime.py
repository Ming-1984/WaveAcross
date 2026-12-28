import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from pi_runtime import RuntimeInstaller


class RuntimeVersionTest(unittest.TestCase):
    @patch("pi_runtime.shutil.which", return_value="node")
    @patch("pi_runtime.subprocess.check_output", return_value="v24.0.0")
    def test_external_modules_must_match_the_repository_lock(self, *_):
        with TemporaryDirectory() as directory:
            project = Path(directory)
            external = project / "external"
            runtime = RuntimeInstaller({"WA_PI_INSTALL": str(external)}, project)
            packages = {}
            for name, version in (("pi-ai", "2.0.0"), ("pi-coding-agent", "2.0.1")):
                key = "node_modules/@earendil-works/" + name
                module = external / key
                (module / "dist").mkdir(parents=True)
                (module / "dist/index.js").touch()
                packages[key] = {"version": version}
                (module / "package.json").write_text(json.dumps(packages[key]), encoding="utf8")
            self.assertEqual(runtime.status()["state"], "unavailable")
            lock = project / "package-lock.json"
            lock.write_text(json.dumps({"packages": packages}), encoding="utf8")
            self.assertEqual(runtime.status()["state"], "ready")
            packages[key]["version"] = "2.1.0"
            lock.write_text(json.dumps({"packages": packages}), encoding="utf8")
            self.assertEqual(runtime.status()["state"], "unavailable")
