"""Read model identifiers with a request-scoped personal key."""
import http.client
import json
import re

from model_connection import PersonalConnection


def available_models(data):
    if not isinstance(data, dict) or set(data) != {"provider", "key"}:
        raise ValueError("请先选择服务商并提供密钥。")
    provider = data["provider"]
    if provider not in ("openai", "anthropic"):
        raise ValueError("此服务商不支持模型目录。")
    connection = PersonalConnection.from_request({**data, "model": "catalog", "allow_evidence": False}, None, probe=True)
    anthropic = provider == "anthropic"
    host = "api.anthropic.com" if anthropic else "api.openai.com"
    headers = {"accept": "application/json"}
    if anthropic:
        headers.update({"x-api-key": connection.key, "anthropic-version": "2023-06-01"})
    else:
        headers["Authorization"] = "Bearer " + connection.key
    client = http.client.HTTPSConnection(host, timeout=12)
    try:
        client.request("GET", "/v1/models?limit=100" if anthropic else "/v1/models", headers=headers)
        response = client.getresponse()
        if response.status != 200:
            return {"error": {401: "auth", 403: "forbidden", 429: "rate_limit"}.get(response.status, "unavailable")}
        raw = response.read(1024 * 1024 + 1)
        if len(raw) > 1024 * 1024:
            return {"error": "unavailable"}
        page = json.loads(raw)
        rows = page["data"]
        if not isinstance(rows, list):
            return {"error": "unavailable"}
        models = {r["id"] for r in rows if isinstance(r, dict) and isinstance(r.get("id"), str)
                  and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:@/-]{0,159}", r["id"])}
        return {"models": sorted(models), "more": bool(page.get("has_more"))}
    except (KeyError, TypeError, ValueError, OSError, http.client.HTTPException, RecursionError):
        return {"error": "unavailable"}
    finally:
        client.close()
