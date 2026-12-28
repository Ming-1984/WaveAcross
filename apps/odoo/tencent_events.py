"""Wake Odoo on official smart.minutes events. No titles, meeting IDs or transcripts cross this pipe."""

import asyncio
import signal
from contextlib import suppress

from event_db import registry


async def listen(source_id, key, wake):
    from odoo.addons.waveacross_workspace import tencent

    path = tencent.profile(key)
    while True:
        if not (path / "connected").is_file():
            return
        # One process per consenting profile. The CLI scopes its Linux bus
        # socket by TMEET_CLI_CONFIG_DIR. Never stop the account-wide bus.
        process = await asyncio.create_subprocess_exec(
            str(tencent.TOOL),
            "event",
            "consume",
            "--event-id",
            "smart.minutes",
            "--jq",
            "true",
            "--quiet",
            env=tencent.cli.environment(path),
            cwd=path,
            stdin=asyncio.subprocess.DEVNULL,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
        try:
            async for line in process.stdout:
                if line.strip() == b"true":
                    wake(source_id, key)
        finally:
            if process.returncode is None:
                with suppress(ProcessLookupError):
                    process.terminate()
                try:
                    await asyncio.wait_for(process.wait(), timeout=4)
                except asyncio.TimeoutError:
                    with suppress(ProcessLookupError):
                        process.kill()
                    await process.wait()
        await asyncio.sleep(30)


async def supervise(db):
    from odoo import SUPERUSER_ID, api

    def wake(source_id, key):
        with db.cursor() as cr:
            cr.execute("SET LOCAL lock_timeout = '1s'")
            api.Environment(cr, SUPERUSER_ID, {})["waveacross.source"]._wake_recordings(source_id, key)

    stopped = asyncio.Event()
    asyncio.get_running_loop().add_signal_handler(signal.SIGTERM, stopped.set)
    tasks = {}
    try:
        while not stopped.is_set():
            with db.cursor() as cr:
                current = api.Environment(cr, SUPERUSER_ID, {})["waveacross.source"]._listeners()
            for uid, task in list(tasks.items()):
                if uid not in current.items() or task.done():
                    task.cancel()
                    await asyncio.gather(task, return_exceptions=True)
                    del tasks[uid]
            for uid in current.items():
                if uid not in tasks:
                    tasks[uid] = asyncio.create_task(listen(*uid, wake))
            with suppress(asyncio.TimeoutError):
                await asyncio.wait_for(stopped.wait(), timeout=5)
    finally:
        for task in tasks.values():
            task.cancel()
        await asyncio.gather(*tasks.values(), return_exceptions=True)


if __name__ == "__main__":
    asyncio.run(supervise(registry()))
