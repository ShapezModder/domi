import asyncio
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
    def _candidate_models(self) -> list[str]:
        candidates: list[str] = []
        for name in (self.primary_model, self.fallback_model, self.secondary_fallback_model):
            if name and name not in candidates:
                candidates.append(name)
        return candidates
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
                    response = await self._client.chat.completions.create(**kwargs)
                    content = response.choices[0].message.content or ""
                    return extract_json_object(content)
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
