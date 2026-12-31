"""Read currently authorized Odoo portal publications on behalf of one membership."""
from http.client import HTTPConnection
import json
import os
import re
from urllib.parse import urlencode

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations

from topic_text import matches, terms

server = MCPServer("WaveAcross Governed Research")


def fetch(suffix="", query=None):
    membership = os.environ.get("OM_ODOO_MEMBERSHIP", "")
    token = os.environ.get("OM_ODOO_AGENT_TOKEN", "")
    if not re.fullmatch(r"[1-9][0-9]{0,9}", membership) or not re.fullmatch(r"(?:ro_)?[a-f0-9]{40}(?:_oak)?", token):
        raise ToolError("请配置组织门户为该成员关系签发的个人 Agent 授权")
    path = f"/waveacross/api/agent/{membership}/findings" + suffix
    if query:
        path += "?" + urlencode(query)
    client = HTTPConnection("127.0.0.1", int(os.environ.get("OM_ODOO_PORT", "18875")), timeout=10)
    try:
        client.request("GET", path, headers={"Authorization": "Bearer " + token})
        response = client.getresponse()
        if response.status == 403 and query and query.get("updates") == "1":
            raise ToolError("个人动态未获授权或成员关系已失效（HTTP 403）")
        if response.status != 200:
            raise ToolError(f"组织研究暂不可读（HTTP {response.status}）")
        data = response.read(1_000_001)
        if len(data) > 1_000_000:
            raise ToolError("单页结果过大")
        return json.loads(data)
    finally:
        client.close()


@server.tool(annotations=ToolAnnotations(read_only_hint=True))
def list_published_research(after: str = "") -> dict[str, object]:
    """List the authorized organization's current published judgments. Continue with next as after."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{0,100}", after):
        raise ToolError("分页游标无效")
    return fetch(query={"after": after} if after else None)


@server.tool(annotations=ToolAnnotations(read_only_hint=True))
def list_my_updates(after: str = "") -> dict[str, object]:
    """Read my pending invitations, research changes and private inbox counts in this organization.
    With a contextual grant, review_candidates explains why each shared source is relevant to me.
    These are suggestions to check, not published conclusions. Open href in the member portal.
    Invitation counts reflect outstanding requests at read time. Open the link to see who
    invited you and respond in the portal. Requires personal-updates access.
    Follow next even on empty pages. This read takes no action."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{0,100}", after):
        raise ToolError("分页游标无效")
    data = fetch(query={"updates": "1", "after": after})
    if "inbox" not in data:
        raise ToolError("当前门户尚未支持个人动态，请升级工作区")
    origin = "http://127.0.0.1:" + str(int(os.environ.get("OM_ODOO_PORT", "18875")))
    for actions in [data["inbox"], data.get("review_candidates", []), *(row["actions"] for row in data["items"])]:
        for action in actions:
            action["href"] = origin + action["href"]
    return data


@server.tool(annotations=ToolAnnotations(read_only_hint=True))
def search_topics(query: str, after: str = "") -> dict[str, object]:
    """Find published titles by words in the title, finding or conditions. Repeat the same query
    with next as after, even on empty pages. Call get_topic for the current source and changes."""
    if len(query) > 360 or not (words := terms(query)):
        raise ToolError("请输入 1 到 360 个字符的关键词")
    # Keep search terms out of HTTP access logs and unrelated records out of the model.
    for _ in range(3):
        page = list_published_research(after)
        hits = [{key: row[key] for key in ("topic", "version", "title", "href")}
                for row in page["items"] if matches(words, row)]
        cursor = page["next"]
        if cursor and cursor <= after:
            raise ToolError("目录游标已失效，请从第一页重新查找")
        if hits or not cursor:
            break
        after = cursor
    return {"bound": page["bound"], "items": hits, "next": cursor}


@server.tool(annotations=ToolAnnotations(read_only_hint=True))
def get_topic(topic: str, version: int = 0, before: int = 0, compare: bool = False,
              compare_from: int = 0) -> dict[str, object]:
    """Read a published edition, citations and history. Zero selects the latest. Set compare to
    compare with the preceding edition, or pass compare_from as the last edition you read.
    A null comparison means the versions are equal or the baseline is unavailable.
    Check needs_review on both editions before relying on a change."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", topic) or not (0 <= version < 2**31 and 0 <= before < 2**31):
        raise ToolError("议题或版本无效")
    params = {"version": version, "before": before}
    if not 0 <= compare_from < 2**31:
        raise ToolError("比较起始版本无效")
    if compare_from:
        params["compare_from"] = compare_from
    elif compare:
        params["compare"] = 1
    result = fetch("/" + topic, params)
    if (compare or compare_from) and "comparison" not in result:
        raise ToolError("当前门户尚未支持版本对比，请升级工作区")
    return result


@server.tool(annotations=ToolAnnotations(read_only_hint=True))
def get_evidence(topic: str, version: int = 0) -> dict[str, object]:
    """Read approved sources. Entries with from_version are historical. If needs_review is true, check the original judgment before relying on it."""
    result = get_topic(topic, version)
    fields = ("topic", "version", "href", "evidence", "needs_review")
    return {k: result[k] for k in fields if k in result}


if __name__ == "__main__":
    server.run(transport="stdio")
