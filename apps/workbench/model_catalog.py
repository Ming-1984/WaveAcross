"""Read model identifiers with a request-scoped personal key."""
from model_connection import MODEL_ID, PersonalConnection, ProviderError


def available_models(data):
    if not isinstance(data, dict) or set(data) != {"provider", "key"}:
        raise ValueError("请先选择服务商并提供密钥。")
    provider = data["provider"]
    if provider not in ("openai", "anthropic"):
        raise ValueError("此服务商不支持模型目录。")
    connection = PersonalConnection.from_request({**data, "model": "catalog", "allow_evidence": False}, None, probe=True)
    try:
        page = connection.models()
        rows = page["data"]
        if not isinstance(rows, list):
            return {"error": "unavailable"}
        models = {r["id"] for r in rows if isinstance(r, dict) and isinstance(r.get("id"), str)
                  and MODEL_ID.fullmatch(r["id"])}
        return {"models": sorted(models), "more": bool(page.get("has_more"))}
    except ProviderError as exc:
        return {"error": exc.code}
    except (KeyError, TypeError, ValueError, RecursionError):
        return {"error": "unavailable"}
