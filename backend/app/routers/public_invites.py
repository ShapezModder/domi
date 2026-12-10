from datetime import datetime, timedelta, timezone
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from app.core.config import Settings, get_settings
from app.core.database import BaseStore, get_store
from app.routers.tts import synthesize_speech_for_owner
from app.schemas.models import (
    ProctorTelemetryRequest,
    PublicInviteStartRequest,
    TurnSubmitRequest,
)
from app.services.groq_service import GroqService, get_groq_service
from app.services.interview_flow import (
    finalize_interview_session,
    process_interview_turn,
    record_proctor_batch,
    start_interview_session,
)
from app.services.interview_service import has_substantial_resume
from app.services.ist_time import format_ist_datetime, parse_ist_datetime
from app.services.openface_service import build_integrity_report_summary, resolve_openface_binary
from app.services.user_groq import resolve_user_groq_key
router = APIRouter(prefix="/api/public/invites", tags=["public-invites"])
class PublicTtsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1200)
def _load_invite_context(store: BaseStore, invite_token: str) -> tuple[dict[str, Any], dict[str, Any]]:
    invite = store.get_enterprise_invite_by_token(invite_token.strip())
    if not invite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview invite link not found or invalid")
    enterprise_user = store.get_user_by_id(invite["enterprise_user_id"])
    if not enterprise_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issuing organization not found")
    return invite, enterprise_user
def _load_invite_attempt(
    store: BaseStore,
    invite: dict[str, Any],
    interview_id: str,
) -> dict[str, Any]:
    interview = store.get_interview(interview_id)
    if not interview or interview.get("invite_id") != invite["id"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview attempt not found for this invite link")
    return interview
@router.get("/{invite_token}")
async def get_public_invite(
    invite_token: str,
    store: BaseStore = Depends(get_store),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    invite, enterprise_user = _load_invite_context(store, invite_token)
    interviews = store.list_interviews_by_invite(invite["id"])
    completed_interviews = [i for i in interviews if i.get("status") == "completed"]
    in_progress = next((i for i in interviews if i.get("status") == "in_progress"), None)
    max_attempts = int(invite.get("max_attempts") or 1)
    attempts_used = len(completed_interviews)
    attempts_remaining = max(0, max_attempts - attempts_used)
    org_has_key = bool(resolve_user_groq_key(enterprise_user, settings))
    in_progress_payload = None
    if in_progress:
        turns = store.list_turns(in_progress["id"])
        current_turn = next((t for t in turns if t.get("answer_transcript") is None), None)
        in_progress_payload = {
            "interview": in_progress,
            "current_turn": current_turn,
            "turns": turns,
        }
    completed_attempts: list[dict[str, Any]] = []
    for idx, iv in enumerate(completed_interviews, start=1):
        turns = store.list_turns(iv["id"])
        answered_turns = [t for t in turns if t.get("evaluation") or t.get("answer_transcript") is not None]
        verified = store.get_verified_report_by_interview(iv["id"])
        report_json = dict(iv.get("final_report") or {}) if iv.get("final_report") else None
        if report_json and not report_json.get("integrity"):
            proctor_summary = iv.get("proctoring_summary") or {}
            proctor_events = store.list_proctoring_events(iv["id"])
            proctor_captures = iv.get("proctoring_captures") or proctor_summary.get("captures") or []
            report_json["integrity"] = build_integrity_report_summary(
                summary_raw=proctor_summary,
                events=proctor_events,
                answered_turns=answered_turns,
                openface_binary_present=bool(resolve_openface_binary(settings)),
                captures_raw=proctor_captures,
            ).model_dump()
        completed_attempts.append(
            {
                "attempt_number": int(iv.get("attempt_number") or idx),
                "interview_id": iv["id"],
                "started_at": iv.get("started_at"),
                "started_at_ist": format_ist_datetime(iv.get("started_at")),
                "completed_at": iv.get("completed_at"),
                "completed_at_ist": format_ist_datetime(iv.get("completed_at")) if iv.get("completed_at") else "",
                "overall_score": float(iv["overall_score"]) if iv.get("overall_score") is not None else None,
                "questions_answered": len(answered_turns),
                "final_report": report_json,
                "verified_report": verified,
                "turns": turns,
            }
        )
    schedule_locked = False
    if invite.get("enforce_schedule") and not in_progress and attempts_remaining > 0:
        try:
            sched_utc = parse_ist_datetime(str(invite["scheduled_at"]))
            if datetime.now(timezone.utc) < sched_utc - timedelta(minutes=5):
                schedule_locked = True
        except Exception:
            pass
    return {
        "company": {
            "company_name": enterprise_user.get("company_name") or "Hiring Team",
            "company_logo_url": enterprise_user.get("company_logo_url") or "",
            "company_industry": enterprise_user.get("company_industry") or "",
            "company_website": enterprise_user.get("company_website") or "",
        },
        "invite": {
            "id": invite["id"],
            "invite_token": invite["invite_token"],
            "candidate_name": invite["candidate_name"],
            "candidate_email": invite.get("candidate_email") or "",
            "role": invite["role"],
            "domain": invite.get("domain") or "",
            "difficulty": invite["difficulty"],
            "interests": invite.get("interests") or [],
            "total_questions": int(invite.get("total_questions") or 6),
            "scheduled_at": invite["scheduled_at"],
            "scheduled_at_ist_label": format_ist_datetime(invite["scheduled_at"]),
            "enforce_schedule": bool(invite.get("enforce_schedule", False)),
            "max_attempts": max_attempts,
            "evaluate_candidate": bool(invite.get("evaluate_candidate", True)),
            "has_custom_context": bool(
                (invite.get("session_prompt") or "").strip()
                or (isinstance(invite.get("context_json"), dict) and any(invite["context_json"].values()))
            ),
            "notes": invite.get("notes") or "",
        },
        "attempts_used": attempts_used,
        "attempts_remaining": attempts_remaining,
        "org_ready": org_has_key,
        "schedule_locked": schedule_locked,
        "can_attempt": org_has_key and not schedule_locked and (attempts_remaining > 0 or in_progress is not None),
        "in_progress_attempt": in_progress_payload,
        "completed_attempts": completed_attempts,
    }
@router.post("/{invite_token}/start", status_code=status.HTTP_201_CREATED)
async def start_public_invite_attempt(
    invite_token: str,
    body: PublicInviteStartRequest,
    store: BaseStore = Depends(get_store),
    groq: GroqService = Depends(get_groq_service),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    invite, enterprise_user = _load_invite_context(store, invite_token)
    if not resolve_user_groq_key(enterprise_user, settings):
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="The inviting organization has not configured its AI key yet.",
        )
    interviews = store.list_interviews_by_invite(invite["id"])
    in_progress = next((i for i in interviews if i.get("status") == "in_progress"), None)
    if in_progress:
        turns = store.list_turns(in_progress["id"])
        current_turn = next((t for t in turns if t.get("answer_transcript") is None), None)
        return {
            "interview": in_progress,
            "current_turn": current_turn,
            "turns": turns,
        }
    completed = [i for i in interviews if i.get("status") == "completed"]
    max_attempts = int(invite.get("max_attempts") or 1)
    if len(completed) >= max_attempts:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="All allowed attempts for this interview link have already been completed.",
        )
    if invite.get("enforce_schedule"):
        sched_utc = parse_ist_datetime(str(invite["scheduled_at"]))
        if datetime.now(timezone.utc) < sched_utc - timedelta(minutes=5):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Interview opens at {format_ist_datetime(sched_utc)}. Please return closer to your scheduled time.",
            )
    has_custom_context = bool(
        (invite.get("session_prompt") or "").strip()
        or (isinstance(invite.get("context_json"), dict) and any(invite["context_json"].values()))
    )
    evaluate_candidate = bool(invite.get("evaluate_candidate", True))
    if not has_custom_context and evaluate_candidate and not has_substantial_resume(body.resume_json):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload your resume before starting the interview.",
        )
    return await start_interview_session(
        store=store,
        groq=groq,
        settings=settings,
        key_owner_user=enterprise_user,
        role=invite["role"],
        difficulty=invite["difficulty"],
        interests=invite.get("interests") or [],
        mode="exam",
        total_questions=int(invite.get("total_questions") or 6),
        resume_json=body.resume_json,
        invite_id=invite["id"],
        attempt_number=len(completed) + 1,
        candidate_name=invite["candidate_name"],
        domain=invite.get("domain") or "",
        session_prompt=invite.get("session_prompt") or "",
        context_json=invite.get("context_json") if isinstance(invite.get("context_json"), dict) else None,
        evaluate_candidate=evaluate_candidate,
    )
@router.post("/{invite_token}/attempts/{interview_id}/turns")
async def submit_public_invite_turn(
    invite_token: str,
    interview_id: str,
    body: TurnSubmitRequest,
    store: BaseStore = Depends(get_store),
    groq: GroqService = Depends(get_groq_service),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    invite, enterprise_user = _load_invite_context(store, invite_token)
    interview = _load_invite_attempt(store, invite, interview_id)
    return await process_interview_turn(
        store=store,
        groq=groq,
        settings=settings,
        key_owner_user=enterprise_user,
        interview=interview,
        body=body,
    )
@router.post("/{invite_token}/attempts/{interview_id}/proctor")
async def record_public_invite_proctor(
    invite_token: str,
    interview_id: str,
    body: ProctorTelemetryRequest,
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    invite, enterprise_user = _load_invite_context(store, invite_token)
    interview = _load_invite_attempt(store, invite, interview_id)
    return record_proctor_batch(
        store=store,
        owner_user_id=enterprise_user["id"],
        interview=interview,
        body=body,
    )
@router.post("/{invite_token}/attempts/{interview_id}/complete")
async def complete_public_invite_attempt(
    invite_token: str,
    interview_id: str,
    store: BaseStore = Depends(get_store),
    groq: GroqService = Depends(get_groq_service),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    invite, enterprise_user = _load_invite_context(store, invite_token)
    interview = _load_invite_attempt(store, invite, interview_id)
    return await finalize_interview_session(
        store=store,
        groq=groq,
        settings=settings,
        key_owner_user=enterprise_user,
        interview=interview,
        candidate_name_override=invite["candidate_name"],
    )
@router.post("/{invite_token}/tts")
async def public_invite_tts(
    invite_token: str,
    body: PublicTtsRequest,
    store: BaseStore = Depends(get_store),
    settings: Settings = Depends(get_settings),
) -> Response:
    invite, enterprise_user = _load_invite_context(store, invite_token)
    interviews = store.list_interviews_by_invite(invite["id"])
    if not any(i.get("status") == "in_progress" for i in interviews):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Active interview attempt required for speech synthesis.",
        )
    return await synthesize_speech_for_owner(
        text=body.text,
        owner_user=enterprise_user,
        store=store,
        settings=settings,
    )
