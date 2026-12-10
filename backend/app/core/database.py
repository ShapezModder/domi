from abc import ABC, abstractmethod
from datetime import datetime, timezone
from functools import lru_cache
import re
import secrets
from typing import Any, Optional
import uuid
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
    def get_user_by_id(self, user_id: str) -> Optional[dict[str, Any]]:
        pass
    @abstractmethod
    def create_enterprise_invite(self, record: dict[str, Any]) -> dict[str, Any]:
        pass
    @abstractmethod
    def list_enterprise_invites(self, enterprise_user_id: str, limit: int = 60) -> list[dict[str, Any]]:
        pass
    @abstractmethod
    def get_enterprise_invite_by_id(self, invite_id: str) -> Optional[dict[str, Any]]:
        pass
    @abstractmethod
    def get_enterprise_invite_by_token(self, invite_token: str) -> Optional[dict[str, Any]]:
        pass
    @abstractmethod
    def create_enterprise_template(self, record: dict[str, Any]) -> dict[str, Any]:
        pass
    @abstractmethod
    def list_enterprise_templates(self, enterprise_user_id: str, limit: int = 60) -> list[dict[str, Any]]:
        pass
    @abstractmethod
    def get_enterprise_template_by_id(self, template_id: str) -> Optional[dict[str, Any]]:
        pass
    @abstractmethod
    def update_enterprise_template(self, template_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        pass
    @abstractmethod
    def delete_enterprise_template(self, template_id: str) -> bool:
        pass
    @abstractmethod
    def list_interviews_by_invite(self, invite_id: str) -> list[dict[str, Any]]:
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
    @abstractmethod
    def add_proctoring_events(self, interview_id: str, user_id: str, events: list[dict[str, Any]]) -> list[dict[str, Any]]:
        pass
    @abstractmethod
    def list_proctoring_events(self, interview_id: str) -> list[dict[str, Any]]:
        pass
    @abstractmethod
    def upload_proctoring_snapshot(
        self,
        interview_id: str,
        user_id: str,
        image_bytes: bytes,
        content_type: str = "image/jpeg",
    ) -> Optional[str]:
        pass
    @abstractmethod
    def delete_proctoring_snapshots(self, image_urls: list[str]) -> None:
        pass
class SupabaseStore(BaseStore):
    def __init__(self, client: Client) -> None:
        self.client = client
        self._user_cache: dict[str, dict[str, Any]] = {}
        self._snapshot_bucket_ready = False
        self._snapshot_bucket_public = True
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
    def get_user_by_id(self, user_id: str) -> Optional[dict[str, Any]]:
        res = (
            self.client.table("users")
            .select("*")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None
    def create_enterprise_invite(self, record: dict[str, Any]) -> dict[str, Any]:
        res = self.client.table("enterprise_invites").insert(record).execute()
        return res.data[0]
    def list_enterprise_invites(self, enterprise_user_id: str, limit: int = 60) -> list[dict[str, Any]]:
        res = (
            self.client.table("enterprise_invites")
            .select("*")
            .eq("enterprise_user_id", enterprise_user_id)
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )
        return res.data or []
    def get_enterprise_invite_by_id(self, invite_id: str) -> Optional[dict[str, Any]]:
        res = (
            self.client.table("enterprise_invites")
            .select("*")
            .eq("id", invite_id)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None
    def get_enterprise_invite_by_token(self, invite_token: str) -> Optional[dict[str, Any]]:
        res = (
            self.client.table("enterprise_invites")
            .select("*")
            .eq("invite_token", invite_token)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None
    def create_enterprise_template(self, record: dict[str, Any]) -> dict[str, Any]:
        res = self.client.table("enterprise_templates").insert(record).execute()
        return res.data[0]
    def list_enterprise_templates(self, enterprise_user_id: str, limit: int = 60) -> list[dict[str, Any]]:
        res = (
            self.client.table("enterprise_templates")
            .select("*")
            .eq("enterprise_user_id", enterprise_user_id)
            .order("updated_at", desc=True)
            .limit(limit)
            .execute()
        )
        return res.data or []
    def get_enterprise_template_by_id(self, template_id: str) -> Optional[dict[str, Any]]:
        res = (
            self.client.table("enterprise_templates")
            .select("*")
            .eq("id", template_id)
            .limit(1)
            .execute()
        )
        return res.data[0] if res.data else None
    def update_enterprise_template(self, template_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        payload["updated_at"] = datetime.now(timezone.utc).isoformat()
        updated = (
            self.client.table("enterprise_templates")
            .update(payload)
            .eq("id", template_id)
            .execute()
        )
        return updated.data[0]
    def delete_enterprise_template(self, template_id: str) -> bool:
        self.client.table("enterprise_templates").delete().eq("id", template_id).execute()
        return True
    def list_interviews_by_invite(self, invite_id: str) -> list[dict[str, Any]]:
        res = (
            self.client.table("interviews")
            .select("*")
            .eq("invite_id", invite_id)
            .order("started_at", desc=False)
            .execute()
        )
        return res.data or []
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
        try:
            res = (
                self.client.table("interviews")
                .select("id, role, difficulty, mode, total_questions, status, overall_score, started_at, completed_at, invite_id")
                .eq("user_id", user_id)
                .order("started_at", desc=True)
                .limit(limit)
                .execute()
            )
            return [row for row in (res.data or []) if not row.get("invite_id")]
        except Exception:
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
        try:
            res = (
                self.client.table("interviews")
                .update(updates)
                .eq("id", interview_id)
                .execute()
            )
            return res.data[0]
        except Exception:
            optional_cols = ("proctoring_summary", "proctoring_captures")
            if any(col in updates for col in optional_cols):
                fallback = {k: v for k, v in updates.items() if k not in optional_cols}
                if "proctoring_summary" in updates and "proctoring_captures" in updates:
                    try:
                        summary_only = {k: v for k, v in updates.items() if k != "proctoring_captures"}
                        res = (
                            self.client.table("interviews")
                            .update(summary_only)
                            .eq("id", interview_id)
                            .execute()
                        )
                        return res.data[0]
                    except Exception:
                        pass
                if not fallback:
                    return self.get_interview(interview_id) or {"id": interview_id}
                res = (
                    self.client.table("interviews")
                    .update(fallback)
                    .eq("id", interview_id)
                    .execute()
                )
                return res.data[0]
            raise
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
        try:
            res = (
                self.client.table("interview_turns")
                .update(updates)
                .eq("id", turn_id)
                .execute()
            )
            return res.data[0]
        except Exception:
            fallback = {
                k: v
                for k, v in updates.items()
                if k not in ("authenticity", "proctoring_snapshot")
            }
            if len(fallback) < len(updates) and fallback:
                res = (
                    self.client.table("interview_turns")
                    .update(fallback)
                    .eq("id", turn_id)
                    .execute()
                )
                return res.data[0]
            raise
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
    def add_proctoring_events(self, interview_id: str, user_id: str, events: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if not events:
            return []
        base_rows = [
            {
                "interview_id": interview_id,
                "user_id": user_id,
                "turn_index": int(ev.get("turn_index") or 0),
                "event_type": ev["event_type"],
                "severity": ev.get("severity") or "low",
                "confidence": float(ev.get("confidence") or 1.0),
                "detail": (ev.get("detail") or "")[:240],
                "metrics": ev.get("metrics") or {},
                "snapshot_url": str(ev.get("snapshot_url") or ""),
                "occurred_at": ev.get("occurred_at") or datetime.now(timezone.utc).isoformat(),
            }
            for ev in events
        ]
        try:
            res = self.client.table("proctoring_events").insert(base_rows).execute()
            return res.data or []
        except Exception:
            try:
                fallback_rows = [{k: v for k, v in row.items() if k != "snapshot_url"} for row in base_rows]
                res = self.client.table("proctoring_events").insert(fallback_rows).execute()
                return res.data or []
            except Exception:
                return []
    def list_proctoring_events(self, interview_id: str) -> list[dict[str, Any]]:
        try:
            res = (
                self.client.table("proctoring_events")
                .select("*")
                .eq("interview_id", interview_id)
                .order("occurred_at", desc=False)
                .execute()
            )
            return res.data or []
        except Exception:
            return []
    def _ensure_snapshot_bucket(self) -> None:
        if self._snapshot_bucket_ready:
            return
        bucket = "proctor-snapshots"
        allowed_mimes = ["image/webp", "image/jpeg", "image/png"]
        try:
            info = self.client.storage.get_bucket(bucket)
            self._snapshot_bucket_public = bool(getattr(info, "public", True))
            self._snapshot_bucket_ready = True
            return
        except Exception:
            pass
        try:
            self.client.storage.create_bucket(
                bucket,
                options={
                    "public": True,
                    "allowed_mime_types": allowed_mimes,
                    "file_size_limit": 102400,
                },
            )
            self._snapshot_bucket_public = True
            self._snapshot_bucket_ready = True
        except Exception:
            self._snapshot_bucket_ready = True
    def upload_proctoring_snapshot(
        self,
        interview_id: str,
        user_id: str,
        image_bytes: bytes,
        content_type: str = "image/jpeg",
    ) -> Optional[str]:
        if not image_bytes:
            return None
        bucket = "proctor-snapshots"
        ext = "png" if content_type == "image/png" else "webp" if content_type == "image/webp" else "jpg"
        object_path = f"{user_id}/{interview_id}/{uuid.uuid4().hex}.{ext}"
        try:
            self._ensure_snapshot_bucket()
            self.client.storage.from_(bucket).upload(
                path=object_path,
                file=image_bytes,
                file_options={
                    "content-type": content_type,
                    "cache-control": "31536000",
                    "upsert": "false",
                },
            )
            if self._snapshot_bucket_public:
                url = str(self.client.storage.from_(bucket).get_public_url(object_path)).rstrip("?")
                if url:
                    return url
            signed = self.client.storage.from_(bucket).create_signed_url(object_path, 31536000)
            signed_url = signed.get("signedURL") or signed.get("signedUrl")
            return str(signed_url) if signed_url else None
        except Exception:
            return None
    def delete_proctoring_snapshots(self, image_urls: list[str]) -> None:
        bucket = "proctor-snapshots"
        marker = f"/{bucket}/"
        object_paths: list[str] = []
        for url in image_urls:
            if not url or url.startswith("data:"):
                continue
            clean = url.split("?", 1)[0]
            if marker in clean:
                rel = clean.split(marker, 1)[1].lstrip("/")
                if rel:
                    object_paths.append(rel)
            elif "/" in clean and not clean.startswith("http"):
                object_paths.append(clean.lstrip("/"))
        if not object_paths:
            return
        try:
            self.client.storage.from_(bucket).remove(object_paths)
        except Exception:
            pass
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
