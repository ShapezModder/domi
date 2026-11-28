from typing import Any
from fastapi import APIRouter, Depends
from app.core.database import BaseStore, get_store
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.models import ResumeJSON, ResumeNormalizeRequest
from app.services.groq_service import GroqService, get_groq_service
from app.services.prompts import build_resume_normalize_messages
router = APIRouter(prefix="/api/resume", tags=["resume"])
@router.post("/normalize")
async def normalize_resume(
    body: ResumeNormalizeRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    groq: GroqService = Depends(get_groq_service),
) -> dict[str, Any]:
    user = store.get_or_create_user(
        firebase_uid=auth_user.firebase_uid,
        email=auth_user.email,
        full_name=auth_user.name,
    )
    messages = build_resume_normalize_messages(body.raw_text)
    raw_json = await groq.complete_json(messages=messages, temperature=0.1, max_tokens=900)
    resume = ResumeJSON.model_validate(raw_json)
    saved = store.save_resume_profile(
        user_id=user["id"],
        parsed_json=resume.model_dump(),
        ocr_engine=body.ocr_engine,
    )
    return {
        "resume_profile_id": saved["id"],
        "parsed_json": resume.model_dump(),
    }
