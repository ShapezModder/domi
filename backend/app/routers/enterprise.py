import secrets
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from app.core.config import Settings, get_settings
from app.core.database import BaseStore, get_store
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.models import (
    EnterpriseBatchInviteCreateRequest,
    EnterpriseInviteCreateRequest,
    EnterpriseProfileUpdateRequest,
    EnterpriseTemplateCreateRequest,
    EnterpriseTemplateUpdateRequest,
)
from app.services.ist_time import format_ist_datetime, parse_ist_datetime
from app.services.openface_service import build_integrity_report_summary, resolve_openface_binary
from app.services.user_groq import (
    get_user_interview_counts,
    resolve_user_groq_key,
    sanitize_user_for_response,
)
router = APIRouter(prefix="/api/enterprise", tags=["enterprise"])
def _require_enterprise_user(store: BaseStore, auth_user: AuthenticatedUser) -> dict[str, Any]:
    user = store.get_or_create_user(
        firebase_uid=auth_user.firebase_uid,
        email=auth_user.email,
        full_name=auth_user.name,
    )
    if user.get("account_type") != "enterprise":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Enterprise account required to access recruiter features.",
        )
    return user
def _serialize_invite_summary(
    store: BaseStore,
    invite: dict[str, Any],
    include_full_attempts: bool = False,
    settings: Settings | None = None,
) -> dict[str, Any]:
    interviews = store.list_interviews_by_invite(invite["id"])
    completed = [i for i in interviews if i.get("status") == "completed"]
    in_progress = next((i for i in interviews if i.get("status") == "in_progress"), None)
    max_attempts = int(invite.get("max_attempts") or 1)
    attempts_used = len(completed)
    latest_completed = completed[-1] if completed else None
    latest_score = float(latest_completed["overall_score"]) if latest_completed and latest_completed.get("overall_score") is not None else None
    all_captures_count = 0
    for iv in interviews:
        summary = iv.get("proctoring_summary") or {}
        caps = iv.get("proctoring_captures") or summary.get("captures") or []
        all_captures_count += len(caps)
    base: dict[str, Any] = {
        "id": invite["id"],
        "invite_token": invite["invite_token"],
        "template_id": invite.get("template_id"),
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
        "attempts_used": attempts_used,
        "attempts_remaining": max(0, max_attempts - attempts_used),
        "has_in_progress": in_progress is not None,
        "latest_score": latest_score,
        "latest_started_at": interviews[-1]["started_at"] if interviews else None,
        "latest_completed_at": latest_completed.get("completed_at") if latest_completed else None,
        "latest_started_at_ist": format_ist_datetime(interviews[-1]["started_at"]) if interviews else "",
        "latest_completed_at_ist": format_ist_datetime(latest_completed.get("completed_at")) if latest_completed and latest_completed.get("completed_at") else "",
        "captures_count": all_captures_count,
        "session_prompt": invite.get("session_prompt") or "",
        "context_json": invite.get("context_json") or {},
        "context_file_names": invite.get("context_file_names") or [],
        "evaluate_candidate": bool(invite.get("evaluate_candidate", True)),
        "notes": invite.get("notes") or "",
        "created_at": invite.get("created_at") or "",
    }
    if include_full_attempts and settings is not None:
        attempts_detail: list[dict[str, Any]] = []
        for idx, iv in enumerate(interviews, start=1):
            turns = store.list_turns(iv["id"])
            answered_turns = [t for t in turns if t.get("evaluation")]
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
            summary = iv.get("proctoring_summary") or {}
            live_captures = list(iv.get("proctoring_captures") or summary.get("captures") or [])
            attempts_detail.append(
                {
                    "attempt_number": int(iv.get("attempt_number") or idx),
                    "interview_id": iv["id"],
                    "status": iv.get("status") or "in_progress",
                    "started_at": iv.get("started_at"),
                    "started_at_ist": format_ist_datetime(iv.get("started_at")),
                    "completed_at": iv.get("completed_at"),
                    "completed_at_ist": format_ist_datetime(iv.get("completed_at")) if iv.get("completed_at") else "",
                    "overall_score": float(iv["overall_score"]) if iv.get("overall_score") is not None else None,
                    "questions_answered": len(answered_turns),
                    "final_report": report_json,
                    "verified_report": verified,
                    "captures": live_captures,
                    "turns": turns,
                }
            )
        base["attempts"] = attempts_detail
    return base
@router.put("/profile")
async def update_enterprise_profile(
    body: EnterpriseProfileUpdateRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(
        firebase_uid=auth_user.firebase_uid,
        email=auth_user.email,
        full_name=auth_user.name,
    )
    updates: dict[str, Any] = {
        "account_type": "enterprise",
        "company_name": body.company_name,
        "company_logo_url": body.company_logo_url,
        "company_website": body.company_website,
        "company_industry": body.company_industry,
        "company_size": body.company_size,
        "company_description": body.company_description,
    }
    if body.full_name:
        updates["full_name"] = body.full_name
    if body.phone:
        updates["phone"] = body.phone
    if body.enterprise_onboarding_completed is not None:
        updates["enterprise_onboarding_completed"] = body.enterprise_onboarding_completed
    updated = store.update_user_profile(user["id"], updates)
    completed_count, _ = get_user_interview_counts(store, user["id"])
    return {"user": sanitize_user_for_response(updated, completed_count=completed_count)}
@router.post("/templates", status_code=status.HTTP_201_CREATED)
async def create_enterprise_template(
    body: EnterpriseTemplateCreateRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = _require_enterprise_user(store, auth_user)
    created = store.create_enterprise_template(
        {
            "enterprise_user_id": user["id"],
            "name": body.name,
            "domain": body.domain,
            "role": body.role or body.domain or "Custom Session",
            "difficulty": body.difficulty,
            "interests": body.interests,
            "total_questions": body.total_questions,
            "max_attempts": body.max_attempts,
            "session_prompt": body.session_prompt,
            "context_json": body.context_json.model_dump() if body.context_json else {},
            "context_file_names": body.context_file_names,
            "evaluate_candidate": body.evaluate_candidate,
            "notes": body.notes,
        }
    )
    return {"template": created}


@router.get("/templates")
async def list_enterprise_templates(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = _require_enterprise_user(store, auth_user)
    templates = store.list_enterprise_templates(user["id"], limit=60)
    return {"templates": templates}


@router.put("/templates/{template_id}")
async def update_enterprise_template(
    template_id: str,
    body: EnterpriseTemplateUpdateRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = _require_enterprise_user(store, auth_user)
    existing = store.get_enterprise_template_by_id(template_id)
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
    if existing["enterprise_user_id"] != user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to this template")
    updated = store.update_enterprise_template(
        template_id,
        {
            "name": body.name,
            "domain": body.domain,
            "role": body.role or body.domain or "Custom Session",
            "difficulty": body.difficulty,
            "interests": body.interests,
            "total_questions": body.total_questions,
            "max_attempts": body.max_attempts,
            "session_prompt": body.session_prompt,
            "context_json": body.context_json.model_dump() if body.context_json else {},
            "context_file_names": body.context_file_names,
            "evaluate_candidate": body.evaluate_candidate,
            "notes": body.notes,
        },
    )
    return {"template": updated}


@router.delete("/templates/{template_id}")
async def delete_enterprise_template(
    template_id: str,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = _require_enterprise_user(store, auth_user)
    existing = store.get_enterprise_template_by_id(template_id)
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
    if existing["enterprise_user_id"] != user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to this template")
    store.delete_enterprise_template(template_id)
    return {"deleted": True}


@router.post("/invites", status_code=status.HTTP_201_CREATED)
async def create_enterprise_invite(
    body: EnterpriseInviteCreateRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    user = _require_enterprise_user(store, auth_user)
    if not resolve_user_groq_key(user, settings):
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="Add your Groq API key first to unlock creating interview links.",
        )
    try:
        scheduled_utc = parse_ist_datetime(body.scheduled_at_ist)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid scheduled IST date/time format.",
        )
    template = None
    if body.template_id:
        template = store.get_enterprise_template_by_id(body.template_id)
        if not template or template["enterprise_user_id"] != user["id"]:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected template not found")
    token = secrets.token_urlsafe(18)
    context_dict = body.context_json.model_dump() if body.context_json else (template.get("context_json") if template else {})
    created = store.create_enterprise_invite(
        {
            "invite_token": token,
            "enterprise_user_id": user["id"],
            "template_id": template["id"] if template else None,
            "candidate_name": body.candidate_name,
            "candidate_email": body.candidate_email,
            "role": body.role,
            "domain": body.domain or (template.get("domain") if template else ""),
            "difficulty": body.difficulty,
            "interests": body.interests,
            "total_questions": body.total_questions,
            "scheduled_at": scheduled_utc.isoformat(),
            "enforce_schedule": body.enforce_schedule,
            "max_attempts": body.max_attempts,
            "session_prompt": body.session_prompt or (template.get("session_prompt") if template else ""),
            "context_json": context_dict or {},
            "context_file_names": body.context_file_names or (template.get("context_file_names") if template else []),
            "evaluate_candidate": body.evaluate_candidate,
            "notes": body.notes,
        }
    )
    return {"invite": _serialize_invite_summary(store, created)}


@router.post("/invites/batch", status_code=status.HTTP_201_CREATED)
async def create_enterprise_invites_batch(
    body: EnterpriseBatchInviteCreateRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    user = _require_enterprise_user(store, auth_user)
    if not resolve_user_groq_key(user, settings):
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="Add your Groq API key first to unlock creating interview links.",
        )
    template = store.get_enterprise_template_by_id(body.template_id)
    if not template or template["enterprise_user_id"] != user["id"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected template not found")
    try:
        scheduled_utc = parse_ist_datetime(body.scheduled_at_ist)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid scheduled IST date/time format.",
        )
    created_invites: list[dict[str, Any]] = []
    for cand in body.candidates:
        token = secrets.token_urlsafe(18)
        row = store.create_enterprise_invite(
            {
                "invite_token": token,
                "enterprise_user_id": user["id"],
                "template_id": template["id"],
                "candidate_name": cand.candidate_name,
                "candidate_email": cand.candidate_email,
                "role": template.get("role") or template.get("domain") or template["name"],
                "domain": template.get("domain") or "",
                "difficulty": template.get("difficulty") or "intermediate",
                "interests": template.get("interests") or [],
                "total_questions": int(template.get("total_questions") or 6),
                "scheduled_at": scheduled_utc.isoformat(),
                "enforce_schedule": body.enforce_schedule,
                "max_attempts": int(template.get("max_attempts") or 1),
                "session_prompt": template.get("session_prompt") or "",
                "context_json": template.get("context_json") or {},
                "context_file_names": template.get("context_file_names") or [],
                "evaluate_candidate": bool(template.get("evaluate_candidate", True)),
                "notes": body.notes or template.get("notes") or "",
            }
        )
        created_invites.append(_serialize_invite_summary(store, row))
    return {"invites": created_invites}
@router.get("/invites")
async def list_enterprise_invites(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = _require_enterprise_user(store, auth_user)
    invites = store.list_enterprise_invites(user["id"], limit=60)
    return {"invites": [_serialize_invite_summary(store, item) for item in invites]}
@router.get("/invites/{invite_id}")
async def get_enterprise_invite_detail(
    invite_id: str,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    user = _require_enterprise_user(store, auth_user)
    invite = store.get_enterprise_invite_by_id(invite_id)
    if not invite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invite not found")
    if invite["enterprise_user_id"] != user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to this invite")
    return {
        "invite": _serialize_invite_summary(store, invite, include_full_attempts=True, settings=settings),
        "company": {
            "company_name": user.get("company_name") or "",
            "company_logo_url": user.get("company_logo_url") or "",
            "company_industry": user.get("company_industry") or "",
            "company_website": user.get("company_website") or "",
        },
    }
