import asyncio
from datetime import datetime, timezone
import inspect
import json
import re
from typing import Any, Optional
from fastapi import Depends, HTTPException, status
import httpx
from groq import APIStatusError, AsyncGroq, RateLimitError
from app.core.config import Settings, get_settings
def extract_json_object(raw_content: str) -> dict[str, Any]:
    cleaned = re.sub(r"<think>.*?</think>", "", raw_content, flags=re.DOTALL).strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end != -1 and end > start:
            cleaned = cleaned[start : end + 1]
    parsed = json.loads(cleaned)
    if not isinstance(parsed, dict):
        raise ValueError("Model output is not a JSON object")
    return parsed
def _to_int(val: Any) -> Optional[int]:
    if val is None or val == "":
        return None
    try:
        return int(float(val))
    except (TypeError, ValueError):
        return None
def extract_rate_limit_headers(headers: Any) -> dict[str, Any]:
    if not headers:
        return {}
    getter = headers.get if hasattr(headers, "get") else lambda _k, _d=None: None
    req_limit = _to_int(getter("x-ratelimit-limit-requests"))
    req_rem = _to_int(getter("x-ratelimit-remaining-requests"))
    tok_limit = _to_int(getter("x-ratelimit-limit-tokens"))
    tok_rem = _to_int(getter("x-ratelimit-remaining-tokens"))
    req_reset = str(getter("x-ratelimit-reset-requests") or "")
    tok_reset = str(getter("x-ratelimit-reset-tokens") or "")
    out: dict[str, Any] = {}
    if req_limit is not None:
        out["requests_limit"] = req_limit
    if req_rem is not None:
        out["requests_remaining"] = req_rem
    if tok_limit is not None:
        out["tokens_limit"] = tok_limit
    if tok_rem is not None:
        out["tokens_remaining"] = tok_rem
    if req_reset:
        out["requests_reset"] = req_reset
    if tok_reset:
        out["tokens_reset"] = tok_reset
    return out
def merge_groq_quota(
    existing: Optional[dict[str, Any]],
    meta: Optional[dict[str, Any]],
    reset_counters: bool = False,
) -> dict[str, Any]:
    prev = {} if reset_counters or not isinstance(existing, dict) else dict(existing)
    incoming = meta if isinstance(meta, dict) else {}
    total_requests = int(prev.get("total_requests") or 0) + (1 if incoming.get("count_request") else 0)
    prompt_tokens = int(prev.get("total_prompt_tokens") or 0) + int(incoming.get("prompt_tokens") or 0)
    completion_tokens = int(prev.get("total_completion_tokens") or 0) + int(incoming.get("completion_tokens") or 0)
    total_tokens = int(prev.get("total_tokens") or 0) + int(incoming.get("total_tokens") or 0)
    req_limit = incoming.get("requests_limit", prev.get("requests_limit"))
    req_rem = incoming.get("requests_remaining", prev.get("requests_remaining"))
    tok_limit = incoming.get("tokens_limit", prev.get("tokens_limit"))
    tok_rem = incoming.get("tokens_remaining", prev.get("tokens_remaining"))
    req_used: Optional[int] = None
    req_used_pct: Optional[float] = None
    if isinstance(req_limit, int) and req_limit > 0 and isinstance(req_rem, int):
        req_used = max(0, req_limit - req_rem)
        req_used_pct = round(min(100.0, max(0.0, (req_used / req_limit) * 100.0)), 1)
    tok_used: Optional[int] = None
    tok_used_pct: Optional[float] = None
    if isinstance(tok_limit, int) and tok_limit > 0 and isinstance(tok_rem, int):
        tok_used = max(0, tok_limit - tok_rem)
        tok_used_pct = round(min(100.0, max(0.0, (tok_used / tok_limit) * 100.0)), 1)
    return {
        "total_requests": total_requests,
        "total_prompt_tokens": prompt_tokens,
        "total_completion_tokens": completion_tokens,
        "total_tokens": total_tokens,
        "requests_limit": req_limit,
        "requests_remaining": req_rem,
        "requests_used": req_used,
        "requests_used_pct": req_used_pct,
        "requests_reset": incoming.get("requests_reset") or prev.get("requests_reset") or "",
        "tokens_limit": tok_limit,
        "tokens_remaining": tok_rem,
        "tokens_used": tok_used,
        "tokens_used_pct": tok_used_pct,
        "tokens_reset": incoming.get("tokens_reset") or prev.get("tokens_reset") or "",
        "last_model": incoming.get("model") or prev.get("last_model") or "",
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
class GroqService:
    def __init__(
        self,
        api_key: str,
        primary_model: str = "openai/gpt-oss-120b",
        fallback_model: str = "openai/gpt-oss-20b",
        secondary_fallback_model: str = "qwen/qwen3.8-27b",
        client: Optional[AsyncGroq] = None,
    ) -> None:
        self.api_key = api_key
        self.primary_model = primary_model
        self.fallback_model = fallback_model
        self.secondary_fallback_model = secondary_fallback_model
        self._client = client or (AsyncGroq(api_key=api_key, http_client=httpx.AsyncClient()) if api_key else None)
        self.last_usage_meta: Optional[dict[str, Any]] = None
    def for_api_key(self, api_key: str) -> "GroqService":
        return GroqService(
            api_key=api_key,
            primary_model=self.primary_model,
            fallback_model=self.fallback_model,
            secondary_fallback_model=self.secondary_fallback_model,
        )
    def _candidate_models(self) -> list[str]:
        candidates: list[str] = []
        for name in (self.primary_model, self.fallback_model, self.secondary_fallback_model):
            if name and name not in candidates:
                candidates.append(name)
        return candidates
    async def validate_user_key(self, api_key: str) -> dict[str, Any]:
        cleaned = api_key.strip()
        if not cleaned.startswith("gsk_") or len(cleaned) < 20:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Groq API key must start with gsk_ and be valid.",
            )
        headers = {"Authorization": f"Bearer {cleaned}"}
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                models_res = await client.get("https://api.groq.com/openai/v1/models", headers=headers)
                if models_res.status_code in (401, 403):
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Groq rejected this API key. Double-check the copied key and try again.",
                    )
                if models_res.status_code >= 400:
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail=f"Groq verification returned status {models_res.status_code}.",
                    )
                meta = extract_rate_limit_headers(models_res.headers)
                if "requests_limit" not in meta:
                    probe_meta = await self._probe_with_client(client, cleaned)
                    meta.update(probe_meta)
                return meta
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Could not reach Groq to verify this key. Check your network and try again.",
            )
    async def probe_user_quota(self, api_key: str) -> dict[str, Any]:
        cleaned = api_key.strip()
        if not cleaned:
            return {}
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                return await self._probe_with_client(client, cleaned)
        except Exception:
            return {}
    async def _probe_with_client(self, client: httpx.AsyncClient, api_key: str) -> dict[str, Any]:
        try:
            res = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": "llama-3.1-8b-instant",
                    "messages": [{"role": "user", "content": "hi"}],
                    "max_tokens": 1,
                    "temperature": 0,
                },
            )
            if res.status_code >= 400:
                return extract_rate_limit_headers(res.headers)
            data = res.json()
            usage = data.get("usage") or {}
            meta = extract_rate_limit_headers(res.headers)
            meta["prompt_tokens"] = int(usage.get("prompt_tokens") or 0)
            meta["completion_tokens"] = int(usage.get("completion_tokens") or 0)
            meta["total_tokens"] = int(usage.get("total_tokens") or 0)
            meta["model"] = str(data.get("model") or "llama-3.1-8b-instant")
            meta["count_request"] = True
            return meta
        except Exception:
            return {}
    async def complete_json(
        self,
        messages: list[dict[str, str]],
        temperature: float = 0.35,
        max_tokens: int = 1200,
    ) -> dict[str, Any]:
        if self._client is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI inference service is not configured",
            )
        self.last_usage_meta = None
        completion_budget = max(max_tokens, 1800)
        last_error: Optional[Exception] = None
        for model_name in self._candidate_models():
            use_reasoning_params = True
            for attempt in range(3):
                try:
                    kwargs: dict[str, Any] = {
                        "model": model_name,
                        "messages": messages,
                        "temperature": temperature,
                        "max_tokens": completion_budget,
                        "response_format": {"type": "json_object"},
                    }
                    if use_reasoning_params:
                        kwargs["extra_body"] = {
                            "reasoning_effort": "low",
                            "reasoning_format": "parsed",
                        }
                    raw_headers: Any = None
                    if hasattr(self._client.chat.completions, "with_raw_response"):
                        raw_resp = await self._client.chat.completions.with_raw_response.create(**kwargs)
                        raw_headers = raw_resp.headers
                        parsed_obj = raw_resp.parse()
                        response = await parsed_obj if inspect.isawaitable(parsed_obj) else parsed_obj
                    else:
                        response = await self._client.chat.completions.create(**kwargs)
                    content = response.choices[0].message.content or ""
                    parsed = extract_json_object(content)
                    usage = getattr(response, "usage", None)
                    meta = extract_rate_limit_headers(raw_headers)
                    meta["prompt_tokens"] = int(getattr(usage, "prompt_tokens", 0) or 0)
                    meta["completion_tokens"] = int(getattr(usage, "completion_tokens", 0) or 0)
                    meta["total_tokens"] = int(getattr(usage, "total_tokens", 0) or 0)
                    meta["model"] = model_name
                    meta["count_request"] = True
                    self.last_usage_meta = meta
                    return parsed
                except RateLimitError as exc:
                    last_error = exc
                    if attempt < 2:
                        await asyncio.sleep(0.5 * (2**attempt))
                        continue
                    break
                except APIStatusError as exc:
                    last_error = exc
                    if exc.status_code == 400 and use_reasoning_params:
                        use_reasoning_params = False
                        continue
                    if exc.status_code in (429, 500, 502, 503) and attempt < 2:
                        await asyncio.sleep(0.5 * (2**attempt))
                        continue
                    break
                except (json.JSONDecodeError, ValueError) as exc:
                    last_error = exc
                    if attempt < 1:
                        continue
                    break
                except Exception as exc:
                    last_error = exc
                    break
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI evaluation temporarily unavailable: {type(last_error).__name__ if last_error else 'UnknownError'}",
        )
def get_groq_service(settings: Settings = Depends(get_settings)) -> GroqService:
    return GroqService(
        api_key=settings.groq_api_key,
        primary_model=settings.groq_primary_model,
        fallback_model=settings.groq_fallback_model,
        secondary_fallback_model=settings.groq_secondary_fallback_model,
    )