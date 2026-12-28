"""Portable member accounts and organization invitations for a shared WaveAcross database."""
import hashlib
import json
import os
import secrets
import time
from uuid import uuid4

from room import Room, default_path


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


class Memberships:
    def __init__(self, room, organization):
        self.room = room
        with room.db() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS member_accounts(id TEXT PRIMARY KEY, name TEXT NOT NULL, credential TEXT UNIQUE NOT NULL);
                CREATE TABLE IF NOT EXISTS member_organizations(org TEXT PRIMARY KEY, name TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS member_access(account TEXT NOT NULL, org TEXT NOT NULL, PRIMARY KEY(account,org));
                CREATE TABLE IF NOT EXISTS member_invites(credential TEXT PRIMARY KEY, org TEXT NOT NULL, expires INTEGER NOT NULL,
                    redeemed_by TEXT);
                CREATE TABLE IF NOT EXISTS member_invite_registration(credential TEXT PRIMARY KEY, account TEXT NOT NULL);
            """)
            fallback="本机研究空间" if room.org=="local" else room.org
            db.execute("INSERT OR IGNORE INTO member_organizations VALUES(?,?)",(room.org,organization or fallback))
            if organization:
                db.execute("UPDATE member_organizations SET name=? WHERE org=?",(organization,room.org))
            self.organization=db.execute("SELECT name FROM member_organizations WHERE org=?",(room.org,)).fetchone()[0]

    def issue(self, name):
        name = name.strip()
        if not 1 <= len(name) <= 80:
            raise ValueError("需要成员名称（1–80 字）")
        ident, token = "account-"+uuid4().hex, "wa-member-"+secrets.token_urlsafe(32)
        with self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            if self.room.governed(db, self.room.org):
                raise PermissionError("该组织通过 Odoo 管理准入")
            db.execute("INSERT INTO member_accounts VALUES(?,?,?)",(ident,name,digest(token)))
            db.execute("INSERT INTO member_access VALUES(?,?)",(ident,self.room.org))
        return {"account_id":ident,"token":token}

    def invite(self):
        code, expires = secrets.token_urlsafe(32), int(time.time())+7*86400
        with self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            if self.room.governed(db, self.room.org):
                raise PermissionError("该组织通过 Odoo 管理准入")
            db.execute("INSERT INTO member_invites VALUES(?,?,?,NULL)",(digest(code),self.room.org,expires))
        return {"invite":code,"expires":expires}

    def account(self, token):
        with self.room.db() as db:
            row=db.execute("SELECT id,name FROM member_accounts WHERE credential=?",(digest(token),)).fetchone()
            return dict(row) if row else None

    def groups(self, account):
        with self.room.db() as db:
            return [dict(row) for row in db.execute("""SELECT o.org AS id,o.name FROM member_access m
                JOIN member_organizations o ON m.org=o.org WHERE m.account=?
                AND NOT EXISTS(SELECT 1 FROM governed_rooms WHERE org=m.org) ORDER BY o.name,o.org""",(account,))]

    def roster(self):
        with self.room.db() as db:
            return [dict(row) for row in db.execute("""SELECT a.id,a.name FROM member_accounts a
                JOIN member_access m ON m.account=a.id WHERE m.org=?
                AND NOT EXISTS(SELECT 1 FROM governed_rooms WHERE org=m.org) ORDER BY a.name,a.id""",(self.room.org,))]

    def principal(self, token, org):
        with self.room.db() as db:
            row=db.execute("""SELECT a.id,a.name,m.org FROM member_accounts a JOIN member_access m ON m.account=a.id
                WHERE a.credential=? AND m.org=?
                AND NOT EXISTS(SELECT 1 FROM governed_rooms WHERE org=m.org)""",(digest(token),org)).fetchone()
            return {**dict(row),"kind":"person","account":row["id"]} if row else None

    def join(self, account, code):
        if not isinstance(code,str) or not 1<=len(code)<=128:
            raise ValueError("邀请无效或已失效")
        with self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            if not db.execute("SELECT 1 FROM member_accounts WHERE id=?",(account,)).fetchone():
                raise PermissionError("账号授权已失效")
            key=digest(code.strip())
            invite=db.execute("SELECT * FROM member_invites WHERE credential=?",(key,)).fetchone()
            if not invite or invite["expires"] < time.time() or invite["redeemed_by"] not in (None,account):
                raise ValueError("邀请无效或已失效")
            org=invite["org"]
            if self.room.governed(db, org):
                raise PermissionError("该组织通过 Odoo 管理准入")
            reserved=db.execute("SELECT account FROM member_invite_registration WHERE credential=?",(key,)).fetchone()
            if reserved and reserved[0]!=account:
                raise ValueError("该邀请已由其他账号使用")
            already=db.execute("SELECT 1 FROM member_access WHERE account=? AND org=?",(account,org)).fetchone()
            if invite["redeemed_by"] and not already:
                raise ValueError("需要新的组织邀请")
            if not already:
                db.execute("INSERT INTO member_access VALUES(?,?)",(account,org))
            if not invite["redeemed_by"]:
                db.execute("UPDATE member_invites SET redeemed_by=? WHERE credential=?",(account,key))
                db.execute("DELETE FROM member_invite_registration WHERE credential=?",(key,))
            return org

    def leave(self, account, org):
        with self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            if not db.execute("DELETE FROM member_access WHERE account=? AND org=?",(account,org)).rowcount:
                return False
            self.room.release_actor_tasks(db,account,org)
            return True

    def revoke_account(self, account):
        with self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            if not db.execute("DELETE FROM member_accounts WHERE id=?",(account,)).rowcount:
                return False
            self.room.release_actor_tasks(db,account)
            for table in ("member_login","member_session"):
                if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone():
                    db.execute(f"DELETE FROM {table} WHERE account=?",(account,))
            db.execute("DELETE FROM member_access WHERE account=?",(account,))
            return True


if __name__ == "__main__":
    raise SystemExit("本机成员授权已退役。请使用 Odoo 门户管理成员与 Agent 授权。")
