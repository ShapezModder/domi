from typing import Any
from fastapi import APIRouter, Depends
from app.core.database import BaseStore, get_store
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.models import ProfileUpdateRequest
router = APIRouter(prefix="/api/profile", tags=["profile"])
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
    }
    if body.onboarding_completed is not None:
        updates["onboarding_completed"] = body.onboarding_completed
    updated = store.update_user_profile(user["id"], updates)
    return {"user": updated}
