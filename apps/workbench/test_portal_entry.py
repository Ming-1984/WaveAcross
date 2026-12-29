"""Keep the default member route and the operator's local session separate."""
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from urllib.parse import urlsplit

from room import Room
from tests.browser.legacy.membership import Memberships


class PortalEntry(unittest.TestCase):
    def test_retired_mode_fails_before_opening_storage(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "unused.sqlite"
            env = dict(os.environ, OM_ROOM_DB=str(path), OM_MEMBERSHIP_MODE="local")
            result = subprocess.run([sys.executable, "-B", str(Path(__file__).with_name("server.py")), "--port", "0"],
                                    env=env, capture_output=True, timeout=8)
            self.assertEqual(result.returncode, 2)
            self.assertFalse(path.exists())

    def test_default_uses_only_odoo_for_member_access(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "room.sqlite3"
            room = Room(path, "local")
            previous = Memberships(room, "本机").issue("旧成员")
            env = {k:v for k,v in os.environ.items() if not k.startswith("OM_")}
            env.update(OM_ROOM_DB=str(path), PYTHONUTF8="1", OM_ODOO_PORT="18994")
            service = subprocess.Popen([sys.executable, "-Bu", str(Path(__file__).with_name("server.py")), "--port", "0"],
                                       env=env, stdout=subprocess.PIPE, encoding="utf-8")
            try:
                url = urlsplit(service.stdout.readline().strip().split()[-1])
                conn = HTTPConnection(url.hostname,url.port,timeout=6)
                def request(method,path,data=None,headers=None):
                    base = {"Origin":f"http://{url.netloc}", "Content-Type":"application/json"}
                    conn.request(method,path,json.dumps(data) if data is not None else None,{**base,**(headers or {})})
                    res=conn.getresponse()
                    return res.status, dict(res.getheaders()),res.read()
                for route,destination in (("/","/map"),("/map","/map"),("/map?meeting=1","/map"),
                                          ("/room","/research")):
                    status,headers,_ = request("GET",route)
                    self.assertEqual(status,302)
                    self.assertEqual(headers["Location"],"http://127.0.0.1:18994/my/waveacross"+destination)
                for retired in ("/approve", "/member-map.js", "/member-account.js", "/member-signin.js"):
                    self.assertEqual(request("GET",retired)[0],410)
                status,_,_=request("GET","/api/session",headers={"Authorization":"Bearer "+previous["token"]})
                self.assertEqual(status,403)
                for route in ("/auth/login", "/auth/create-account", "/auth/invitation", "/auth/activate",
                              "/auth/logout", "/api/browser-access", "/api/memberships/join", "/api/memberships/leave",
                              "/api/member-invite", "/api/member-account", "/api/member-remove"):
                    self.assertEqual(request("POST",route)[0],403)
                status,headers,_=request("POST","/api/owner",{"ticket":url.fragment})
                self.assertEqual(status,204)
                owner={"Cookie":headers["Set-Cookie"].split(";")[0]}
                for route in ("/api/member-invite", "/api/member-account", "/api/member-remove", "/api/browser-access"):
                    self.assertEqual(request("POST",route,headers=owner)[0],403)
                self.assertEqual(request("GET","/member-atlas",headers=owner)[0],403)
                self.assertEqual(request("GET","/api/member-directory",headers=owner)[0],403)
                self.assertEqual(request("GET","/",headers=owner)[0],200)
                conn.close()
                with room.db() as db:
                    self.assertEqual(db.execute("SELECT name FROM member_accounts").fetchall()[0][0], "旧成员")
                    self.assertFalse(db.execute(
                        "SELECT name FROM sqlite_master WHERE name IN ('member_login','member_session')"
                    ).fetchall())
            finally:
                service.terminate()
                service.wait(timeout=10)
                service.stdout.close()
