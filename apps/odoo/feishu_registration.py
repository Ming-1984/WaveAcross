"""One-shot deployment helper. stdout is a private pipe to the launcher."""
import json
import logging
import sys
from urllib.parse import urlsplit


def show_confirmation(info):
    url = info["url"]
    link = urlsplit(url)
    host = link.hostname or ""
    if (link.scheme != "https" or not (host == "feishu.cn" or host.endswith(".feishu.cn"))
            or link.username is not None or link.password is not None or link.port not in (None, 443)
            or not url.isascii() or not url.isprintable()):
        raise ValueError("Unexpected confirmation URL")
    print("Open in Feishu to create the research group connector:\n" + url, file=sys.stderr, flush=True)


def register():
    import lark_oapi as lark

    result = lark.register_app(
        on_qr_code=show_confirmation, source="waveacross", create_only=True,
        app_preset={"name": "WaveAcross", "desc": "同步组织负责人选定的研究群消息"},
        addons={"preset": False,
                "scopes": {"tenant": ["im:chat:read", "im:message:readonly", "im:message.group_msg"]},
                "events": {"items": {"tenant": ["im.message.receive_v1", "im.message.recalled_v1"]}}},
    )
    if (result.get("user_info") or {}).get("tenant_brand") == "lark":
        raise ValueError("This connector requires Feishu")
    return {"id": result["client_id"], "secret": result["client_secret"]}


if __name__ == "__main__":
    logging.disable(logging.CRITICAL)
    try:
        print(json.dumps(register()))
    except Exception:
        sys.exit("Feishu registration did not complete. Check tenant approval or retry registration.")
