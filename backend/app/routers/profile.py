from datetime import datetime, timezone
from typing import Any
import re
from fastapi import APIRouter, Depends, HTTPException, Query, status
from app.core.config import Settings, get_settings
from app.core.database import BaseStore, get_store
from app.core.key_vault import decrypt_api_key, encrypt_api_key, mask_api_key
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.models import AccountTypeUpdateRequest, GroqKeyUpdateRequest, ProfileUpdateRequest
from app.services.groq_service import GroqService, get_groq_service, merge_groq_quota
from app.services.user_groq import get_user_interview_counts, sanitize_user_for_response
router = APIRouter(prefix="/api/profile", tags=["profile"])
@router.put("/account-type")
async def update_account_type(
    body: AccountTypeUpdateRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(
        firebase_uid=auth_user.firebase_uid,
        email=auth_user.email,
        full_name=auth_user.name,
    )
    updated = store.update_user_profile(user["id"], {"account_type": body.account_type})
    completed_count, _ = get_user_interview_counts(store, user["id"])
    return {"user": sanitize_user_for_response(updated, completed_count=completed_count)}
@router.get("/username-available")
async def check_username_available(
    username: str = Query(min_length=3, max_length=40),
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    cleaned = re.sub(r"[^a-z0-9-]+", "-", username.strip().lower()).strip("-")
    if len(cleaned) < 3:
        return {"username": cleaned, "available": False, "reason": "Must be at least 3 characters"}
    me = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    existing = store.get_user_by_username(cleaned)
    available = existing is None or existing["id"] == me["id"]
    return {"username": cleaned, "available": available}
@router.get("/public/{username}")
async def get_public_profile(
    username: str,
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    cleaned = username.strip().lower()
    user = store.get_user_by_username(cleaned)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found")
    interviews = store.list_interviews(user["id"], limit=30)
    completed = [i for i in interviews if i.get("status") == "completed" and i.get("overall_score") is not None]
    best_score = max((float(i["overall_score"]) for i in completed), default=None)
    return {
        "username": user.get("username"),
        "full_name": user.get("full_name") or "Candidate",
        "avatar_url": user.get("avatar_url") or "",
        "bio": user.get("bio") or "",
        "institution": user.get("institution") or "",
        "degree": user.get("degree") or "",
        "graduation_year": user.get("graduation_year"),
        "preferred_roles": user.get("preferred_roles") or [],
        "experience_level": user.get("experience_level") or "beginner",
        "social_links": user.get("social_links") or [],
        "completed_interviews_count": len(completed),
        "best_score": round(best_score, 1) if best_score is not None else None,
    }
@router.get("")
async def get_profile(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(
        firebase_uid=auth_user.firebase_uid,
        email=auth_user.email,
        full_name=auth_user.name,
    )
    latest_resume = store.get_latest_resume_profile(user["id"])
    completed_count, _ = get_user_interview_counts(store, user["id"])
    return {
        "user": sanitize_user_for_response(user, completed_count=completed_count),
        "latest_resume": latest_resume,
    }
@router.put("")
async def update_profile(
    body: ProfileUpdateRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(
        firebase_uid=auth_user.firebase_uid,
        email=auth_user.email,
        full_name=auth_user.name,
    )
    updates: dict[str, Any] = {
        "full_name": body.full_name,
        "phone": body.phone,
        "institution": body.institution,
        "degree": body.degree,
        "graduation_year": body.graduation_year,
        "preferred_roles": body.preferred_roles,
        "experience_level": body.experience_level,
        "bio": body.bio,
        "avatar_url": body.avatar_url,
        "social_links": [link.model_dump() for link in body.social_links],
    }
    if body.username:
        existing_owner = store.get_user_by_username(body.username)
        if existing_owner and existing_owner["id"] != user["id"]:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This username is already taken. Please choose another.",
            )
        updates["username"] = body.username
    if body.onboarding_completed is not None:
        updates["onboarding_completed"] = body.onboarding_completed
    try:
        updated = store.update_user_profile(user["id"], updates)
    except Exception as exc:
        if "duplicate" in str(exc).lower() or "unique" in str(exc).lower():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This username is already taken. Please choose another.",
            )
        raise
    completed_count, _ = get_user_interview_counts(store, user["id"])
    return {"user": sanitize_user_for_response(updated, completed_count=completed_count)}
@router.put("/groq-key")
async def save_groq_key(
    body: GroqKeyUpdateRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    groq: GroqService = Depends(get_groq_service),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    user = store.get_or_create_user(
        firebase_uid=auth_user.firebase_uid,
        email=auth_user.email,
        full_name=auth_user.name,
    )
    live_meta = await groq.validate_user_key(body.api_key)
    encrypted = encrypt_api_key(body.api_key, settings.signing_key())
    preview = mask_api_key(body.api_key)
    quota = merge_groq_quota(None, live_meta, reset_counters=True)
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        updated = store.update_user_profile(
            user["id"],
            {
                "groq_api_key_encrypted": encrypted,
                "groq_api_key_preview": preview,
                "groq_key_added_at": now_iso,
                "groq_quota": quota,
            },
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database schema missing Groq key columns. Run migration 007_user_groq_keys.sql in Supabase first.",
        )
    completed_count, _ = get_user_interview_counts(store, user["id"])
    return {"user": sanitize_user_for_response(updated, completed_count=completed_count)}
@router.get("/groq-key/reveal")
async def reveal_groq_key(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    user = store.get_or_create_user(
        firebase_uid=auth_user.firebase_uid,
        email=auth_user.email,
        full_name=auth_user.name,
    )
    encrypted = str(user.get("groq_api_key_encrypted") or "").strip()
    if not encrypted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No Groq key saved for this account.")
    plain = decrypt_api_key(encrypted, settings.signing_key())
    if not plain:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved key could not be unlocked. Please re-enter it.")
    return {
        "api_key": plain,
        "preview": str(user.get("groq_api_key_preview") or user.get("groq_key_preview") or mask_api_key(plain)),
        "groq_quota": dict(user.get("groq_quota") or {}),
    }
@router.post("/groq-key/refresh-quota")
async def refresh_groq_quota(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    groq: GroqService = Depends(get_groq_service),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    user = store.get_or_create_user(
        firebase_uid=auth_user.firebase_uid,
        email=auth_user.email,
        full_name=auth_user.name,
    )
    encrypted = str(user.get("groq_api_key_encrypted") or "").strip()
    if not encrypted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No Groq key saved for this account.")
    plain = decrypt_api_key(encrypted, settings.signing_key())
    if not plain:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Saved key is invalid. Please update it.")
    meta = await groq.probe_user_quota(plain)
    quota = merge_groq_quota(user.get("groq_quota"), meta)
    updated = store.update_user_profile(user["id"], {"groq_quota": quota})
    completed_count, _ = get_user_interview_counts(store, user["id"])
    return {"user": sanitize_user_for_response(updated, completed_count=completed_count)}
@router.delete("/groq-key")
async def delete_groq_key(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(
        firebase_uid=auth_user.firebase_uid,
        email=auth_user.email,
        full_name=auth_user.name,
    )
    updated = store.update_user_profile(
        user["id"],
        {
            "groq_api_key_encrypted": "",
            "groq_api_key_preview": "",
            "groq_key_added_at": None,
            "groq_quota": {},
        },
    )
    completed_count, _ = get_user_interview_counts(store, user["id"])
    return {"user": sanitize_user_for_response(updated, completed_count=completed_count)}
