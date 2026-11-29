from typing import Any, Optional
from app.core.config import Settings
from app.core.database import BaseStore
from app.core.key_vault import decrypt_api_key
from app.services.groq_service import merge_groq_quota
def resolve_user_groq_key(user: dict[str, Any], settings: Settings) -> Optional[str]:
    encrypted = str(user.get("groq_api_key_encrypted") or "").strip()
    if not encrypted:
        return None
    plain = decrypt_api_key(encrypted, settings.signing_key())
    return plain or None
def get_user_interview_counts(store: BaseStore, user_id: str) -> tuple[int, int]:
    interviews = [item for item in store.list_interviews(user_id, limit=50) if not item.get("invite_id")]
    completed = sum(1 for item in interviews if item.get("status") == "completed")
    in_progress = sum(1 for item in interviews if item.get("status") == "in_progress")
    return completed, in_progress
def sanitize_user_for_response(user: dict[str, Any], completed_count: int = 0) -> dict[str, Any]:
    sanitized = {k: v for k, v in user.items() if k not in ("groq_api_key_encrypted", "groq_api_key_preview")}
    sanitized["account_type"] = str(user.get("account_type") or "candidate")
    sanitized["company_name"] = str(user.get("company_name") or "")
    sanitized["company_logo_url"] = str(user.get("company_logo_url") or "")
    sanitized["company_website"] = str(user.get("company_website") or "")
    sanitized["company_industry"] = str(user.get("company_industry") or "")
    sanitized["company_size"] = str(user.get("company_size") or "")
    sanitized["company_description"] = str(user.get("company_description") or "")
    sanitized["enterprise_onboarding_completed"] = bool(user.get("enterprise_onboarding_completed", False))
    sanitized["has_groq_key"] = bool(user.get("groq_api_key_encrypted"))
    sanitized["groq_key_preview"] = str(user.get("groq_api_key_preview") or "")
    sanitized["groq_key_added_at"] = user.get("groq_key_added_at")
    sanitized["groq_quota"] = dict(user.get("groq_quota") or {})
    sanitized["completed_interviews_count"] = completed_count
    sanitized["free_interview_used"] = completed_count >= 1
    return sanitized
def record_user_groq_usage(
    store: BaseStore,
    user: dict[str, Any],
    usage_meta: Optional[dict[str, Any]],
) -> dict[str, Any]:
    if not usage_meta:
        return dict(user.get("groq_quota") or {})
    merged = merge_groq_quota(user.get("groq_quota"), usage_meta)
    try:
        store.update_user_profile(user["id"], {"groq_quota": merged})
        user["groq_quota"] = merged
    except Exception:
        pass
    return merged