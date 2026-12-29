"""Exercise the shipped read-only stdio service against 1,000 isolated meetings."""
import asyncio
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def main():
    server = Path(__file__).resolve().parents[2] / "apps" / "mcp/server.py"
    rows = [{"id": f"meeting-{n}", "title": f"隔离研究 {n}", "status": "已结束" if n % 2 else "进行中",
             "link": f"#meeting/meeting-{n}"} for n in range(1000)]
    data = {"format": "openminutes.snapshot/1", "kind": "static_export", "scope": "研究组",
            "scope_id": "isolated-scope", "generated_at": "2026-12-24T12:00:00.000Z", "member": "隔离读者",
            "meetings": rows, "topics": [], "evidence": [], "changes": []}
    for key, version, withdrawn in [("pending", 0, False), ("published", 1, False), ("withdrawn", 0, True)]:
        history = [{"number": 0, "finding": "旧占位内容"}]
        if version or withdrawn:
            history.append({"number": 1, "finding": "待核查的原句", "withdrawn": withdrawn})
        data["topics"].append({"id": key, "title": "试点议题 "+key, "version": version, "conditions": "实验条件",
                               "finding": "研究已发布" if version else "旧占位内容", "versions": history, "link": "#topic/"+key})
    with TemporaryDirectory() as directory:
        path = Path(directory) / "isolated.json"
        path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        params = StdioServerParameters(command=sys.executable, args=[str(server), str(path)])
        async with stdio_client(params) as (reader, writer), ClientSession(reader, writer) as session:
            await session.initialize()
            tools = {tool.name: tool for tool in (await session.list_tools()).tools}
            assert set(tools) == {"list_meetings", "get_topic", "get_evidence", "search_topics", "list_changes"}
            assert all(tool.annotations.read_only_hint for tool in tools.values())
            card_uri = tools["get_topic"].meta["ui"]["resourceUri"]
            assert card_uri == "ui://openminutes/topic.html"
            card = await session.read_resource(card_uri)
            assert card.contents[0].mime_type == "text/html;profile=mcp-app"
            first = await session.call_tool("list_meetings", {})
            info = json.loads((await session.read_resource("waveacross://snapshot/info")).contents[0].text)
            assert first.structured_content["snapshot"] == info
            assert info["generated_at"] == data["generated_at"] and info["scope_id"] == data["scope_id"]
            assert len(first.content) == len(first.structured_content["result"]) == 1000
            assert first.structured_content["has_more"] is False and first.structured_content["next_cursor"] is None
            assert json.loads(first.content[0].text) == first.structured_content["result"][0]
            for item in (await session.call_tool("search_topics", {"query": "试点议题"})).structured_content["result"]:
                topic = (await session.call_tool("get_topic", {"topic_id": item["id"]})).structured_content
                assert topic["publication_status"] == item["publication_status"] == item["id"]
                assert topic["finding"] == item["finding"] == ("研究已发布" if item["id"] == "published" else "")
                assert "旧占位内容" not in str(topic)
            assert not (await session.call_tool("search_topics", {"query": "旧占位内容"})).structured_content["result"]
            ids, cursor, pages = [], "", 0
            while True:
                response = await session.call_tool("list_meetings", {"cursor": cursor} if cursor else {"limit": 50})
                assert not response.is_error
                page = response.structured_content
                assert json.loads(response.content[0].text) == page
                assert page["snapshot"] == info and len(page["result"]) == 50
                if not cursor:
                    first_bytes = len(json.dumps(page["result"], ensure_ascii=False, separators=(",", ":")).encode())
                ids.extend(r["id"] for r in page["result"])
                pages += 1
                if not page["has_more"]:
                    assert page["next_cursor"] is None
                    break
                cursor = page["next_cursor"]
                assert cursor and pages < 20
            assert ids == [r["id"] for r in rows] and len(set(ids)) == 1000 and pages == 20
            filtered = await session.call_tool("list_meetings", {"status": "进行中", "limit": 500})
            assert len(filtered.structured_content["result"]) == 200
            assert all(r["status"] == "进行中" for r in filtered.structured_content["result"])
            wrong_filter = await session.call_tool("list_meetings", {"cursor": filtered.structured_content["next_cursor"]})
            assert wrong_filter.is_error
            empty = await session.call_tool("list_meetings", {"status": "缺少的状态", "limit": 50})
            assert empty.structured_content["result"] == [] and empty.structured_content["next_cursor"] is None
            data.pop("generated_at")
            data.pop("scope_id")
            path.write_text(json.dumps(data), encoding="utf-8")
            stale = await session.call_tool("list_meetings", {"cursor": cursor})
            assert stale.is_error and "请从第一页重新读取" in stale.content[0].text
            old = (await session.call_tool("list_meetings", {"limit": 1})).structured_content["snapshot"]
            assert old["scope"] == info["scope"] and old["scope_id"] is None and old["generated_at"] is None
            assert old["snapshot_id"] != info["snapshot_id"]
            # Verify the public example through the same stdio process and compare it to the portal fixtures.
            path.write_bytes(server.with_name("example-studio.json").read_bytes())
            story = json.loads((server.parents[2] / "docs/site/zh-CN.json").read_text(encoding="utf-8"))
            topic = (await session.call_tool("get_topic", {"topic_id": "comet"})).structured_content
            assert topic["title"] == story["topic"] and topic["finding"] == story["fresh"]
            assert [v["finding"] for v in topic["versions"]] == [story["old"], story["fresh"]]
            sources = [("line3", "handoff"), ("line1", "chile")]
            for eid, (field, anchor) in zip(topic["evidence_ids"], sources, strict=True):
                ref = (await session.call_tool("get_evidence", {"evidence_id": eid})).structured_content
                assert ref["body"] == story[field] and ref["link"] == "https://ming-1984.github.io/WaveAcross/zh.html#" + anchor
            print("Comet example matches both reviewed editions and both public source links.")
            print(f"Legacy no-argument read: 1000 rows. {len(ids)} unique meetings in {pages} pages; "
                  f"first explicit page {first_bytes} UTF-8 bytes; publication states, "
                  "scope, old export, status filter and stale cursor passed.")


if __name__ == "__main__":
    asyncio.run(main())
