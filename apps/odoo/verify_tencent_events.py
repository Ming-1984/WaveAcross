"""Exercise the optional event consumer with two temporary CLI profiles and no vendor account."""

import asyncio
import tempfile
from pathlib import Path
from unittest.mock import patch

from event_db import registry
from tencent import listen

STUB = """#!/usr/bin/python3
import os, signal, sys, time
from pathlib import Path
path = Path.cwd()
assert sys.argv[1:] == ["event","consume","--event-id","smart.minutes","--jq","true","--quiet"]
assert path == Path.home()
assert Path(os.environ["TMEET_CLI_CONFIG_DIR"]) == path / "config"
assert Path(os.environ["TMEET_CLI_DATA_DIR"]) == path / "data"
def stop(*args):
    (path / "stopped").touch()
    sys.exit(0)
signal.signal(signal.SIGTERM, stop)
print('{"title":"ignore"}', flush=True)
print("false", flush=True)
print("true", flush=True)
time.sleep(30)
"""


async def verify(folder):
    from odoo.addons.waveacross_workspace import tencent

    tool = folder / "tmeet"
    tool.write_text(STUB)
    tool.chmod(0o700)
    pairs = {(1, "a" * 48), (2, "b" * 48)}
    received = asyncio.Queue()
    for _, key in pairs:
        (folder / key).mkdir()
        (folder / key / "connected").touch()

    def wake(source, key):
        received.put_nowait((source, key))

    with (
        patch.object(tencent, "profile", side_effect=lambda key: folder / key),
        patch.object(tencent, "TOOL", tool),
    ):
        tasks = [asyncio.create_task(listen(*pair, wake)) for pair in pairs]
        try:
            assert {await asyncio.wait_for(received.get(), timeout=5) for _ in pairs} == pairs
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
        assert received.empty()
        assert all((folder / key / "stopped").exists() for _, key in pairs)


if __name__ == "__main__":
    registry()
    with tempfile.TemporaryDirectory() as tmp:
        asyncio.run(verify(Path(tmp)))
    print("Tencent Meeting CLI fixture: two profiles, scoped wake-ups and cancellation passed.")
