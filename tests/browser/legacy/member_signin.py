"""Invite-only personal sign-in for local workspaces. Governed organizations use Odoo."""
from collections import deque
import secrets
from threading import Lock
import time
from uuid import uuid4

from .membership import digest


class MemberSignIn:
    lifetime = 14 * 86400

    def __init__(self, room):
        self.room = room
        self.attempts = deque()
        self.lock = Lock()
        with room.db() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS member_login (
                    username TEXT PRIMARY KEY, account TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS member_session (
                    credential TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL);
            """)

    def limit(self):
        now = time.monotonic()
        with self.lock:
            while self.attempts and self.attempts[0] < now - 60:
                self.attempts.popleft()
            if len(self.attempts) >= 20:
                raise ValueError("尝试过于频繁，请稍后再试。")
            self.attempts.append(now)

    def invitation(self, db, code, account=None):
        if not isinstance(code, str) or not 1 <= len(code) <= 128:
            raise ValueError("邀请已失效，请联系邀请人。")
        row = db.execute("""SELECT i.org,o.name FROM member_invites i JOIN member_organizations o ON o.org=i.org
            WHERE i.credential=? AND i.redeemed_by IS NULL AND i.expires>?
            AND NOT EXISTS(SELECT 1 FROM member_invite_registration r WHERE r.credential=i.credential AND r.account IS NOT ?)
            AND NOT EXISTS(SELECT 1 FROM governed_rooms WHERE org=i.org)""", (digest(code), time.time(),account)).fetchone()
        if not row:
            raise ValueError("邀请已使用或过期，请联系邀请人。")
        return dict(row)

    def authenticate(self, data, *, register=False, existing=None):
        from werkzeug.security import check_password_hash, generate_password_hash
        required = {"username","password","invite"} if register else {"username","password"}
        if set(data) != required or not all(isinstance(v,str) for v in data.values()):
            raise ValueError("请填写账号和密码。")
        name, password = data["username"].strip(), data["password"]
        if not 1 <= len(name) <= 64 or not name.isprintable() or not 1 <= len(password) <= 128:
            raise ValueError("请检查账号和密码。")
        self.limit()
        if register or existing:
            if len(password)<12:
                raise ValueError("请使用至少 12 个字符的密码。")
            if register:
                with self.room.db() as db:
                    self.invitation(db,data["invite"])
            password_hash = generate_password_hash(password)
        with self.room.db() as db:
            if register or existing:
                db.execute("BEGIN IMMEDIATE")
                if db.execute("SELECT 1 FROM member_login WHERE username=?", (name.casefold(),)).fetchone():
                    raise ValueError("此账号已使用，请登录或换一个账号名。")
                if existing:
                    row=db.execute("SELECT id FROM member_accounts WHERE credential=?",(digest(existing),)).fetchone()
                    if not row or db.execute("SELECT 1 FROM member_login WHERE account=?",(row["id"],)).fetchone():
                        raise ValueError("个人授权无效或已设置登录账号。")
                    account=row["id"]
                else:
                    self.invitation(db,data["invite"])
                    account = "account-"+uuid4().hex
                    db.execute("INSERT INTO member_accounts VALUES(?,?,?)",(account,name,digest(secrets.token_urlsafe(32))))
                    db.execute("INSERT INTO member_invite_registration VALUES(?,?)",(digest(data["invite"]),account))
                db.execute("INSERT INTO member_login VALUES(?,?,?)",(name.casefold(),account,password_hash))
            else:
                row=db.execute("""SELECT a.id,l.password_hash FROM member_login l JOIN member_accounts a ON a.id=l.account
                    WHERE l.username=?""",(name.casefold(),)).fetchone()
                if not row or not check_password_hash(row["password_hash"],password):
                    raise ValueError("账号或密码不正确。")
                account=row["id"]
            session=secrets.token_urlsafe(32)
            db.execute("DELETE FROM member_session WHERE expires<=?",(time.time(),))
            db.execute("INSERT INTO member_session VALUES(?,?,?)",(digest(session),account,int(time.time())+self.lifetime))
            return session

    def account(self, session):
        if not session:return None
        with self.room.db() as db:
            row=db.execute("""SELECT a.id,a.name FROM member_session s JOIN member_accounts a ON a.id=s.account
                WHERE s.credential=? AND s.expires>?""",(digest(session),time.time())).fetchone()
            return dict(row) if row else None

    def logout(self, session):
        with self.room.db() as db:
            db.execute("DELETE FROM member_session WHERE credential=?",(digest(session),))
