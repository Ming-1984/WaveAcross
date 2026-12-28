"""Optional real OpenSSH client test. The temporary SSH peer has one key and one loopback listen port."""
import asyncio
from contextlib import closing
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
from tempfile import TemporaryDirectory
import time

import asyncssh
from check import run


def listening(port):
    try:
        with socket.create_connection(("127.0.0.1",port),timeout=.25):
            return True
    except OSError:
        return False


def wait_listener(port, expected, process=None):
    until=time.monotonic()+12
    while time.monotonic()<until:
        if process and process.poll() is not None:
            raise RuntimeError(process.stderr.read(1000).decode(errors="replace"))
        if listening(port)==expected:
            return
        time.sleep(.08)
    raise RuntimeError("The assigned loopback listener did not reach its expected state")


async def main(prefix):
    ssh=shutil.which("ssh")
    if not ssh:
        raise RuntimeError("OpenSSH client required")
    with closing(socket.socket()) as unused:
        unused.bind(("127.0.0.1",0))
        reserved=unused.getsockname()[1]
    client_key=asyncssh.generate_private_key("ssh-ed25519")
    host_key=asyncssh.generate_private_key("ssh-ed25519")

    class Peer(asyncssh.SSHServer):
        def begin_auth(self, username):
            return True
        def public_key_auth_supported(self):
            return True
        def validate_public_key(self, username, key):
            return username=="member-test" and key==client_key.convert_to_public()
        def server_requested(self, listen_host, listen_port):
            return listen_host=="127.0.0.1" and listen_port==reserved

    with TemporaryDirectory() as directory:
        root=Path(directory)
        identity=root/"identity"
        identity.write_bytes(client_key.export_private_key())
        if os.name=="nt":
            who=subprocess.check_output(["whoami","/user","/fo","csv","/nh"])
            sid=re.search(rb"S-1-[0-9-]+",who)[0].decode("ascii")
            subprocess.run(["icacls",str(identity),"/inheritance:r","/grant:r","*"+sid+":F"],capture_output=True,check=True)
        else:
            os.chmod(identity,0o600)
        async with await asyncssh.create_server(Peer,"127.0.0.1",0,server_host_keys=[host_key]) as server:
            ssh_port=server.get_port()
            known=root/"known_hosts"
            known.write_bytes(f"[127.0.0.1]:{ssh_port} ".encode()+host_key.export_public_key())
            config=root/"config"
            config.write_text("")
            def forward(stack, local_port):
                args=[ssh,"-F",str(config),"-n","-N","-T","-i",str(identity),"-p",str(ssh_port),
                      "-o","BatchMode=yes","-o","IdentitiesOnly=yes","-o","StrictHostKeyChecking=yes",
                      "-o",f'UserKnownHostsFile="{known.as_posix()}"',"-o","ExitOnForwardFailure=yes",
                      "-R",f"127.0.0.1:{reserved}:127.0.0.1:{local_port}","member-test@127.0.0.1"]
                process=subprocess.Popen(args,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
                def disconnect():
                    if process.poll() is None:
                        process.terminate()
                        process.wait(timeout=5)
                    process.stderr.close()
                    wait_listener(reserved,False)
                stack.callback(disconnect)
                wait_listener(reserved,True,process)
                other=subprocess.run(args,stdin=subprocess.DEVNULL,capture_output=True,timeout=12)
                assert other.returncode!=0, "A second tunnel must not replace the first one"
                return reserved,disconnect
            await asyncio.to_thread(run,prefix,forward)
    version=subprocess.run([ssh,"-V"],capture_output=True,text=True).stderr.strip()
    print(f"PASS: {version} to AsyncSSH {asyncssh.__version__}; unique remote loopback port, second bind rejected, "
          "cited Pi answer over SSH and visible offline fallback after disconnect.")


if __name__=="__main__":
    asyncio.run(main(sys.argv[1] if len(sys.argv)>1 else None))
