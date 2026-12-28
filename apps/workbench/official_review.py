"""Prepare review drafts from the copies explicitly submitted to the organization inbox."""
import json
import secrets

from pi_profile import PiProfileError


class OfficialReview:
    def __init__(self, agent):
        self.agent = agent
        self.room = agent.room

    @staticmethod
    def source(provider):
        if provider not in ("feishu", "tencent"):
            raise ValueError("请选择资料来源。")
        return "official:" + provider

    def action(self, org, data):
        if org != self.room.org:
            raise PermissionError()
        operation = data["action"]
        if operation == "review-model":
            return {"model": self.agent.selected_model()}
        source = self.source(data.get("provider"))
        key = self.agent.key(source)
        if operation == "review-enable" and data.get("model") != self.agent.selected_model():
            raise PiProfileError("模型已变化，请重新确认。")
        with self.agent.lock, self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            if self.room.governed(db, org):
                raise PermissionError()
            grant = self.agent.grant(db, source)
            if operation == "review-enable":
                model = data["model"]
                if model.startswith("byok:") and (not self.agent.inline or self.agent.inline["binding"] != model):
                    raise PiProfileError("模型连接已过期，请重新连接。")
                if grant and grant["model"] != model:
                    raise PiProfileError("请先关闭此来源的原模型授权。")
                mark = db.execute("SELECT coalesce(max(seq),0) FROM official_inbox WHERE org=? AND provider=?",
                                  (org, data["provider"])).fetchone()[0]
                db.execute("INSERT OR IGNORE INTO receipt_agent_grant VALUES(?,?,?,?,?,?,?)",
                           (*key, source, model, int(self.agent.clock()), mark))
            elif operation == "review-disable":
                self.agent.clear(db, source)
            elif operation == "review-retry":
                seq = data.get("seq")
                if type(seq) is not int or not grant or not db.execute(
                    "DELETE FROM receipt_agent_job WHERE org=? AND binding=? AND provider=? AND seq=? AND state='failed'",
                    (*key, seq)).rowcount:
                    raise ValueError("该草稿暂时无法重试。")
            elif operation != "review-state":
                raise ValueError("未知整理操作。")
            grant = self.agent.grant(db, source)
            paused = bool(grant and grant["model"].startswith("byok:") and
                          (not self.agent.inline or self.agent.inline["binding"] != grant["model"]))
        self.agent.wake.set()
        return {"model": grant["model"] if grant else None, "paused":paused}

    latest = """NOT EXISTS (SELECT 1 FROM official_inbox newer WHERE newer.org=i.org AND
        newer.provider=i.provider AND newer.source=i.source AND newer.seq>i.seq)"""

    def claim(self):
        agent = self.agent
        with agent.lock, self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            if self.room.governed(db, self.room.org):
                return
            row = db.execute("""SELECT i.seq,i.title,i.source,i.body,i.at,g.provider,g.model FROM receipt_agent_grant g
                JOIN official_inbox i ON i.org=g.org AND g.provider='official:'||i.provider AND i.seq>g.watermark
                LEFT JOIN receipt_agent_job j ON j.org=g.org AND j.binding=g.binding AND j.provider=g.provider AND j.seq=i.seq
                WHERE g.org=? AND g.binding=? AND (j.state IS NULL OR (j.state='running' AND j.started<=?))
                AND (g.model NOT LIKE 'byok:%' OR g.model=?) AND """ + self.latest + " ORDER BY i.seq LIMIT 1",
                (self.room.org, agent.binding, int(agent.clock())-agent.lease,
                 agent.inline["binding"] if agent.inline else "")).fetchone()
            if row:
                attempt = secrets.token_hex(16)
                db.execute("""INSERT OR REPLACE INTO receipt_agent_job(org,binding,provider,seq,state,attempt,started)
                    VALUES(?,?,?,?,'running',?,?)""", (*agent.key(row["provider"]),row["seq"],attempt,int(agent.clock())))
                return row, attempt

    def process_one(self):
        claimed = self.claim()
        if not claimed:
            return False
        row, attempt = claimed
        locator = row["source"] + (" · " + row["at"] if row["at"] else "")
        draft, error = self.agent.summarize(row["body"],row["title"],locator,row["model"])
        with self.agent.lock, self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            if self.room.governed(db,self.room.org):
                return True
            db.execute("""UPDATE receipt_agent_job SET state=?,result=?,error=?,attempt=NULL WHERE org=? AND binding=?
                AND provider=? AND seq=? AND attempt=? AND EXISTS (
                SELECT 1 FROM official_inbox i WHERE i.org=? AND i.seq=? AND """ + self.latest + ")",
                ("failed" if error else "ready", json.dumps(draft,ensure_ascii=False) if draft else None, error,
                 *self.agent.key(row["provider"]),row["seq"],attempt,self.room.org,row["seq"]))
        return True

    def annotate(self, org, page):
        rows = page.get("items", [page])
        if not rows:
            return page
        # Reuse the inbox pagination; fetch statuses only for this page and this organization.
        ids = [item["seq"] for item in rows]
        placeholders = ",".join("?" for seq in ids)
        with self.room.db() as db:
            statuses = db.execute("""SELECT i.seq,g.watermark,j.state,j.result,j.error FROM official_inbox i
                JOIN receipt_agent_grant g ON g.org=i.org AND g.provider='official:'||i.provider
                LEFT JOIN receipt_agent_job j ON j.org=g.org AND j.binding=g.binding AND j.provider=g.provider AND j.seq=i.seq
                WHERE i.org=? AND g.binding=? AND i.seq>g.watermark AND i.seq IN (""" + placeholders +
                ") AND " + self.latest, (org,self.agent.binding,*ids)).fetchall()
        by_id = {row["seq"]:row for row in statuses}
        for item in rows:
            row = by_id.get(item["seq"])
            if row:
                item["reviewState"] = row["state"] or "queued"
                if "body" in item and row["result"]:
                    item["draft"] = json.loads(row["result"])
                if "body" in item and row["error"]:
                    item["reviewError"] = row["error"]
        return page
