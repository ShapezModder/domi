from typing import Any
import re
from fastapi import APIRouter, Depends, HTTPException, Query, status
from app.core.database import BaseStore, get_store
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.models import ProfileUpdateRequest
router = APIRouter(prefix="/api/profile", tags=["profile"])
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
    return {
        "user": user,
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
    return {"user": updated}
