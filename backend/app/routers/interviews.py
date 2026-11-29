from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from app.core.config import Settings, get_settings
from app.core.database import BaseStore, get_store
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.models import (
    InterviewCreateRequest,
    ProctorTelemetryRequest,
    TurnSubmitRequest,
)
from app.services.groq_service import GroqService, get_groq_service
from app.services.interview_flow import (
    finalize_interview_session,
    process_interview_turn,
    record_proctor_batch,
    start_interview_session,
)
from app.services.openface_service import merge_proctoring_summary, parse_openface_csv
from app.services.user_groq import get_user_interview_counts, resolve_user_groq_key
router = APIRouter(prefix="/api/interviews", tags=["interviews"])
class OpenFaceCsvRequest(BaseModel):
    csv_text: str = Field(min_length=10, max_length=200000)
    turn_index: int = Field(default=0, ge=0, le=20)
def _authorize_interview(store: BaseStore, interview_id: str, user_id: str) -> dict[str, Any]:
    interview = store.get_interview(interview_id)
    if not interview:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview session not found")
    if interview["user_id"] != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to this interview session")
    return interview
@router.get("")
async def list_interviews(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    items = store.list_interviews(user["id"])
    return {"interviews": items}
@router.post("", status_code=status.HTTP_201_CREATED)
async def create_interview(
    body: InterviewCreateRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    groq: GroqService = Depends(get_groq_service),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    user_key = resolve_user_groq_key(user, settings)
    if not user_key:
        completed_count, in_progress_count = get_user_interview_counts(store, user["id"])
        if completed_count >= 1:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail="Your 1 free interview is finalized. Add your free Groq API key to unlock unlimited interviews.",
            )
        if in_progress_count >= 1:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail="You already have 1 free interview in progress. Complete it or add your free Groq API key to start another.",
            )
    return await start_interview_session(
        store=store,
        groq=groq,
        settings=settings,
        key_owner_user=user,
        role=body.role,
        difficulty=body.difficulty,
        interests=body.interests,
        mode=body.mode,
        total_questions=body.total_questions,
        resume_json=body.resume_json,
    )
@router.get("/{interview_id}")
async def get_interview(
    interview_id: str,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    interview = _authorize_interview(store, interview_id, user["id"])
    turns = store.list_turns(interview_id)
    current_turn = next((t for t in turns if t.get("answer_transcript") is None), None)
    verified_report = store.get_verified_report_by_interview(interview_id)
    return {
        "interview": interview,
        "current_turn": current_turn,
        "turns": turns,
        "verified_report": verified_report,
    }
@router.post("/{interview_id}/turns")
async def submit_turn(
    interview_id: str,
    body: TurnSubmitRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    groq: GroqService = Depends(get_groq_service),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    interview = _authorize_interview(store, interview_id, user["id"])
    return await process_interview_turn(
        store=store,
        groq=groq,
        settings=settings,
        key_owner_user=user,
        interview=interview,
        body=body,
    )
@router.post("/{interview_id}/proctor")
async def record_proctor_telemetry(
    interview_id: str,
    body: ProctorTelemetryRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    interview = _authorize_interview(store, interview_id, user["id"])
    return record_proctor_batch(
        store=store,
        owner_user_id=user["id"],
        interview=interview,
        body=body,
    )
@router.post("/{interview_id}/openface-csv")
async def ingest_openface_csv(
    interview_id: str,
    body: OpenFaceCsvRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    interview = _authorize_interview(store, interview_id, user["id"])
    snapshot, events = parse_openface_csv(body.csv_text, turn_index=body.turn_index)
    saved_events = store.add_proctoring_events(
        interview_id=interview_id,
        user_id=user["id"],
        events=[ev.model_dump() for ev in events],
    )
    merged_summary = merge_proctoring_summary(interview.get("proctoring_summary"), snapshot)
    store.update_interview(interview_id, {"proctoring_summary": merged_summary})
    return {
        "frames_parsed": snapshot.frames_analyzed,
        "saved_events": len(saved_events) or len(events),
        "proctoring_summary": merged_summary,
    }
@router.post("/{interview_id}/complete")
async def complete_interview(
    interview_id: str,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    groq: GroqService = Depends(get_groq_service),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    interview = _authorize_interview(store, interview_id, user["id"])
    return await finalize_interview_session(
        store=store,
        groq=groq,
        settings=settings,
        key_owner_user=user,
        interview=interview,
    )
