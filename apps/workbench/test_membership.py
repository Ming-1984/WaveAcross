from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from tests.browser.legacy.membership import Memberships
from tests.browser.legacy.member_signin import MemberSignIn
from room import Room
from catalog import MeetingCatalog


class MemberAccountTests(unittest.TestCase):
    def setUp(self):
        directory=tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        path=Path(directory.name)/"members.sqlite"
        self.a=Memberships(Room(path,"a"),"创业组")
        self.b=Memberships(Room(path,"b"),"研究组")

    def test_reopening_uses_the_registered_name(self):
        self.assertEqual(Memberships(self.b.room, None).organization,"研究组")

    def test_invited_login_survives_restart_and_revocation(self):
        signin=MemberSignIn(self.a.room)
        data=dict(username="Researcher",password="test-password-123")
        code=self.a.invite()["invite"]
        session=signin.authenticate(dict(data,invite=code),register=True)
        account=MemberSignIn(self.a.room).account(session)
        self.assertEqual(self.a.groups(account["id"]),[])
        other_account=self.b.issue("其他成员")["account_id"]
        with self.assertRaises(ValueError):self.a.join(other_account,code)
        self.a.join(account["id"],code)
        self.assertEqual(self.a.groups(account["id"]),[dict(id="a",name="创业组")])
        with self.assertRaises(ValueError):
            signin.authenticate(dict(data,username="another",invite=code),register=True)
        with self.assertRaises(ValueError):
            signin.authenticate(dict(data,password="incorrect"))
        other=signin.authenticate(data)
        signin.logout(session)
        self.assertIsNone(signin.account(session))
        self.assertEqual(signin.account(other),account)
        self.a.revoke_account(account["id"])
        self.assertIsNone(signin.account(other))
        with self.assertRaises(ValueError):signin.authenticate(data)

    def test_existing_member_sets_login_without_changing_memberships(self):
        person=self.a.issue("Existing")
        self.b.join(person["account_id"],self.b.invite()["invite"])
        signin=MemberSignIn(self.a.room)
        data=dict(username="member-login",password="test-password-321")
        session=signin.authenticate(data,existing=person["token"])
        self.assertEqual(signin.account(session)["id"],person["account_id"])
        self.assertEqual(len(self.a.groups(person["account_id"])),2)
        with self.assertRaises(ValueError):
            signin.authenticate(dict(data,username="second-login"),existing=person["token"])

    def test_invite_has_one_redeemer_and_expires(self):
        accounts=[self.a.issue("同名成员") for _ in range(2)]
        invitation=self.b.invite()["invite"]
        def join(person):
            try:
                return self.a.join(person["account_id"],invitation)
            except ValueError:
                return None
        with ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(join,accounts))
        self.assertCountEqual(results,["b",None])
        winner=accounts[results.index("b")]
        ident=winner["account_id"]
        self.assertEqual(self.b.join(ident,invitation),"b")
        self.assertEqual(len(self.a.groups(ident)),2)
        self.b.leave(ident,"b")
        with self.assertRaises(ValueError):
            self.a.join(ident,invitation)
        expired=self.b.invite()
        with patch("tests.browser.legacy.membership.time.time",return_value=expired["expires"]+1), self.assertRaises(ValueError):
            self.a.join(ident,expired["invite"])
        self.assertIsNotNone(self.a.principal(winner["token"],"a"))

    def test_membership_checked_again_before_write_and_pending_claim_released(self):
        member=self.a.issue("林")
        ident,key=member["account_id"],member["token"]
        self.a.join(ident,self.b.invite()["invite"])
        actor=self.a.principal(key,"b")
        self.b.room.save_finding(dict(topic="t",version=1,title="问题",finding="判断",conditions="室温",next="复测"))
        self.b.room.followup(actor,dict(action="claim",topic="t",version=1))
        self.assertTrue(self.b.leave(ident,"b"))
        self.assertEqual(self.b.room.finding("t")["versions"][0]["task"]["stage"],"open")
        history=self.b.room.finding("t")["versions"][0]["history"]
        self.assertEqual([(e["action"],e["by"]) for e in history],[("claim","林"),("release","系统")])
        with self.assertRaises(PermissionError):
            self.b.room.post(actor,dict(nonce="repeat-000",body="晚到消息"))
        with self.assertRaises(PermissionError):
            MeetingCatalog(self.b.room).write(actor,dict(key="key",card=None,revision=0))
        self.a.room.save_finding(dict(topic="t",version=1,title="其他组织问题",finding="复核",conditions="低温",next="复测"))
        self.a.room.followup(self.a.principal(key,"a"),dict(action="claim",topic="t",version=1))
        self.assertTrue(self.a.revoke_account(ident))
        self.assertEqual([e["action"] for e in self.a.room.finding("t")["versions"][0]["history"]],["claim","release"])
        self.assertEqual(history,self.b.room.finding("t")["versions"][0]["history"])
        self.assertIsNone(self.a.account(key))
        self.assertEqual(self.a.groups(ident),[])
        self.assertEqual(self.a.roster(),[])
