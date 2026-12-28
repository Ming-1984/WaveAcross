from contextlib import closing
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from wecom_archive import WINDOW, connect, disable, enable, sync_once, wecom_status
from wecom_finance import FinanceClient, FinanceError


class Stub:
    def __init__(self):
        self.rows = []
        self.error = False
        self.members = {"alice"}

    def internal_members(self, room):
        if self.error:
            raise PermissionError("fixture")
        return self.members

    def page(self, cursor):
        return [i for i in self.rows if i["seq"] > cursor][:2]

    def decode(self, row):
        return row["message"]

    def close(self):
        pass


class WeComTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "enterprise.db"
        self.t = 1700000000
        self.source = Stub()

    def enable(self):
        enable(self.path, "org", "corp", "room", True, self.t*1000)

    def sync(self):
        return sync_once(self.path, lambda corp:self.source, lambda:self.t)

    def status(self):
        return wecom_status(self.path, "org", self.t)

    def send(self, seq, ident, **kwargs):
        message = {"msgid":ident, "msgtime":self.t*1000, "msgtype":"text", "action":"send",
                   "roomid":"room", "from":"alice", "text":{"content":"private discussion"}, **kwargs}
        self.source.rows.append({"seq":seq, "msgid":ident, "message":message})

    def test_scope_identity_history_status(self):
        self.assertEqual(self.status()["state"], "unconfigured")
        self.assertFalse(self.path.exists())
        self.assertEqual(wecom_status(None,"org")["setup"],"missing-path")
        self.assertEqual(self.status()["setup"],"missing-ledger")
        with self.assertRaises(ValueError):
            enable(self.path, "org","corp","room",False)
        self.enable()
        self.assertEqual(self.status()["state"], "awaiting")
        self.assertEqual(wecom_status(self.path,"other")["setup"],"unbound")
        self.send(1, "history", msgtime=self.t*1000-1)
        self.send(2, "allowed")
        self.send(3, "other", roomid="unapproved-room")
        self.send(4, "direct", roomid="")
        self.send(5, "unknown", **{"from":"guest"})
        self.source.rows.append({"seq":6,"msgid":"skip_external"})
        self.source.rows.append({"seq":7,"msgid":"skip_updown_stream"})
        self.send(8, "file", msgtype="file")
        self.sync()
        self.assertEqual(self.status()["received"], 1)
        self.assertNotIn("private discussion", str(self.status()))
        self.assertEqual(wecom_status(self.path,"outsider")["state"], "unconfigured")
        with self.assertRaises(ValueError):
            enable(self.path,"other","corp","room",True)
        self.t += 181
        self.assertEqual(self.status()["state"],"stale")
        self.t += WINDOW
        self.sync()
        self.assertTrue(self.status()["historyGap"])

    def test_rollback_recall_replay_and_restart(self):
        self.enable()
        self.send(1, "a")
        self.send(2, "bad", text={"content":3})
        with self.assertRaises(RuntimeError):
            self.sync()
        with closing(connect(self.path)) as db:
            self.assertEqual(db.execute("SELECT cursor FROM wecom_config").fetchone()[0], "0")
            self.assertEqual(db.execute("SELECT count(*) FROM wecom_text").fetchone()[0], 0)
        self.source.rows.pop()
        self.send(2, "b")
        self.send(3, "recall", action="recall", msgtype="revoke", roomid="", revoke={"pre_msgid":"a"})
        self.send(4, "a")
        self.sync()
        self.assertEqual((self.status()["received"], self.status()["withdrawn"]), (1,1))
        with closing(connect(self.path)) as db:
            self.assertIsNone(db.execute("SELECT content FROM wecom_text WHERE msgid='a'").fetchone()[0])
        self.sync()
        self.assertEqual(self.status()["received"],1)
        self.source.error = True
        with self.assertRaises(PermissionError):
            self.sync()
        self.assertEqual((self.status()["state"],self.status()["received"]), ("unavailable",0))
        disable(self.path)
        self.assertFalse(self.sync())
        self.assertEqual(self.status()["state"],"disabled")
        self.source.error = False
        self.t += 1
        self.enable()
        self.sync()
        self.assertEqual(self.status()["received"],0)

    def test_disable_during_read_and_64_bit_cursor(self):
        self.enable()
        seq = (1<<64)-1
        self.send(seq,"valid")
        normal = self.source.decode
        def interleave(row):
            disable(self.path)
            return normal(row)
        self.source.decode = interleave
        self.assertFalse(self.sync())
        self.assertEqual(self.status()["state"], "disabled")
        self.enable()
        self.source.decode = normal
        self.assertTrue(self.sync())
        with closing(connect(self.path)) as db:
            self.assertEqual(int(db.execute("SELECT cursor FROM wecom_config").fetchone()[0]), seq)

    def test_private_api_rechecks_registered_internal_room_each_page(self):
        client = FinanceClient.__new__(FinanceClient)
        client.corp, client.secret, client.token = "corp", "fixture", None
        with patch("wecom_finance.api", side_effect=[
            {"access_token":"short-lived"}, {"members":[{"memberid":"alice"}]}, {"members":[]}
        ]) as sender:
            self.assertEqual(client.internal_members("room"), {"alice"})
            with self.assertRaises(FinanceError):
                client.internal_members("room")
        calls = sender.call_args_list
        self.assertEqual(calls[0].args[0], "gettoken")
        self.assertEqual(calls[1].args, ("msgaudit/groupchat/get", {"access_token":"short-lived"}, {"roomid":"room"}))
        self.assertEqual(calls[1], calls[2])


if __name__ == "__main__":
    unittest.main()
