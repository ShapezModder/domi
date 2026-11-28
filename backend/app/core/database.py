from abc import ABC, abstractmethod
from datetime import datetime, timezone
from functools import lru_cache
import re
import secrets
from typing import Any, Optional
from fastapi import Depends, HTTPException, status
from supabase import Client, create_client
from app.core.config import Settings, get_settings
def build_default_username(full_name: str, email: str) -> str:
    base_raw = (full_name or email.split("@")[0] or "student").lower()
    base = re.sub(r"[^a-z0-9]+", "-", base_raw).strip("-")[:24] or "student"
    return f"{base}-{secrets.token_hex(2)}"
class BaseStore(ABC):
    @abstractmethod
    def get_or_create_user(self, firebase_uid: str, email: str, full_name: str) -> dict[str, Any]:
        pass
    @abstractmethod
    def update_user_profile(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        pass
    @abstractmethod
    def get_user_by_username(self, username: str) -> Optional[dict[str, Any]]:
        pass
    @abstractmethod
    def save_resume_profile(self, user_id: str, parsed_json: dict[str, Any], ocr_engine: str) -> dict[str, Any]:
        pass
    @abstractmethod
    def get_latest_resume_profile(self, user_id: str) -> Optional[dict[str, Any]]:
        pass
    @abstractmethod
    def create_interview(self, record: dict[str, Any]) -> dict[str, Any]:
        pass
    @abstractmethod
    def list_interviews(self, user_id: str, limit: int = 20) -> list[dict[str, Any]]:
        pass
    @abstractmethod
    def get_interview(self, interview_id: str) -> Optional[dict[str, Any]]:
        pass
    @abstractmethod
    def update_interview(self, interview_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        pass
    @abstractmethod
    def create_turn(self, turn: dict[str, Any]) -> dict[str, Any]:
        pass
    @abstractmethod
    def list_turns(self, interview_id: str) -> list[dict[str, Any]]:
        pass
    @abstractmethod
    def update_turn(self, turn_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        pass
    @abstractmethod
    def create_verified_report(self, record: dict[str, Any]) -> dict[str, Any]:
        pass
    @abstractmethod
    def get_verified_report_by_interview(self, interview_id: str) -> Optional[dict[str, Any]]:
        pass
    @abstractmethod
    def get_verified_report_by_code(self, verification_code: str) -> Optional[dict[str, Any]]:
        pass
class SupabaseStore(BaseStore):
    def __init__(self, client: Client) -> None:
        self.client = client
        self._user_cache: dict[str, dict[str, Any]] = {}
    def get_or_create_user(self, firebase_uid: str, email: str, full_name: str) -> dict[str, Any]:
        cached = self._user_cache.get(firebase_uid)
        if cached:
            return cached
        existing = (
            self.client.table("users")
            .select("*")
            .eq("firebase_uid", firebase_uid)
            .limit(1)
            .execute()
        )
        if existing.data:
            row = existing.data[0]
            if not row.get("username"):
                default_uname = build_default_username(row.get("full_name", ""), email)
                row = self.update_user_profile(row["id"], {"username": default_uname})
            self._user_cache[firebase_uid] = row
            return row
        created = (
            self.client.table("users")
            .insert(
                {
                    "firebase_uid": firebase_uid,
                    "email": email,
                    "full_name": full_name,
                    "username": build_default_username(full_name, email),
                }
            )
            .execute()
        )
        self._user_cache[firebase_uid] = created.data[0]
        return created.data[0]
    def get_user_by_username(self, username: str) -> Optional[dict[str, Any]]:
        res = (
            self.client.table("users")
            .select("*")
            .eq("username", username)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None
    def update_user_profile(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        payload["updated_at"] = datetime.now(timezone.utc).isoformat()
        updated = (
            self.client.table("users")
            .update(payload)
            .eq("id", user_id)
            .execute()
        )
        row = updated.data[0]
        if row.get("firebase_uid"):
            self._user_cache[row["firebase_uid"]] = row
        return row
    def save_resume_profile(self, user_id: str, parsed_json: dict[str, Any], ocr_engine: str) -> dict[str, Any]:
        now_iso = datetime.now(timezone.utc).isoformat()
        existing = self.get_latest_resume_profile(user_id)
        if existing:
            updated = (
                self.client.table("resume_profiles")
                .update(
                    {
                        "parsed_json": parsed_json,
                        "ocr_engine": ocr_engine,
                        "updated_at": now_iso,
                    }
                )
                .eq("user_id", user_id)
                .execute()
            )
            return updated.data[0]
        created = (
            self.client.table("resume_profiles")
            .insert(
                {
                    "user_id": user_id,
                    "parsed_json": parsed_json,
                    "ocr_engine": ocr_engine,
                    "updated_at": now_iso,
                }
            )
            .execute()
        )
        return created.data[0]
    def get_latest_resume_profile(self, user_id: str) -> Optional[dict[str, Any]]:
        res = (
            self.client.table("resume_profiles")
            .select("*")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None
    def create_interview(self, record: dict[str, Any]) -> dict[str, Any]:
        created = self.client.table("interviews").insert(record).execute()
        return created.data[0]
    def list_interviews(self, user_id: str, limit: int = 20) -> list[dict[str, Any]]:
        res = (
            self.client.table("interviews")
            .select("id, role, difficulty, mode, total_questions, status, overall_score, started_at, completed_at")
            .eq("user_id", user_id)
            .order("started_at", desc=True)
            .limit(limit)
            .execute()
        )
        return res.data or []
    def get_interview(self, interview_id: str) -> Optional[dict[str, Any]]:
        res = (
            self.client.table("interviews")
            .select("*")
            .eq("id", interview_id)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None
    def update_interview(self, interview_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        res = (
            self.client.table("interviews")
            .update(updates)
            .eq("id", interview_id)
            .execute()
        )
        return res.data[0]
    def create_turn(self, turn: dict[str, Any]) -> dict[str, Any]:
        res = self.client.table("interview_turns").insert(turn).execute()
        return res.data[0]
    def list_turns(self, interview_id: str) -> list[dict[str, Any]]:
        res = (
            self.client.table("interview_turns")
            .select("*")
            .eq("interview_id", interview_id)
            .order("turn_index", desc=False)
            .execute()
        )
        return res.data or []
    def update_turn(self, turn_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        res = (
            self.client.table("interview_turns")
            .update(updates)
            .eq("id", turn_id)
            .execute()
        )
        return res.data[0]
    def create_verified_report(self, record: dict[str, Any]) -> dict[str, Any]:
        res = self.client.table("verified_reports").insert(record).execute()
        return res.data[0]
    def get_verified_report_by_interview(self, interview_id: str) -> Optional[dict[str, Any]]:
        res = (
            self.client.table("verified_reports")
            .select("*")
            .eq("interview_id", interview_id)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None
    def get_verified_report_by_code(self, verification_code: str) -> Optional[dict[str, Any]]:
        res = (
            self.client.table("verified_reports")
            .select("*")
            .eq("verification_code", verification_code)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None
@lru_cache
def _cached_supabase_client(url: str, key: str) -> Client:
    return create_client(url, key)
def get_store(settings: Settings = Depends(get_settings)) -> BaseStore:
    if not settings.supabase_url or not settings.supabase_service_role_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is not configured",
        )
    client = _cached_supabase_client(settings.supabase_url, settings.supabase_service_role_key)
    return SupabaseStore(client)
