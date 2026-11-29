from typing import Any
import httpx
from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from app.core.config import Settings, get_settings
from app.core.database import BaseStore, get_store
from app.core.security import AuthenticatedUser, get_current_user
from app.services.groq_service import extract_rate_limit_headers
from app.services.user_groq import record_user_groq_usage, resolve_user_groq_key
router = APIRouter(prefix="/api/tts", tags=["tts"])
class TtsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1200)
async def synthesize_speech_for_owner(
    *,
    text: str,
    owner_user: dict[str, Any],
    store: BaseStore,
    settings: Settings,
) -> Response:
    user_key = resolve_user_groq_key(owner_user, settings)
    api_key = user_key or settings.groq_tts_api_key or settings.groq_api_key
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="TTS service is not configured",
        )
    payload = {
        "model": settings.groq_tts_model,
        "voice": settings.groq_tts_voice,
        "input": text.strip(),
        "response_format": "wav",
    }
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            upstream = await client.post(
                "https://api.groq.com/openai/v1/audio/speech",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
        if upstream.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Upstream TTS error ({upstream.status_code})",
            )
        if user_key:
            meta = extract_rate_limit_headers(upstream.headers)
            meta["model"] = settings.groq_tts_model
            meta["count_request"] = True
            record_user_groq_usage(store, owner_user, meta)
        return Response(content=upstream.content, media_type="audio/wav")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="TTS generation failed",
        )
@router.post("")
async def synthesize_speech(
    body: TtsRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    settings: Settings = Depends(get_settings),
) -> Response:
    user = store.get_or_create_user(
        firebase_uid=auth_user.firebase_uid,
        email=auth_user.email,
        full_name=auth_user.name,
    )
    return await synthesize_speech_for_owner(
        text=body.text,
        owner_user=user,
        store=store,
        settings=settings,
    )
