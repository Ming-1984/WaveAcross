"""Organization meeting cards. Only fields selected for the member directory are stored."""
import json
import re
import time
from urllib.parse import urlsplit


class CatalogConflict(ValueError):
    pass


class MeetingCatalog:
    def __init__(self, room, *, initialize=True):
        self.room = room
        if not initialize:
            return
        with room.db() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS meeting_cards(
                    id INTEGER PRIMARY KEY, org TEXT NOT NULL, actor TEXT NOT NULL,
                    source_key TEXT NOT NULL, revision INTEGER NOT NULL, published INTEGER NOT NULL, card TEXT, seen INTEGER,
                    UNIQUE(org,actor,source_key), UNIQUE(org,revision));
                CREATE TABLE IF NOT EXISTS catalog_visibility(org TEXT PRIMARY KEY, epoch INTEGER NOT NULL);
                CREATE TRIGGER IF NOT EXISTS catalog_topic_added AFTER INSERT ON findings
                    WHEN NEW.withdrawn=0 BEGIN
                    INSERT INTO catalog_visibility VALUES(NEW.org,1)
                    ON CONFLICT(org) DO UPDATE SET epoch=epoch+1;
                END;
                CREATE TRIGGER IF NOT EXISTS catalog_topic_visibility AFTER UPDATE OF withdrawn ON findings
                    WHEN OLD.withdrawn<>NEW.withdrawn BEGIN
                    INSERT INTO catalog_visibility VALUES(NEW.org,1)
                    ON CONFLICT(org) DO UPDATE SET epoch=epoch+1;
                END;
            """)
            if "seen" not in {r["name"] for r in db.execute("PRAGMA table_info(meeting_cards)")}:
                db.execute("ALTER TABLE meeting_cards ADD COLUMN seen INTEGER")

    @staticmethod
    def normalize(data):
        fields = {"title", "start", "end", "kind", "cities", "join", "topic"}
        if not isinstance(data, dict) or set(data)-{"timeLabel","sourceZone"} != fields:
            raise ValueError("会议字段不完整")
        title, start, end = data["title"], data["start"], data["end"]
        if not isinstance(title, str) or not 1 <= len(title.strip()) <= 180:
            raise ValueError("无效的讨论主题")
        if type(start) is not int or type(end) is not int or not -1051900000 <= start < end <= 4200000000:
            raise ValueError("无效的起止时间")
        if data["kind"] not in ("discussion", "scheduled", "all-day", "invitation", "material"):
            raise ValueError("未知的记录类型")
        if data.get("timeLabel","") not in ("","录制文件结束时间","录制媒体开始时间","原厂录制材料时间","首次收录时间","来源创建时间"):
            raise ValueError("未知的时间依据")
        if "sourceZone" in data:
            zone = data["sourceZone"]
            if (data["kind"] == "all-day" or not isinstance(zone,str) or len(zone)>100 or not re.fullmatch(
                    r"(?:[A-Za-z][A-Za-z0-9_+\-/]*|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])",zone)):
                raise ValueError("无效的来源时区")
        cities = data["cities"]
        if not isinstance(cities, list) or len(cities) > 64 or not all(
                isinstance(v, str) and re.fullmatch(r"[a-z0-9-]{1,80}", v) for v in cities):
            raise ValueError("无效的城市")
        link = data["join"]
        if not isinstance(link, str) or len(link) > 2048:
            raise ValueError("无效的入会链接")
        if link:
            url = urlsplit(link)
            if url.scheme != "https" or not url.hostname or url.username or url.password:
                raise ValueError("入会链接须为 HTTPS")
        topic = data["topic"]
        if topic is not None and not (isinstance(topic,str) and re.fullmatch(r"[A-Za-z0-9_-]{1,100}",topic)):
            raise ValueError("无效的关联议题")
        return dict(data, title=title.strip(), cities=list(dict.fromkeys(cities)))

    def write(self, actor, data):
        if not isinstance(data,dict) or set(data) != {"key","revision","card"}:
            raise ValueError("无效的会议操作")
        key, revision = data["key"], data["revision"]
        if not isinstance(key,str) or not 1 <= len(key) <= 2048 or type(revision) is not int or revision < 0:
            raise ValueError("无效的会议版本")
        card = None if data["card"] is None else json.dumps(self.normalize(data["card"]), ensure_ascii=False, sort_keys=True)
        with self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            if actor["id"] != "local-owner" and self.room.governed(db, self.room.org):
                raise PermissionError("请通过组织门户访问")
            if actor.get("account") and not self.room.active_actor(db,actor["id"]):
                raise PermissionError("成员授权已失效")
            identity = (self.room.org, actor["id"], key)
            old = db.execute("SELECT * FROM meeting_cards WHERE org=? AND actor=? AND source_key=?", identity).fetchone()
            if old and old["card"] == card:
                return {"id":old["id"],"revision":old["revision"]}
            if revision != (old["revision"] if old else 0) or (old is None and card is None):
                raise CatalogConflict("记录已变化，请刷新会议后重试")
            seq = db.execute("SELECT COALESCE(MAX(revision),0)+1 FROM meeting_cards WHERE org=?", (self.room.org,)).fetchone()[0]
            observed = int((time.time()-1577836800)//60)+480
            if old:
                db.execute("UPDATE meeting_cards SET revision=?,card=?,seen=? WHERE id=?", (seq,card,observed,old["id"]))
                ident = old["id"]
            else:
                ident = db.execute("INSERT INTO meeting_cards(org,actor,source_key,revision,published,card,seen) VALUES(?,?,?,?,?,?,?)",
                                   (*identity,seq,observed,card,observed)).lastrowid
            return {"id":ident,"revision":seq}

    def page(self, actor, after, limit=200):
        if not 0 <= after < 2**63 or not 1 <= limit <= 1000:
            raise ValueError("无效的分页范围")
        with self.room.db() as db:
            db.execute("BEGIN")
            epoch = db.execute("SELECT epoch FROM catalog_visibility WHERE org=?", (self.room.org,)).fetchone()
            rows = db.execute("SELECT * FROM meeting_cards WHERE org=? AND revision>? ORDER BY revision LIMIT ?",
                              (self.room.org,after,limit+1)).fetchall()
            items, visible_topics = [], {}
            for row in rows[:limit]:
                item = {"id":row["id"], "revision":row["revision"], "published":row["published"], "seen":row["seen"] or row["published"], "card":json.loads(row["card"]) if row["card"] else None}
                topic = item["card"] and item["card"]["topic"]
                if topic:
                    if topic not in visible_topics:
                        visible_topics[topic] = bool(db.execute("SELECT 1 FROM findings WHERE org=? AND topic=? AND withdrawn=0",
                                                                (self.room.org,topic)).fetchone())
                    if not visible_topics[topic]:
                        item["card"]["topic"] = None
                if row["actor"] == actor["id"]:
                    item["key"] = row["source_key"]
                items.append(item)
        return {"items":items,"after":items[-1]["revision"] if items else after,"more":len(rows)>limit,"visibility":epoch[0] if epoch else 0}
