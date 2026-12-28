"""Read currently authorized Odoo portal publications on behalf of one membership."""
from http.client import HTTPConnection
import json
import os
import re
from urllib.parse import urlencode

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

server = FastMCP("WaveAcross Governed Research")


def fetch(suffix="", query=None):
    membership = os.environ.get("OM_ODOO_MEMBERSHIP", "")
    token = os.environ.get("OM_ODOO_AGENT_TOKEN", "")
    if not re.fullmatch(r"[1-9][0-9]{0,9}", membership) or not re.fullmatch(r"(?:ro_)?[a-f0-9]{40}(?:_oak)?", token):
        raise ValueError("请配置组织门户为该成员关系签发的个人 Agent 授权")
    path = f"/waveacross/api/agent/{membership}/findings" + suffix
    if query:
        path += "?" + urlencode(query)
    client = HTTPConnection("127.0.0.1", int(os.environ.get("OM_ODOO_PORT", "18875")), timeout=10)
    try:
        client.request("GET", path, headers={"Authorization": "Bearer " + token})
        response = client.getresponse()
        if response.status != 200:
            raise ValueError(f"组织研究暂不可读（HTTP {response.status}）")
        data = response.read(1_000_001)
        if len(data) > 1_000_000:
            raise ValueError("单页结果过大")
        return json.loads(data)
    finally:
        client.close()


@server.tool(annotations=ToolAnnotations(readOnlyHint=True))
def list_published_research(after: str = "") -> dict[str, object]:
    """List the authorized organization's current published judgments. Continue with next as after."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{0,100}", after):
        raise ValueError("分页游标无效")
    return fetch(query={"after": after} if after else None)


@server.tool(annotations=ToolAnnotations(readOnlyHint=True))
def get_topic(topic: str, version: int = 0, before: int = 0) -> dict[str, object]:
    """Read a published version, change notes, shared evidence and version index. Zero selects the latest."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", topic) or not (0 <= version < 2**31 and 0 <= before < 2**31):
        raise ValueError("议题或版本无效")
    return fetch("/" + topic, {"version": version, "before": before})


@server.tool(annotations=ToolAnnotations(readOnlyHint=True))
def get_evidence(topic: str, version: int = 0) -> dict[str, object]:
    """Read only approved source excerpts and their locators for this published version."""
    result = get_topic(topic, version)
    return {k: result[k] for k in ("topic", "version", "href", "evidence")}


if __name__ == "__main__":
    server.run(transport="stdio")
