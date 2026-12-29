"""Optional independent MCP server for a user-authorized local organization room."""
import http.client
import json
import os
import re
from urllib.parse import urlencode
from mcp.server.mcpserver import MCPServer
from mcp.types import ToolAnnotations

server = MCPServer("WaveAcross Room")


class RoomRequestError(ValueError):
    def __init__(self, status):
        self.status=status
        super().__init__(f"组织请求失败（HTTP {status}）")


def call(method, path, data=None):
    token = os.environ.get("OM_ROOM_TOKEN", "")
    if not token:
        raise ValueError("需要管理员签发讨论室授权")
    client = http.client.HTTPConnection("127.0.0.1", int(os.environ.get("OM_ROOM_PORT","8842")),timeout=8)
    try:
        client.request(method, path, json.dumps(data).encode() if data is not None else None,
                       {"Authorization":"Bearer "+token,"Content-Type":"application/json"})
        response = client.getresponse()
        if response.status != 200:
            raise RoomRequestError(response.status)
        return json.loads(response.read())
    finally:
        client.close()


@server.tool(annotations=ToolAnnotations(read_only_hint=True))
def read_room(after: int | None = None) -> dict[str, object]:
    """Read shared messages. context_version is the edition cited when posting, context_current_version
    is today's edition. A null version on a linked legacy message means its edition was not recorded."""
    if after is not None and not 0 <= after < 2**63:
        raise ValueError("无效游标")
    return call("GET","/api/room"+(f"?after={after}" if after is not None else ""))


@server.tool(annotations=ToolAnnotations(read_only_hint=True))
def list_shared_findings() -> dict[str, object]:
    """Read current explicitly shared topic summaries, conditions, versions and next steps in the authorized room."""
    return call("GET","/api/findings")


@server.tool(annotations=ToolAnnotations(read_only_hint=True))
def list_shared_meetings(after: int = 0) -> dict[str, object]:
    """Read one page of this organization's shared meeting cards. Start at 0. When more is true,
    continue with the response's after cursor. A null card withdraws the previously shared item."""
    if not 0 <= after < 2**63:
        raise ValueError("无效会议游标")
    return call("GET","/api/meetings?"+urlencode({"after":after}))


@server.tool(annotations=ToolAnnotations(read_only_hint=True))
def get_shared_finding(topic: str) -> dict[str, object]:
    """Read authorized editions with excerpts and verification history in chronological order.
    Use a message's context_version to locate the edition it cited. A legacy entry is a snapshot only."""
    return call("GET","/api/finding?"+urlencode({"topic":topic}))


def write_followup(topic, version, action, expected_at, **fields):
    if not 0<version<2**31:
        raise ValueError("无效验证版本")
    data={"topic":topic,"version":version,"action":action,"expected_at":expected_at,**fields}
    return call("POST","/api/followup",data)


@server.tool(annotations=ToolAnnotations(read_only_hint=False,destructive_hint=False,idempotent_hint=True))
def claim_followup(topic: str, version: int, expected_at: str = "") -> dict[str, object]:
    """With the user's confirmation, claim the specified current shared verification as this Agent.
    Pass the task.at from get_shared_finding, or an empty string when the task has no timestamp."""
    return write_followup(topic,version,"claim",expected_at)


@server.tool(annotations=ToolAnnotations(read_only_hint=False,destructive_hint=False,idempotent_hint=True))
def submit_followup(topic: str, version: int, expected_at: str, report: str, locator: str) -> dict[str, object]:
    """Submit this grant's verification report and source locator to a human reviewer.
    Confirm the shared text with the user. Read task.at after claiming. Retry with the same arguments."""
    if not 0<len(report.strip())<=1500 or not 0<len(locator.strip())<=260:
        raise ValueError("验证报告需为 1–1500 字，出处需为 1–260 字")
    return write_followup(topic,version,"submit",expected_at,report=report.strip(),locator=locator.strip())


@server.tool(annotations=ToolAnnotations(read_only_hint=False,destructive_hint=False,idempotent_hint=True))
def post_room_message(body: str, request_id: str, reply_to: int | None = None, context_topic: str | None = None,
                      context_version: int | None = None) -> dict[str, object]:
    """Post to this organization's room. Confirm the recipient and text before sending. Reuse request_id for a retry.
    Specify context_topic and the shared context_version being discussed, or omit the version to cite the current edition.
    A reply inherits the original message's citation."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{8,100}",request_id):
        raise ValueError("请提供稳定的请求标识")
    return call("POST","/api/room",{"body":body,"nonce":request_id,"reply_to":reply_to,"context_topic":context_topic,
                                   "context_version":context_version})


if __name__ == "__main__":
    server.run(transport="stdio")

