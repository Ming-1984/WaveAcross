"""Read one member's explicitly exported WaveAcross snapshot over MCP stdio."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from typing import Annotated

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import CallToolResult, TextContent, ToolAnnotations


def normalize_topic(topic):
    """Upgrade the read-time projection of an older file, leaving the file untouched."""
    version, history = topic.get("version"), topic.get("versions") or []
    withdrawn = {v.get("number") for v in history if v.get("withdrawn")}
    if version == 0:
        state = topic.get("publication_status")
        if state not in ("withdrawn", "unknown"):
            state = "withdrawn" if withdrawn else "pending"
    elif isinstance(version, int) and version > 0:
        state = "withdrawn" if version in withdrawn else "published"
    else:
        state = "unknown"
    topic["publication_status"] = state
    if state != "published":
        topic["finding"] = ""
        topic["conditions"] = ""
    for item in history:
        if item.get("number") == 0 or item.get("withdrawn"):
            item["finding"] = ""


def serve(snapshot_path: Path) -> None:
    server = MCPServer("WaveAcross")
    read_only = ToolAnnotations(read_only_hint=True)
    page = (Path(__file__).resolve().parents[1] / "web" / "index.html").as_uri()

    def read():
        raw = snapshot_path.read_bytes()
        data = json.loads(raw.decode("utf-8-sig"))
        if data.get("format") != "openminutes.snapshot/1":
            raise ToolError("需要 WaveAcross 成员导出的 v1 JSON 快照")
        for key in ("meetings", "topics", "evidence", "changes"):
            if not isinstance(data.get(key), list):
                raise ToolError("快照缺少必要列表")
            for row in data[key]:
                link = row.get("link", "")
                if link.startswith(("#meeting/", "#topic/", "#source/", "#material/", "#receipt/")):
                    row["link"] = page + link
        info = {"kind": "static_export", "generated_at": data.get("generated_at"),
                "scope_id": data.get("scope_id"), "scope": data.get("scope"), "member": data.get("member"),
                "snapshot_id": sha256(raw).hexdigest()}
        for topic in data["topics"]:
            normalize_topic(topic)
        return data, info

    @server.resource("waveacross://snapshot/info", mime_type="application/json")
    def snapshot_info() -> str:
        """Static file provenance. Null generated_at or scope_id means unknown in the source file."""
        _, info = read()
        return json.dumps(info, ensure_ascii=False)

    def find(key: str, item_id: str) -> dict[str, object]:
        data, info = read()
        for row in data[key]:
            if row["id"] == item_id:
                return {**row, "snapshot": info}
        return {"available": False}

    @server.tool(annotations=read_only)
    def list_meetings(status: str = "", limit: int | None = None, cursor: str = "") -> Annotated[CallToolResult, list[dict]]:
        """Read meetings in a static export. Use limit=50 for normal reads (max 200 per page).
        Continue with next_cursor while has_more, keeping status unchanged. A cursor alone reads 50.
        Omitting both paging arguments returns ALL matches, one text block per meeting. Structured content
        always includes result, has_more, next_cursor and snapshot. Null provenance means unknown."""
        data, info = read()
        rows = [row for row in data["meetings"] if not status or row["status"] == status]
        binding = info["snapshot_id"] + ":" + status + ":"
        start = 0
        if cursor:
            offset = cursor.removeprefix(binding)
            if not cursor.startswith(binding) or not offset.isascii() or not offset.isdecimal() or len(offset) > 20:
                raise ToolError("快照、状态筛选或游标已改变，请从第一页重新读取")
            start = int(offset)
        size = len(rows)
        if limit is not None:
            size = max(1, min(200, limit))
        elif cursor:
            size = 50
        batch = rows[start:start + size]
        following = start + len(batch)
        more = following < len(rows)
        result = {"result": batch, "has_more": more, "next_cursor": binding+str(following) if more else None, "snapshot": info}
        blocks = [result] if cursor or limit is not None else batch
        return CallToolResult(content=[TextContent(type="text", text=json.dumps(row, ensure_ascii=False)) for row in blocks],
                              structured_content=result)

    @server.tool(annotations=read_only)
    def search_topics(query: str = "") -> list[dict]:
        """Search by substring across visible topic titles, findings, conditions and evidence."""
        data, info = read()
        terms = query.casefold().split()
        found = []
        for topic in data["topics"]:
            bodies = [e["body"] for e in data["evidence"] if e["topic"] == topic["id"]]
            content = " ".join([topic["title"], topic["finding"], topic["conditions"], *bodies]).casefold()
            if all(term in content for term in terms):
                found.append({**{k: topic[k] for k in ("id", "title", "version", "publication_status", "finding", "link")}, "snapshot": info})
        return found

    @server.resource("ui://openminutes/topic.html", mime_type="text/html;profile=mcp-app")
    def topic_card() -> str:
        return Path(__file__).with_name("topic-card.html").read_text(encoding="utf-8")

    @server.tool(annotations=read_only, meta={"ui":{"resourceUri":"ui://openminutes/topic.html"}})
    def get_topic(topic_id: str) -> dict[str, object]:
        """Read the published finding, revision history, evidence IDs and next validation."""
        return find("topics", topic_id)

    @server.tool(annotations=read_only)
    def get_evidence(evidence_id: str) -> dict[str, object]:
        """Read a visible source excerpt, its locator and applicability conditions."""
        return find("evidence", evidence_id)

    @server.tool(annotations=read_only)
    def list_changes(after: int = 0, limit: int = 50) -> dict[str, object]:
        """Read visible changes after an exclusive cursor, for this same member and scope."""
        data, info = read()
        changes = sorted((c for c in data["changes"] if c["cursor"] > after), key=lambda c: c["cursor"])
        batch = changes[:max(1, min(limit, 200))]
        return {"items": batch, "next_cursor": batch[-1]["cursor"] if batch else after,
                "has_more": len(batch) < len(changes), "snapshot": info}

    read()
    server.run(transport="stdio")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path, help="Path to a member's WaveAcross JSON export")
    serve(parser.parse_args().snapshot.resolve(strict=True))
