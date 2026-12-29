"""Persistent, single-organization room. Local grants identify people and external agents."""
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
from uuid import UUID, uuid4


def default_path():
    return Path(os.getenv("OM_ROOM_DB") or Path.home()/".openminutes"/"rooms.sqlite3")


def next_task_time(previous):
    """Keep legacy timestamp preconditions distinct even when the wall clock repeats."""
    now = datetime.now(timezone.utc)
    if previous:
        try:
            prior = datetime.fromisoformat(previous)
        except ValueError:
            prior = None
        if prior and prior.tzinfo and now <= prior:
            now = prior + timedelta(microseconds=1)
    return now.isoformat()

class Room:
    @contextmanager
    def actor_write(self, actor):
        """Recheck the author under the same SQLite write lock as the change."""
        with self.db() as db:
            db.execute("BEGIN IMMEDIATE")
            if actor["id"] != "local-owner" and not self.active_actor(db, actor["id"]):
                raise PermissionError("成员授权已失效")
            yield db

    def __init__(self, path, org, *, initialize=True):
        self.path, self.org = Path(path), org
        if not initialize:
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.db() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS governed_rooms(org TEXT PRIMARY KEY);
                CREATE TABLE IF NOT EXISTS grants(
                    id TEXT PRIMARY KEY, org TEXT NOT NULL, kind TEXT NOT NULL,
                    name TEXT NOT NULL, digest TEXT UNIQUE NOT NULL);
                CREATE TABLE IF NOT EXISTS messages(
                    id INTEGER PRIMARY KEY, org TEXT NOT NULL, actor TEXT NOT NULL,
                    kind TEXT NOT NULL, name TEXT NOT NULL, nonce TEXT NOT NULL,
                    at TEXT NOT NULL, body TEXT NOT NULL, UNIQUE(org,actor,nonce));
                CREATE TABLE IF NOT EXISTS findings(
                    org TEXT NOT NULL, topic TEXT NOT NULL, version INTEGER NOT NULL,
                    title TEXT NOT NULL, finding TEXT NOT NULL, conditions TEXT NOT NULL,
                    next TEXT NOT NULL, at TEXT NOT NULL, withdrawn INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY(org,topic));
                CREATE INDEX IF NOT EXISTS room_order ON messages(org,id);
                CREATE TABLE IF NOT EXISTS finding_versions(
                    org TEXT NOT NULL, topic TEXT NOT NULL, version INTEGER NOT NULL,
                    payload TEXT NOT NULL, reviewer TEXT NOT NULL, at TEXT NOT NULL,
                    task TEXT NOT NULL DEFAULT '{}', history TEXT NOT NULL DEFAULT '[]', PRIMARY KEY(org,topic,version));
            """)

            db.execute("BEGIN IMMEDIATE")
            if "history" not in {r["name"] for r in db.execute("PRAGMA table_info(finding_versions)")}:
                db.execute("ALTER TABLE finding_versions ADD COLUMN history TEXT NOT NULL DEFAULT '[]'")
                # The old ledger only retained the last task state; do not infer intervening actions.
                for row in db.execute("SELECT rowid,task FROM finding_versions").fetchall():
                    task=json.loads(row["task"])
                    snapshot={k:task[k] for k in ("stage","owner","reviewer","report","locator","note","at") if k in task}
                    db.execute("UPDATE finding_versions SET history=? WHERE rowid=?",
                               (json.dumps([{"action":"legacy",**snapshot}],ensure_ascii=False),row["rowid"]))
            for old in db.execute("""SELECT f.* FROM findings f WHERE withdrawn=0 AND NOT EXISTS
                (SELECT 1 FROM finding_versions v WHERE v.org=f.org AND v.topic=f.topic AND v.version=f.version)""").fetchall():
                payload = {key:old[key] for key in ("title","finding","conditions","next")}
                self._record_version(db,old["org"],old["topic"],old["version"],payload,"",old["at"])
            fields={r["name"] for r in db.execute("PRAGMA table_info(messages)")}
            for name, storage in (("reply_to","INTEGER"),("context_topic","TEXT"),("context_version","INTEGER"),("context_retracted","INTEGER NOT NULL DEFAULT 0"),("nomination","INTEGER NOT NULL DEFAULT 0")):
                if name not in fields:
                    db.execute(f"ALTER TABLE messages ADD COLUMN {name} {storage}")

    @contextmanager
    def db(self):
        connection = sqlite3.connect(self.path, timeout=8)
        connection.row_factory = sqlite3.Row
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    @staticmethod
    def governed(db, org):
        return db.execute("SELECT 1 FROM governed_rooms WHERE org=?", (org,)).fetchone() is not None

    def editions_frozen(self, db):
        if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='odoo_edition_owners'").fetchone():
            return False
        return db.execute("SELECT 1 FROM odoo_edition_owners WHERE org=?", (self.org,)).fetchone() is not None

    def local_editions(self, db):
        """Existing governed libraries keep their writer until the per-org handoff."""
        if not self.governed(db, self.org):
            return True
        if self.editions_frozen(db):
            return False
        return bool(db.execute("SELECT 1 FROM findings WHERE org=? LIMIT 1", (self.org,)).fetchone())

    def enable_governance(self):
        if str(UUID(self.org)) != self.org:
            raise ValueError("组织 ID 必须使用 Odoo 审核通过的组织标识")
        with self.db() as db:
            inserted = db.execute("INSERT OR IGNORE INTO governed_rooms VALUES(?)", (self.org,)).rowcount
            if inserted:
                prior_actors = db.execute("""SELECT DISTINCT json_extract(task,'$.actor') FROM finding_versions
                    WHERE org=? AND json_extract(task,'$.stage') IN ('claimed','returned')
                    AND json_extract(task,'$.actor') != 'local-owner'""", (self.org,)).fetchall()
                for (actor,) in prior_actors:
                    self.release_actor_tasks(db, actor, self.org)

    def issue(self, kind, name):
        if kind not in ("person", "agent") or not 1 <= len(name.strip()) <= 80:
            raise ValueError("需要姓名或 Agent 名称（1–80 字）")
        token, ident = secrets.token_urlsafe(32), uuid4().hex
        with self.db() as db:
            db.execute("BEGIN IMMEDIATE")
            if self.governed(db, self.org):
                raise PermissionError("该组织通过 Odoo 管理准入")
            db.execute("INSERT INTO grants VALUES(?,?,?,?,?)",
                       (ident, self.org, kind, name.strip(), hashlib.sha256(token.encode()).hexdigest()))
        return ident, token

    def revoke(self, ident):
        with self.db() as db:
            removed = db.execute("DELETE FROM grants WHERE org=? AND id=?", (self.org, ident)).rowcount
            if removed:
                self.release_actor_tasks(db,ident,self.org)
            return removed

    @staticmethod
    def release_actor_tasks(db, ident, org=None):
        now=datetime.now(timezone.utc).isoformat()
        db.execute("""UPDATE finding_versions SET task=json_object('stage','open','at',?),
            history=json_insert(history,'$[#]',json_object('action','release','by','系统','kind','system','at',?,
                'note','负责人授权已结束','owner',json_extract(task,'$.owner')))
            WHERE json_extract(task,'$.actor')=? AND json_extract(task,'$.stage') IN ('claimed','returned')
            AND (? IS NULL OR org=?)""",(now,now,ident,org,org))

    def principal(self, token):
        with self.db() as db:
            row = db.execute("""SELECT id,kind,name FROM grants WHERE org=? AND digest=?
                             AND NOT EXISTS(SELECT 1 FROM governed_rooms WHERE org=grants.org)""",
                             (self.org, hashlib.sha256(token.encode()).hexdigest())).fetchone()
            return dict(row) if row else None

    def active_actor(self, db, ident):
        if self.governed(db, self.org):
            return False
        if ident.startswith("account-"):
            return db.execute("SELECT 1 FROM member_access WHERE account=? AND org=?",(ident,self.org)).fetchone()
        return db.execute("SELECT 1 FROM grants WHERE id=? AND org=?",(ident,self.org)).fetchone()

    def read(self, after):
        with self.db() as db:
            select = """SELECT m.id,m.kind,m.name,m.at,m.body,m.reply_to,m.nomination,
                parent.name AS reply_name,substr(parent.body,1,96) AS reply_excerpt,
                f.topic AS context_topic,json_extract(v.payload,'$.title') AS context_title,
                v.version AS context_version,f.version AS context_current_version
                FROM messages m
                LEFT JOIN messages parent ON parent.id=m.reply_to AND parent.org=m.org
                LEFT JOIN finding_versions v ON v.org=m.org AND v.topic=m.context_topic
                    AND v.version=m.context_version AND m.context_retracted=0
                LEFT JOIN findings f ON f.topic=m.context_topic AND f.org=m.org AND f.withdrawn=0
                    AND m.context_retracted=0 AND (m.context_version IS NULL OR v.version IS NOT NULL)
                WHERE m.org=?"""
            if after is None:
                rows = reversed(db.execute(select+" ORDER BY m.id DESC LIMIT 60",(self.org,)).fetchall())
            else:
                rows = db.execute(select+" AND m.id>? ORDER BY m.id LIMIT 60",(self.org,after))
            return [dict(r) for r in rows]

    def findings(self, include_evidence=False, *, after_topic=None, limit=31, governed_only=False):
        """Return current published cards, optionally with their approved public excerpts."""
        evidence_sql = "json_extract(v.payload, '$.evidence')"
        if not include_evidence:
            # Manual and pre-journal cards need no provenance lookup for the summary list.
            evidence_sql = f"""CASE WHEN instr(v.payload, '"journal_seq"') OR instr(v.payload, '"share_status"')
                               THEN {evidence_sql} END"""
        authority = "AND EXISTS(SELECT 1 FROM governed_rooms WHERE org=f.org)" if governed_only else ""
        order = "ORDER BY f.at DESC,f.topic"
        params = [self.org]
        if after_topic is not None:
            order = "AND f.topic > ? ORDER BY f.topic LIMIT ?"
            params.extend((after_topic, limit))
        with self.db() as db:
            db.execute("BEGIN")
            if not self.local_editions(db):
                return []
            rows = db.execute(f"""SELECT f.topic,f.version,f.title,f.finding,f.conditions,f.next,f.at,
                (SELECT MIN(h.version) FROM finding_versions h WHERE h.org=f.org AND h.topic=f.topic) AS first_version
                , {evidence_sql} AS excerpts
                FROM findings f JOIN finding_versions v
                ON v.org=f.org AND v.topic=f.topic AND v.version=f.version
                WHERE f.org=? AND f.withdrawn=0 {authority} {order}""", params)
            cards = []
            for row in rows:
                card = dict(row)
                excerpts = card.pop("excerpts")
                if excerpts:
                    card["evidence"] = json.loads(excerpts)
                cards.append(card)
            self._project_sources(db, cards)
            for card in cards:
                states = [item.get("share_status") or item.get("source_status", "") for item in card.get("evidence", ())]
                if any(states):
                    card["source_states"] = ",".join(states)
                if not include_evidence:
                    card.pop("evidence", None)
            return cards

    def _source_states(self, db, seqs):
        if not seqs or not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='source_scope'").fetchone():
            return {}
        rows = db.execute("""SELECT r.seq,
            CASE WHEN EXISTS (SELECT 1 FROM source_receipt later
                              WHERE later.scope=r.scope AND later.source_id=r.source_id AND later.state='withdrawn')
                      THEN 'withdrawn'
                 WHEN r.state='superseded' THEN 'superseded'
                 WHEN s.last_scan_state='denied' OR r.access_state='denied' THEN 'denied'
                 WHEN s.last_scan_state!='ready' THEN 'unknown'
                 WHEN r.access_state IS NOT NULL AND r.access_state NOT IN ('ready','observed','available') THEN 'unknown'
                 WHEN MAX(CAST(strftime('%s', r.origin_at) AS INTEGER), COALESCE(r.rechecked_at, 0))
                      + CASE s.provider WHEN 'feishu' THEN 86400 ELSE 604800 END < scan.through
                      THEN 'expired'
                 ELSE 'observed' END AS state
            FROM source_receipt r JOIN source_scope s ON s.scope=r.scope
            LEFT JOIN source_scan scan ON scan.scope=r.scope
            WHERE s.org=? AND r.seq IN (SELECT value FROM json_each(?))""",
            (self.org, json.dumps(sorted(seqs))))
        return {row["seq"]: row["state"] for row in rows}

    def _project_sources(self, db, cards):
        """Attach current journal status to public excerpts; keep internal receipt keys private."""
        excerpts = [item for card in cards for item in card.get("evidence", ())]
        for item in excerpts:
            item.pop("withheld_by", None)
            item.pop("withheld_at", None)
        linked = [item for item in excerpts if "journal_seq" in item]
        states = self._source_states(db, {item["journal_seq"] for item in linked})
        for item in linked:
            item["source_status"] = states.get(item.pop("journal_seq"), "unknown")

    @staticmethod
    def _record_version(db, org, topic, version, payload, reviewer, at):
        db.execute("""INSERT INTO finding_versions(org,topic,version,payload,reviewer,at)
                   VALUES(?,?,?,?,?,?)""",(org,topic,version,json.dumps(payload,ensure_ascii=False),reviewer,at))

    def finding(self, topic, actor=None):
        with self.db() as db:
            db.execute("BEGIN")
            if not self.local_editions(db):
                return None
            rows=db.execute("""SELECT v.* FROM finding_versions v JOIN findings f
                ON f.org=v.org AND f.topic=v.topic AND f.withdrawn=0
                WHERE v.org=? AND v.topic=? ORDER BY v.version DESC""",(self.org,topic)).fetchall()
            payloads = [json.loads(row["payload"]) for row in rows]
            self._project_sources(db, payloads)
        if not rows:
            return None
        versions=[]
        for row, payload in zip(rows, payloads):
            task=json.loads(row["task"])
            owner=task.pop("actor",None)
            if not actor or actor["id"]!="local-owner":
                task.pop("draft",None)
                task.pop("draft_at",None)
                task.pop("draft_revision",None)
            versions.append({**payload,"version":row["version"],
                "reviewer":row["reviewer"],"at":row["at"],
                "history":[{k:v for k,v in event.items() if k!="request"} for event in json.loads(row["history"])],
                "task":{"stage":"open",**task,"mine":bool(actor and actor["id"]==owner)}})
        return {"topic":topic,"version":versions[0]["version"],"versions":versions}

    def save_finding(self, data, reviewer=""):
        if not isinstance(data, dict):
            raise ValueError("需要议题摘要")
        topic, version = data.get("topic"), data.get("version")
        if not isinstance(topic, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", topic):
            raise ValueError("无效议题")
        if type(version) is not int or not 1 <= version < 2**31:
            raise ValueError("无效版本")
        if "withhold_excerpt" in data:
            index = data["withhold_excerpt"]
            if set(data) != {"topic", "version", "withhold_excerpt"} or type(index) is not int or not 0 <= index < 5:
                raise ValueError("无效的共享摘录位置")
            with self.db() as db:
                db.execute("BEGIN IMMEDIATE")
                row = db.execute("""SELECT v.payload FROM finding_versions v JOIN findings f
                    ON f.org=v.org AND f.topic=v.topic AND f.withdrawn=0
                    WHERE v.org=? AND v.topic=? AND v.version=?""", (self.org, topic, version)).fetchone()
                payload = json.loads(row["payload"]) if row else {}
                items = payload.get("evidence", [])
                if index >= len(items):
                    raise ValueError("本版没有这段共享摘录")
                if items[index].get("share_status") == "withheld":
                    return
                # Preserve the ordinal used by quotation links and remove the shared text itself.
                items[index] = dict(name="本版已撤下这段共享摘录", locator="", excerpt="", share_status="withheld",
                                    withheld_at=datetime.now(timezone.utc).isoformat(), withheld_by=reviewer)
                db.execute("UPDATE finding_versions SET payload=? WHERE org=? AND topic=? AND version=?",
                           (json.dumps(payload,ensure_ascii=False), self.org, topic, version))
            return
        retract = data.get("withdraw") is True
        fields = ("title","finding","conditions","next")
        expected={"topic","version",*fields}
        if (retract and set(data)!={"topic","version","withdraw"}) or (
                not retract and not expected<=set(data)<=expected|{"evidence","change"}):
            raise ValueError("无效字段")
        if not retract and any(not isinstance(data[k],str) or not 0 < len(data[k].strip()) <= n
                               for k,n in zip(fields,(150,1500,300,300))):
            raise ValueError("摘要、条件、下一步及标题均需填写")
        if not retract:
            evidence=data.get("evidence",[])
            change=data.get("change","")
            if not isinstance(change,str) or len(change)>500 or not isinstance(evidence,list) or len(evidence)>5:
                raise ValueError("请核对变更说明与共享摘录")
            for item in evidence:
                if not isinstance(item,dict) or set(item)-{"journal_seq"}!={"name","locator","excerpt"} or any(
                        not isinstance(item[k],str) or not 0<len(item[k].strip())<=n
                        for k,n in (("name",180),("locator",260),("excerpt",600))):
                    raise ValueError("共享摘录需要来源、定位和选摘")
                if "journal_seq" in item and (type(item["journal_seq"]) is not int or not 0 < item["journal_seq"] < 2**63):
                    raise ValueError("收件引用无效")
            payload={k:data[k] for k in fields}
            if evidence: payload["evidence"]=evidence
            if change: payload["change"]=change
        with self.db() as db:
            db.execute("BEGIN IMMEDIATE")
            prior = db.execute("SELECT * FROM findings WHERE org=? AND topic=?",(self.org,topic)).fetchone()
            if retract:
                if not prior or prior["version"] != version:
                    raise ValueError("版本已变化")
                db.execute("UPDATE findings SET withdrawn=1,finding='',conditions='',next='',title='' WHERE org=? AND topic=?",
                           (self.org,topic))
                db.execute("DELETE FROM finding_versions WHERE org=? AND topic=?",(self.org,topic))
                db.execute("UPDATE messages SET context_retracted=1 WHERE org=? AND context_topic=? AND context_retracted=0",(self.org,topic))
                return
            if prior and prior["version"] >= version:
                if prior["version"] == version and not prior["withdrawn"]:
                    old=db.execute("SELECT payload FROM finding_versions WHERE org=? AND topic=? AND version=?",
                                   (self.org,topic,version)).fetchone()
                    if old and json.loads(old["payload"])==payload:
                        return
                raise ValueError("请检查已共享版本")
            references = {item["journal_seq"] for item in evidence if "journal_seq" in item}
            states = self._source_states(db, references)
            if any(states.get(seq) != "observed" for seq in references):
                raise ValueError("收件状态已变化，请重新核对出处")
            at=datetime.now(timezone.utc).isoformat()
            self._record_version(db,self.org,topic,version,payload,reviewer,at)
            db.execute("""INSERT OR REPLACE INTO findings(org,topic,version,title,finding,conditions,next,at)
                          VALUES(?,?,?,?,?,?,?,?)""",(self.org,topic,version,*(data[k] for k in fields),
                                                    at))

    def _review_revision(self, actor, data):
        if actor["id"]!="local-owner":
            raise PermissionError("需要组织审核者")
        fields={"finding":1500,"conditions":300,"next":300,"change":500}
        precondition = "expected_revision" if "expected_revision" in data else "expected_at"
        if precondition == "expected_revision" and (type(data[precondition]) is not int or data[precondition] < 0):
            raise ValueError("无效的草稿修订号")
        if set(data)!={"action","topic","version",precondition,*fields} or not all(
                isinstance(data[k],str) and 0<len(data[k].strip())<=limit for k,limit in fields.items()):
            raise ValueError("请填写新版判断、适用条件、下一次验证和变化原因")
        topic,v=data["topic"],data["version"]
        if not isinstance(topic,str) or type(v) is not int or not 1<=v<2**31-1:
            raise ValueError("无效的原判断版本")
        edit={k:data[k].strip() for k in fields}
        publish=data["action"]=="publish_revision"
        with self.db() as db:
            db.execute("BEGIN IMMEDIATE")
            row=db.execute("""SELECT h.task,h.payload,f.version FROM finding_versions h JOIN findings f
                ON h.org=f.org AND h.topic=f.topic WHERE h.org=? AND h.topic=? AND h.version=? AND f.withdrawn=0""",
                (self.org,topic,v)).fetchone()
            if not row: raise ValueError("原判断已撤下")
            task=json.loads(row["task"])
            if task.get("stage")!="approved" or task.get("decision")!="revise":
                raise ValueError("需要先复核报告并选择起草新版")
            if task.get("published_version"):
                edition=db.execute("SELECT payload FROM finding_versions WHERE org=? AND topic=? AND version=?",
                    (self.org,topic,task["published_version"])).fetchone()
                if publish and edition and all(json.loads(edition["payload"]).get(k)==val for k,val in edit.items()):
                    return
                raise ValueError("这份报告已用于发布新版")
            if v!=row["version"]: raise ValueError("议题已有新版，请重新核对")
            if not publish and task.get("draft")==edit: return
            revision = task.get("draft_revision", 0)
            previous_time = task.get("draft_at", task["at"])
            expected = revision if precondition == "expected_revision" else previous_time
            if data[precondition] != expected:
                raise ValueError("草稿已变化，请刷新后再确认")
            now=next_task_time(previous_time)
            if publish:
                payload={**edit,"title":json.loads(row["payload"])["title"],"verification_from":v,
                         "evidence":[{"name":f"v{v} 验证报告","locator":task["locator"],"excerpt":task["report"][:600]}]}
                self._record_version(db,self.org,topic,v+1,payload,actor["name"],now)
                db.execute("""UPDATE findings SET version=?,finding=?,conditions=?,next=?,at=?
                             WHERE org=? AND topic=?""",(v+1,edit["finding"],edit["conditions"],edit["next"],now,self.org,topic))
                task["published_version"]=v+1
                task.pop("draft",None)
                task.pop("draft_at",None)
                task.pop("draft_revision",None)
            else:
                task.update(draft=edit,draft_at=now,draft_revision=revision+1)
            db.execute("UPDATE finding_versions SET task=? WHERE org=? AND topic=? AND version=?",
                       (json.dumps(task,ensure_ascii=False),self.org,topic,v))

    def followup(self, actor, data):
        if not isinstance(data,dict):
            raise ValueError("无效验证任务")
        action=data.get("action")
        if action in ("save_revision","publish_revision"):
            return self._review_revision(actor,data)
        keys={"topic","version","action"}
        if "expected_at" in data: keys.add("expected_at")
        if action=="approve" and "decision" in data:
            if data["decision"] not in ("retain","revise"): raise ValueError("无效复核决定")
            keys.add("decision")
        inputs={"claim":(),"release":(),"submit":("report","locator"),"approve":("note",),"return":("note",)}
        if not isinstance(action,str) or action not in inputs or set(data)!=keys|set(inputs[action]):
            raise ValueError("无效验证动作")
        if action in ("approve","return") and actor["id"]!="local-owner":
            raise PermissionError("需要组织审核者")
        for field in inputs[action]:
            if not isinstance(data[field],str) or not 0<len(data[field].strip())<=(1500 if field=="report" else 260):
                raise ValueError("请填写验证结果、出处或复核意见")
        topic,v=data["topic"],data["version"]
        if not isinstance(topic,str) or type(v) is not int or not 0<v<2**31:
            raise ValueError("无效议题或版本")
        with self.actor_write(actor) as db:
            row=db.execute("""SELECT h.task,h.history,f.version FROM finding_versions h JOIN findings f
                ON h.org=f.org AND h.topic=f.topic WHERE h.org=? AND h.topic=? AND h.version=? AND f.withdrawn=0""",
                (self.org,topic,v)).fetchone()
            if not row:
                raise ValueError("议题版本已撤下")
            task=json.loads(row["task"])
            stage=task.get("stage","open")
            mine=actor["id"]==task.get("actor")
            before=task.get("at","")
            if "expected_at" in data and data["expected_at"]!=before:
                events=json.loads(row["history"])
                last=events[-1] if events else {}
                if action=="return" and last.get("kind")=="system" and len(events)>1 and events[-2].get("at")==last["at"]:
                    last=events[-2]
                if last.get("request")==self._followup_key(actor,data):
                    return
                raise ValueError("验证任务已变化，请刷新后重试")
            now=next_task_time(before)
            if action=="claim":
                if stage=="claimed" and mine: return
                if v!=row["version"] or stage!="open": raise ValueError("请刷新当前版本与负责人")
                task=dict(stage="claimed",actor=actor["id"],owner=actor["name"],at=now)
            elif action=="release":
                if stage=="open": return
                if not mine or stage not in ("claimed","returned"): raise ValueError("无法释放当前任务")
                task={"stage":"open","at":now}
            elif action=="submit":
                if mine and stage=="submitted" and all(task[k]==data[k] for k in inputs[action]): return
                if not mine or stage not in ("claimed","returned"): raise ValueError("需要先认领该验证")
                task.update(stage="submitted",report=data["report"],locator=data["locator"],at=now)
                for key in ("note","reviewer"): task.pop(key,None)
            else:
                next_stage="approved" if action=="approve" else "returned"
                if stage==next_stage and task.get("note")==data["note"] and task.get("decision")==data.get("decision"): return
                if stage!="submitted": raise ValueError("需要先提交验证报告")
                if data.get("decision")=="revise" and row["version"]!=v:
                    raise ValueError("当前已有新版，请在最新版本核对")
                task.update(stage=next_stage,note=data["note"],reviewer=actor["name"],at=now)
                if action=="approve" and "decision" in data: task["decision"]=data["decision"]
                if action=="return" and task["actor"]!="local-owner" and not self.active_actor(db,task["actor"]):
                    task.update(stage="open")
                    task.pop("actor");task.pop("owner")
            event={"action":action,"by":actor["name"],"kind":actor.get("kind","person"),"at":now,
                   **{k:data[k] for k in inputs[action]}}
            if action=="approve" and "decision" in data: event["decision"]=data["decision"]
            if "expected_at" in data:
                event["request"]=self._followup_key(actor,data)
            history=json.loads(row["history"])
            history.append(event)
            if action=="return" and task["stage"]=="open":
                history.append({"action":"release","by":"系统","kind":"system","at":now,"note":"负责人授权已结束"})
            db.execute("UPDATE finding_versions SET task=?,history=? WHERE org=? AND topic=? AND version=?",
                       (json.dumps(task,ensure_ascii=False),json.dumps(history,ensure_ascii=False),self.org,topic,v))

    @staticmethod
    def _followup_key(actor, data):
        return hashlib.sha256(json.dumps([actor["id"],data],sort_keys=True).encode()).hexdigest()

    def post(self, actor, data):
        if not isinstance(data, dict) or not {"body","nonce"} <= set(data) <= {"body","nonce","reply_to","context_topic","context_version","nomination"}:
            raise ValueError("无效消息字段")
        body, nonce = data["body"], data["nonce"]
        if not isinstance(body, str) or not 1 <= len(body.strip()) <= 2000:
            raise ValueError("消息需要 1–2000 字")
        if not isinstance(nonce, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{8,100}", nonce):
            raise ValueError("需要稳定的请求标识")
        body = body.strip()
        reply, topic = data.get("reply_to"), data.get("context_topic")
        nomination=data.get("nomination",False)
        if type(nomination) is not bool or nomination and not reply:
            raise ValueError("提名需要指定本组织的原消息")
        version=data.get("context_version")
        if version is not None and (type(version) is not int or not 0<version<2**31 or (not topic and reply is None)):
            raise ValueError("无效议题版本")
        if reply is not None and (type(reply) is not int or not 0<reply<2**63):
            raise ValueError("无效回复")
        if topic is not None and (not isinstance(topic,str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,100}",topic)):
            raise ValueError("无效议题")
        with self.actor_write(actor) as db:
            retracted=0
            if reply is not None:
                parent = db.execute("SELECT context_topic,context_version,context_retracted FROM messages WHERE id=? AND org=?", (reply,self.org)).fetchone()
                if not parent:
                    raise ValueError("找不到此组织里的原消息")
                if topic and topic != parent["context_topic"]:
                    raise ValueError("回复与原消息上下文不同")
                if version is not None and version!=parent["context_version"]:
                    raise ValueError("回复与原消息版本不同")
                topic,version,retracted=parent["context_topic"],parent["context_version"],parent["context_retracted"]
            previous=db.execute("SELECT id,body,reply_to,context_topic,context_version,nomination FROM messages WHERE org=? AND actor=? AND nonce=?",
                                (self.org,actor["id"],nonce)).fetchone()
            if previous:
                if (previous["body"],previous["reply_to"],previous["context_topic"],previous["nomination"]) != (body,reply,topic,nomination) or (version is not None and previous["context_version"]!=version):
                    raise ValueError("同一请求标识已用于其他消息")
                return previous["id"]
            if topic and reply is None:
                edition=db.execute("""SELECT v.version FROM findings f JOIN finding_versions v ON
                    v.org=f.org AND v.topic=f.topic AND v.version=coalesce(?,f.version)
                    WHERE f.org=? AND f.topic=? AND f.withdrawn=0""",(version,self.org,topic)).fetchone()
                if not edition:
                    raise ValueError("此议题版本当前不可共享")
                version=edition["version"]
            row=db.execute("""INSERT INTO messages(org,actor,kind,name,nonce,at,body,reply_to,context_topic,context_version,context_retracted,nomination)
                              VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",(self.org,actor["id"],actor["kind"],actor["name"],nonce,
                              datetime.now(timezone.utc).isoformat(),body,reply,topic,version,retracted,nomination))
            return row.lastrowid


if __name__ == "__main__":
    raise SystemExit("本机成员授权已退役。请使用 Odoo 门户管理成员与 Agent 授权。")
