import base64
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any, Optional
from fastapi import HTTPException
import httpx
import pytest
from fastapi.testclient import TestClient
from groq import RateLimitError
from app.core.database import BaseStore, get_store
from app.core.security import AuthenticatedUser, get_current_user
from app.main import app
from app.services.groq_service import GroqService, get_groq_service
class InMemoryStore(BaseStore):
    def __init__(self) -> None:
        self.users: dict[str, dict[str, Any]] = {}
        self.resumes: dict[str, dict[str, Any]] = {}
        self.interviews: dict[str, dict[str, Any]] = {}
        self.turns: dict[str, list[dict[str, Any]]] = {}
        self.verified_reports: dict[str, dict[str, Any]] = {}
        self.enterprise_invites: dict[str, dict[str, Any]] = {}
        self.enterprise_templates: dict[str, dict[str, Any]] = {}
        self.proctoring_events: dict[str, list[dict[str, Any]]] = {}
        self.snapshot_uploads: list[dict[str, Any]] = []
        self.deleted_snapshots: list[str] = []
    def get_or_create_user(self, firebase_uid: str, email: str, full_name: str) -> dict[str, Any]:
        for user in self.users.values():
            if user["firebase_uid"] == firebase_uid:
                return user
        uid = str(uuid.uuid4())
        row = {
            "id": uid,
            "firebase_uid": firebase_uid,
            "email": email,
            "full_name": full_name,
            "username": f"user-{uid[:6]}",
            "phone": "",
            "institution": "",
            "degree": "",
            "graduation_year": None,
            "preferred_roles": [],
            "experience_level": "beginner",
            "bio": "",
            "avatar_url": "",
            "social_links": [],
            "onboarding_completed": False,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        self.users[uid] = row
        return row
    def update_user_profile(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        self.users[user_id].update(payload)
        return self.users[user_id]
    def get_user_by_username(self, username: str) -> Optional[dict[str, Any]]:
        for user in self.users.values():
            if user.get("username") == username:
                return user
        return None
    def get_user_by_id(self, user_id: str) -> Optional[dict[str, Any]]:
        return self.users.get(user_id)
    def create_enterprise_invite(self, record: dict[str, Any]) -> dict[str, Any]:
        iid = str(uuid.uuid4())
        row = {
            "id": iid,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat(),
            **record,
        }
        self.enterprise_invites[iid] = row
        return row
    def list_enterprise_invites(self, enterprise_user_id: str, limit: int = 60) -> list[dict[str, Any]]:
        items = [i for i in self.enterprise_invites.values() if i["enterprise_user_id"] == enterprise_user_id]
        return list(reversed(items))[:limit]
    def get_enterprise_invite_by_id(self, invite_id: str) -> Optional[dict[str, Any]]:
        return self.enterprise_invites.get(invite_id)
    def get_enterprise_invite_by_token(self, invite_token: str) -> Optional[dict[str, Any]]:
        for item in self.enterprise_invites.values():
            if item.get("invite_token") == invite_token:
                return item
        return None
    def create_enterprise_template(self, record: dict[str, Any]) -> dict[str, Any]:
        tid = str(uuid.uuid4())
        row = {
            "id": tid,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat(),
            **record,
        }
        self.enterprise_templates[tid] = row
        return row
    def list_enterprise_templates(self, enterprise_user_id: str, limit: int = 60) -> list[dict[str, Any]]:
        items = [t for t in self.enterprise_templates.values() if t["enterprise_user_id"] == enterprise_user_id]
        return list(reversed(items))[:limit]
    def get_enterprise_template_by_id(self, template_id: str) -> Optional[dict[str, Any]]:
        return self.enterprise_templates.get(template_id)
    def update_enterprise_template(self, template_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        self.enterprise_templates[template_id].update(payload)
        self.enterprise_templates[template_id]["updated_at"] = datetime.now(timezone.utc).isoformat()
        return self.enterprise_templates[template_id]
    def delete_enterprise_template(self, template_id: str) -> bool:
        self.enterprise_templates.pop(template_id, None)
        return True
    def list_interviews_by_invite(self, invite_id: str) -> list[dict[str, Any]]:
        return [i for i in self.interviews.values() if i.get("invite_id") == invite_id]
    def save_resume_profile(self, user_id: str, parsed_json: dict[str, Any], ocr_engine: str) -> dict[str, Any]:
        existing = self.get_latest_resume_profile(user_id)
        if existing:
            existing["parsed_json"] = parsed_json
            existing["ocr_engine"] = ocr_engine
            return existing
        rid = str(uuid.uuid4())
        row = {
            "id": rid,
            "user_id": user_id,
            "parsed_json": parsed_json,
            "ocr_engine": ocr_engine,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        self.resumes[rid] = row
        return row
    def get_latest_resume_profile(self, user_id: str) -> Optional[dict[str, Any]]:
        matches = [r for r in self.resumes.values() if r["user_id"] == user_id]
        return matches[-1] if matches else None
    def create_interview(self, record: dict[str, Any]) -> dict[str, Any]:
        iid = str(uuid.uuid4())
        row = {
            "id": iid,
            **record,
            "final_report": None,
            "overall_score": None,
            "started_at": datetime.now(timezone.utc).isoformat(),
            "completed_at": None,
        }
        self.interviews[iid] = row
        self.turns[iid] = []
        return row
    def list_interviews(self, user_id: str, limit: int = 20) -> list[dict[str, Any]]:
        return [i for i in self.interviews.values() if i["user_id"] == user_id and not i.get("invite_id")][:limit]
    def get_interview(self, interview_id: str) -> Optional[dict[str, Any]]:
        return self.interviews.get(interview_id)
    def update_interview(self, interview_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        self.interviews[interview_id].update(updates)
        return self.interviews[interview_id]
    def create_turn(self, turn: dict[str, Any]) -> dict[str, Any]:
        tid = str(uuid.uuid4())
        row = {
            "id": tid,
            "answer_transcript": None,
            "speech_metrics": None,
            "evaluation": None,
            "score": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
            **turn,
        }
        self.turns[turn["interview_id"]].append(row)
        return row
    def list_turns(self, interview_id: str) -> list[dict[str, Any]]:
        return sorted(self.turns.get(interview_id, []), key=lambda t: t["turn_index"])
    def update_turn(self, turn_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        for tlist in self.turns.values():
            for turn in tlist:
                if turn["id"] == turn_id:
                    turn.update(updates)
                    return turn
        raise KeyError(turn_id)
    def create_verified_report(self, record: dict[str, Any]) -> dict[str, Any]:
        rid = str(uuid.uuid4())
        row = {"id": rid, **record}
        self.verified_reports[record["verification_code"]] = row
        return row
    def get_verified_report_by_interview(self, interview_id: str) -> Optional[dict[str, Any]]:
        for row in self.verified_reports.values():
            if row["interview_id"] == interview_id:
                return row
        return None
    def get_verified_report_by_code(self, verification_code: str) -> Optional[dict[str, Any]]:
        return self.verified_reports.get(verification_code)
    def add_proctoring_events(self, interview_id: str, user_id: str, events: list[dict[str, Any]]) -> list[dict[str, Any]]:
        bucket = self.proctoring_events.setdefault(interview_id, [])
        inserted = []
        for ev in events:
            row = {
                "id": str(uuid.uuid4()),
                "interview_id": interview_id,
                "user_id": user_id,
                "occurred_at": ev.get("occurred_at") or datetime.now(timezone.utc).isoformat(),
                **ev,
            }
            bucket.append(row)
            inserted.append(row)
        return inserted
    def list_proctoring_events(self, interview_id: str) -> list[dict[str, Any]]:
        return list(self.proctoring_events.get(interview_id, []))
    def upload_proctoring_snapshot(
        self,
        interview_id: str,
        user_id: str,
        image_bytes: bytes,
        content_type: str = "image/jpeg",
    ) -> Optional[str]:
        idx = len(self.snapshot_uploads) + 1
        self.snapshot_uploads.append(
            {
                "interview_id": interview_id,
                "user_id": user_id,
                "size": len(image_bytes),
                "content_type": content_type,
            }
        )
        ext = "webp" if content_type == "image/webp" else "jpg"
        return f"https://mock-supabase.local/storage/v1/object/public/proctor-snapshots/{user_id}/{interview_id}/snap-{idx}.{ext}"
    def delete_proctoring_snapshots(self, image_urls: list[str]) -> None:
        self.deleted_snapshots.extend(image_urls)
class FakeGroqService(GroqService):
    def __init__(self, responses: Optional[list[dict[str, Any]]] = None) -> None:
        super().__init__(api_key="test-key")
        self.responses = list(responses or [])
        self.calls: list[list[dict[str, str]]] = []
        self.used_api_keys: list[str] = []
        self.validated_keys: list[str] = []
    def for_api_key(self, api_key: str) -> "FakeGroqService":
        self.used_api_keys.append(api_key)
        return self
    async def validate_user_key(self, api_key: str) -> dict[str, Any]:
        cleaned = api_key.strip()
        self.validated_keys.append(cleaned)
        if "invalid" in cleaned.lower():
            raise HTTPException(status_code=400, detail="Groq rejected this API key.")
        return {
            "requests_limit": 14400,
            "requests_remaining": 14399,
            "tokens_limit": 6000,
            "tokens_remaining": 5990,
            "model": "llama-3.1-8b-instant",
        }
    async def probe_user_quota(self, api_key: str) -> dict[str, Any]:
        return {
            "requests_limit": 14400,
            "requests_remaining": 14390,
            "tokens_limit": 6000,
            "tokens_remaining": 5950,
            "prompt_tokens": 5,
            "completion_tokens": 1,
            "total_tokens": 6,
            "model": "llama-3.1-8b-instant",
            "count_request": True,
        }
    async def complete_json(
        self,
        messages: list[dict[str, str]],
        temperature: float = 0.35,
        max_tokens: int = 1200,
    ) -> dict[str, Any]:
        self.calls.append(messages)
        self.last_usage_meta = {
            "prompt_tokens": 120,
            "completion_tokens": 60,
            "total_tokens": 180,
            "requests_limit": 14400,
            "requests_remaining": 14398,
            "tokens_limit": 6000,
            "tokens_remaining": 5820,
            "model": self.primary_model,
            "count_request": True,
        }
        if self.responses:
            return self.responses.pop(0)
        return {}
def sample_speech_metrics(stutters: int = 0, long_pauses: int = 0) -> dict[str, Any]:
    return {
        "duration_seconds": 45.0,
        "speaking_seconds": 38.0,
        "word_count": 90,
        "words_per_minute": 142.0,
        "short_pauses_800ms_to_2000ms": 1,
        "long_pauses_over_2000ms": long_pauses,
        "filler_word_count": stutters,
        "filler_words_detected": ["um"] if stutters else [],
        "stutter_or_repetition_count": stutters,
        "stutter_examples": ["I I used"] if stutters else [],
        "volume_stability_score": 0.9,
        "input_mode": "voice",
    }
@pytest.fixture()
def test_env():
    store = InMemoryStore()
    active_user = {"user": AuthenticatedUser(firebase_uid="stu-1", email="stu1@uni.edu", name="Aarav")}
    fake_groq = FakeGroqService()
    app.dependency_overrides[get_store] = lambda: store
    app.dependency_overrides[get_current_user] = lambda: active_user["user"]
    app.dependency_overrides[get_groq_service] = lambda: fake_groq
    client = TestClient(app)
    yield client, store, fake_groq, active_user
    app.dependency_overrides.clear()
def test_health_endpoint_works_without_auth():
    client = TestClient(app)
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
def test_t1_auth_guard_rejects_missing_token():
    app.dependency_overrides.clear()
    client = TestClient(app)
    res = client.get("/api/interviews")
    assert res.status_code == 401
def test_t2_cross_user_isolation_returns_403(test_env):
    client, _, fake_groq, active_user = test_env
    fake_groq.responses = [
        {
            "pillar": "domain",
            "difficulty": "intermediate",
            "focus_topic": "React State",
            "question_text": "How do you avoid unnecessary re-renders in complex React trees?",
        }
    ]
    created = client.post(
        "/api/interviews",
        json={
            "role": "Frontend Developer",
            "difficulty": "intermediate",
            "interests": ["Performance"],
            "total_questions": 3,
        },
    )
    assert created.status_code == 201
    interview_id = created.json()["interview"]["id"]
    active_user["user"] = AuthenticatedUser(firebase_uid="stu-2", email="stu2@uni.edu", name="Maya")
    forbidden = client.get(f"/api/interviews/{interview_id}")
    assert forbidden.status_code == 403
def test_t3_input_validation_rejects_invalid_role_and_short_answer(test_env):
    client, _, _, _ = test_env
    bad_role = client.post(
        "/api/interviews",
        json={
            "role": "Astronaut",
            "difficulty": "intermediate",
            "total_questions": 4,
        },
    )
    assert bad_role.status_code == 422
    bad_profile = client.put(
        "/api/profile",
        json={
            "full_name": "Aarav",
            "graduation_year": 1800,
        },
    )
    assert bad_profile.status_code == 422
def test_t4_fenced_and_malformed_ai_payload_normalized_safely(test_env):
    client, _, fake_groq, _ = test_env
    fake_groq.responses = [
        {
            "pillar": "resume",
            "difficulty": "beginner",
            "focus_topic": "Project Architecture",
            "question_text": "Walk me through the database schema of your CampusRide project.",
        },
        {
            "evaluation": {
                "scores": {
                    "technical_correctness": 14,
                    "conceptual_understanding": 8,
                    "clarity_of_explanation": 7,
                    "completeness": 8,
                    "smoothness_and_confidence": 9,
                },
                "strengths": ["Clear explanation"],
                "areas_of_improvement": [],
                "delivery_feedback": "Confident pace",
                "improved_sample_answer": "I modeled rides and bookings with foreign keys and row locks.",
            },
            "next_question": {
                "pillar": "domain",
                "difficulty": "beginner",
                "focus_topic": "REST Caching",
                "question_text": "When would you use HTTP ETag headers instead of Cache-Control max-age?",
            },
        },
    ]
    created = client.post(
        "/api/interviews",
        json={
            "role": "Backend Developer",
            "difficulty": "beginner",
            "total_questions": 3,
            "resume_json": {
                "skills": ["FastAPI", "PostgreSQL"],
                "projects": [{"name": "CampusRide", "tech": ["PostgreSQL"], "highlights": "Carpooling"}],
            },
        },
    )
    assert created.status_code == 201
    iid = created.json()["interview"]["id"]
    turn_res = client.post(
        f"/api/interviews/{iid}/turns",
        json={
            "answer_transcript": "I created normalized tables for drivers, passengers, and ride requests with foreign keys.",
            "speech_metrics": sample_speech_metrics(),
        },
    )
    assert turn_res.status_code == 200
    scores = turn_res.json()["evaluation"]["scores"]
    assert scores["technical_correctness"] == 10.0
    assert 0.0 <= scores["overall_score"] <= 10.0
def test_t5_t6_t7_full_adaptive_interview_ethics_fluency_and_idempotent_report(test_env):
    client, _, fake_groq, _ = test_env
    fake_groq.responses = [
        {
            "pillar": "resume",
            "difficulty": "intermediate",
            "focus_topic": "CampusRide Concurrency",
            "question_text": "How did you prevent double booking in your CampusRide app?",
        },
        {
            "evaluation": {
                "scores": {
                    "technical_correctness": 9,
                    "conceptual_understanding": 9,
                    "clarity_of_explanation": 9,
                    "completeness": 8,
                    "smoothness_and_confidence": 9,
                },
                "strengths": ["Strong grasp of row-level locking"],
                "areas_of_improvement": ["Mention isolation levels"],
                "delivery_feedback": "Smooth and decisive delivery.",
                "improved_sample_answer": "Use serializable transactions or SELECT FOR UPDATE on seat inventory.",
            },
            "next_question": {
                "pillar": "domain",
                "difficulty": "advanced",
                "focus_topic": "API Rate Limiting",
                "question_text": "Design a distributed token bucket rate limiter across stateless API instances.",
            },
        },
        {
            "evaluation": {
                "scores": {
                    "technical_correctness": 7,
                    "conceptual_understanding": 7,
                    "clarity_of_explanation": 6,
                    "completeness": 6,
                    "smoothness_and_confidence": 5,
                },
                "strengths": ["Identified Redis atomic Lua scripts"],
                "areas_of_improvement": ["Discuss clock drift"],
                "delivery_feedback": "3 long pauses and noticeable repetition during explanation.",
                "improved_sample_answer": "Store token counts and timestamps in Redis via an atomic Lua script.",
            },
            "next_question": {
                "pillar": "situational_ethics",
                "difficulty": "intermediate",
                "focus_topic": "Data Privacy Under Deadline",
                "question_text": "A teammate logs unmasked student phone numbers in production to debug an urgent bug before demo day. What do you do?",
            },
        },
        {
            "evaluation": {
                "scores": {
                    "technical_correctness": 8,
                    "conceptual_understanding": 8,
                    "clarity_of_explanation": 9,
                    "completeness": 8,
                    "smoothness_and_confidence": 8,
                    "ethical_correctness": 9,
                },
                "strengths": ["Prioritized PII redaction immediately"],
                "areas_of_improvement": ["Mention log retention purge"],
                "delivery_feedback": "Clear, calm ethical reasoning.",
                "ethical_assessment": "Correctly refused shipping exposed PII and proposed masked correlation IDs.",
                "improved_sample_answer": "Block the deploy, scrub existing logs, and debug with hashed user IDs.",
            },
            "next_question": None,
        },
        {
            "executive_summary": "Solid backend fundamentals with strong ethical judgment and project ownership.",
            "top_strengths": ["Database transactions", "Ethical accountability"],
            "priority_gaps": ["Distributed systems edge cases", "Reducing pauses under pressure"],
            "communication_and_confidence_summary": "Strong on familiar projects; slower pacing on unfamiliar distributed topics.",
            "ethical_readiness_summary": "Demonstrated clear commitment to user privacy and honest incident handling.",
            "preparation_recommendations": [
                "Practice 90-second system design drills on distributed rate limiting.",
                "Record mock answers to trim long mid-sentence pauses.",
            ],
        },
    ]
    created = client.post(
        "/api/interviews",
        json={
            "role": "Full Stack Developer",
            "difficulty": "intermediate",
            "interests": ["Distributed Systems"],
            "total_questions": 3,
            "resume_json": {
                "skills": ["Next.js", "FastAPI", "PostgreSQL"],
                "projects": [{"name": "CampusRide", "tech": ["PostgreSQL"], "highlights": "Carpool matching"}],
                "interests_and_hobbies": ["Chess"],
            },
        },
    )
    assert created.status_code == 201
    iid = created.json()["interview"]["id"]
    t1 = client.post(
        f"/api/interviews/{iid}/turns",
        json={
            "answer_transcript": "I used PostgreSQL transactions with SELECT FOR UPDATE so two students cannot claim the last seat.",
            "speech_metrics": sample_speech_metrics(),
        },
    )
    assert t1.status_code == 200
    assert t1.json()["completed"] is False
    assert t1.json()["current_turn"]["pillar"] == "domain"
    t2 = client.post(
        f"/api/interviews/{iid}/turns",
        json={
            "answer_transcript": "I I would use Redis with a Lua script to track tokens per user key.",
            "speech_metrics": sample_speech_metrics(stutters=3, long_pauses=3),
        },
    )
    assert t2.status_code == 200
    assert t2.json()["current_turn"]["pillar"] == "situational_ethics"
    t3 = client.post(
        f"/api/interviews/{iid}/turns",
        json={
            "answer_transcript": "I would revert the logging change immediately, purge exposed logs, and use anonymized IDs instead.",
            "speech_metrics": sample_speech_metrics(),
        },
    )
    assert t3.status_code == 200
    assert t3.json()["completed"] is True
    assert t3.json()["evaluation"]["scores"]["ethical_correctness"] == 9.0
    assert "PII" in t3.json()["evaluation"]["ethical_assessment"]
    report = client.post(f"/api/interviews/{iid}/complete")
    assert report.status_code == 200
    assert report.json()["interview"]["status"] == "completed"
    assert "ethical_correctness" in report.json()["final_report"]["dimension_averages"]
    report_again = client.post(f"/api/interviews/{iid}/complete")
    assert report_again.status_code == 200
    extra_turn = client.post(
        f"/api/interviews/{iid}/turns",
        json={
            "answer_transcript": "Trying to answer after completion should fail cleanly.",
            "speech_metrics": sample_speech_metrics(),
        },
    )
    assert extra_turn.status_code == 409
@pytest.mark.asyncio
async def test_t8_groq_rate_limit_falls_back_to_secondary_model():
    calls: list[str] = []
    class FakeCompletions:
        async def create(self, **kwargs):
            calls.append(kwargs["model"])
            if kwargs["model"] == "openai/gpt-oss-120b":
                req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
                resp = httpx.Response(429, request=req)
                raise RateLimitError("rate limited", response=resp, body=None)
            msg = SimpleNamespace(content='{"status": "recovered"}')
            choice = SimpleNamespace(message=msg)
            return SimpleNamespace(choices=[choice])
    fake_client = SimpleNamespace(chat=SimpleNamespace(completions=FakeCompletions()))
    service = GroqService(
        api_key="dummy",
        primary_model="openai/gpt-oss-120b",
        fallback_model="openai/gpt-oss-20b",
        secondary_fallback_model="qwen/qwen3.8-27b",
        client=fake_client,
    )
    result = await service.complete_json([{"role": "user", "content": "hi"}])
    assert result == {"status": "recovered"}
    assert "openai/gpt-oss-120b" in calls
    assert "openai/gpt-oss-20b" in calls
@pytest.mark.asyncio
async def test_t9_groq_strips_think_tags_and_uses_third_model_fallback():
    calls: list[str] = []
    class FakeCompletions:
        async def create(self, **kwargs):
            calls.append(kwargs["model"])
            if kwargs["model"] in ("openai/gpt-oss-120b", "openai/gpt-oss-20b"):
                req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
                resp = httpx.Response(429, request=req)
                raise RateLimitError("rate limited", response=resp, body=None)
            msg = SimpleNamespace(content='<think>internal reasoning</think>{"status": "qwen-ok"}')
            choice = SimpleNamespace(message=msg)
            return SimpleNamespace(choices=[choice])
    fake_client = SimpleNamespace(chat=SimpleNamespace(completions=FakeCompletions()))
    service = GroqService(
        api_key="dummy",
        primary_model="openai/gpt-oss-120b",
        fallback_model="openai/gpt-oss-20b",
        secondary_fallback_model="qwen/qwen3.8-27b",
        client=fake_client,
    )
    result = await service.complete_json([{"role": "user", "content": "hi"}])
    assert result == {"status": "qwen-ok"}
    assert calls[-1] == "qwen/qwen3.8-27b"
def test_t10_verified_report_public_qr_and_tamper_detection(test_env):
    client, store, fake_groq, _ = test_env
    fake_groq.responses = [
        {
            "pillar": "resume",
            "difficulty": "beginner",
            "focus_topic": "Intro",
            "question_text": "Hi, tell me about yourself and what you enjoy outside classes.",
        },
        {
            "evaluation": {
                "scores": {
                    "technical_correctness": 8,
                    "conceptual_understanding": 8,
                    "clarity_of_explanation": 9,
                    "completeness": 8,
                    "smoothness_and_confidence": 8,
                },
                "strengths": ["Warm and clear intro"],
                "areas_of_improvement": ["Share a bit more project context"],
                "delivery_feedback": "Steady pace.",
                "improved_sample_answer": "I am a CS student who enjoys building web apps and chess.",
            },
            "next_question": None,
        },
        {
            "executive_summary": "Clear communicator with strong foundational readiness.",
            "top_strengths": ["Clear articulation"],
            "priority_gaps": ["Deeper system metrics"],
            "communication_and_confidence_summary": "Calm and well-paced.",
            "ethical_readiness_summary": "Consistent accountability.",
            "preparation_recommendations": ["Practice architecture walkthroughs.", "Keep answers under 90 seconds."],
        },
    ]
    created = client.post(
        "/api/interviews",
        json={"role": "Frontend Developer", "difficulty": "beginner", "total_questions": 3},
    )
    iid = created.json()["interview"]["id"]
    client.post(
        f"/api/interviews/{iid}/turns",
        json={
            "answer_transcript": "I am Aarav, a final year student who loves building React apps and playing chess.",
            "speech_metrics": sample_speech_metrics(),
        },
    )
    completed = client.post(f"/api/interviews/{iid}/complete")
    assert completed.status_code == 200
    verified = completed.json()["verified_report"]
    code = verified["verification_code"]
    assert code.startswith("DOMI-")
    app.dependency_overrides[get_current_user] = lambda: (_ for _ in ()).throw(AssertionError("Auth should not be called"))
    public_res = client.get(f"/api/reports/verify/{code}")
    assert public_res.status_code == 200
    assert public_res.json()["verified"] is True
    assert public_res.json()["role"] == "Frontend Developer"
    store.verified_reports[code]["overall_score"] = 9.99
    tampered_res = client.get(f"/api/reports/verify/{code}")
    assert tampered_res.status_code == 200
    assert tampered_res.json()["verified"] is False
def test_t11_onboarding_profile_and_resume_override(test_env):
    client, store, fake_groq, _ = test_env
    prof_res = client.put(
        "/api/profile",
        json={
            "full_name": "Aarav Sharma",
            "phone": "+91 9876543210",
            "institution": "NIT Delhi",
            "degree": "B.Tech CSE",
            "graduation_year": 2027,
            "preferred_roles": ["Full Stack Developer"],
            "experience_level": "intermediate",
            "onboarding_completed": True,
        },
    )
    assert prof_res.status_code == 200
    assert prof_res.json()["user"]["phone"] == "+91 9876543210"
    assert prof_res.json()["user"]["onboarding_completed"] is True
    fake_groq.responses = [
        {"summary": "First resume", "skills": ["React"], "projects": [], "experience": [], "interests_and_hobbies": [], "education": ""},
        {"summary": "Updated resume", "skills": ["Next.js", "FastAPI"], "projects": [], "experience": [], "interests_and_hobbies": [], "education": ""},
    ]
    r1 = client.post("/api/resume/normalize", json={"raw_text": "First resume text with React skills and projects"})
    assert r1.status_code == 200
    r2 = client.post("/api/resume/normalize", json={"raw_text": "Second resume text with Next.js and FastAPI skills"})
    assert r2.status_code == 200
    assert len(store.resumes) == 1
    latest = client.get("/api/profile").json()["latest_resume"]
    assert latest["parsed_json"]["skills"] == ["Next.js", "FastAPI"]
def test_t12_public_profile_social_links_and_privacy(test_env):
    client, _, _, _ = test_env
    res = client.put(
        "/api/profile",
        json={
            "full_name": "Aarav Sharma",
            "username": "aarav-sharma",
            "phone": "+91 9999999999",
            "institution": "NIT Delhi",
            "degree": "B.Tech CSE",
            "graduation_year": 2027,
            "preferred_roles": ["Frontend Developer"],
            "experience_level": "intermediate",
            "bio": "Building fast React interfaces and local AI tools.",
            "avatar_url": "https://example.com/aarav.jpg",
            "social_links": [
                {"label": "GitHub", "url": "https://github.com/aarav"},
                {"label": "LinkedIn", "url": "https://linkedin.com/in/aarav"},
            ],
        },
    )
    assert res.status_code == 200
    app.dependency_overrides[get_current_user] = lambda: (_ for _ in ()).throw(AssertionError("Auth should not be called"))
    pub = client.get("/api/profile/public/aarav-sharma")
    assert pub.status_code == 200
    body = pub.json()
    assert body["full_name"] == "Aarav Sharma"
    assert body["avatar_url"] == "https://example.com/aarav.jpg"
    assert len(body["social_links"]) == 2
    assert "email" not in body
    assert "phone" not in body
def test_t13_unique_username_conflict_and_availability_check(test_env):
    client, _, _, active_user = test_env
    first = client.put(
        "/api/profile",
        json={
            "full_name": "Aarav Sharma",
            "username": "aarav-sharma",
            "phone": "+91 9999999999",
        },
    )
    assert first.status_code == 200
    owner_check = client.get("/api/profile/username-available?username=aarav-sharma")
    assert owner_check.status_code == 200
    assert owner_check.json()["available"] is True
    active_user["user"] = AuthenticatedUser(firebase_uid="stu-2", email="stu2@uni.edu", name="Aarav Two")
    other_check = client.get("/api/profile/username-available?username=Aarav-Sharma")
    assert other_check.status_code == 200
    assert other_check.json()["available"] is False
    conflict = client.put(
        "/api/profile",
        json={
            "full_name": "Aarav Two",
            "username": "Aarav-Sharma",
            "phone": "+91 8888888888",
        },
    )
    assert conflict.status_code == 409
def test_t14_proctoring_openface_telemetry_ai_and_plagiarism(test_env):
    client, _, fake_groq, _ = test_env
    fake_groq.responses = [
        {
            "pillar": "resume",
            "difficulty": "intermediate",
            "focus_topic": "CAP Theorem",
            "question_text": "Explain what the CAP theorem means for a distributed database.",
        },
        {
            "evaluation": {
                "scores": {
                    "technical_correctness": 7.5,
                    "conceptual_understanding": 7.5,
                    "clarity_of_explanation": 8.0,
                    "completeness": 7.5,
                    "smoothness_and_confidence": 8.0,
                },
                "strengths": ["Clear definition"],
                "areas_of_improvement": ["Give a real system example"],
                "delivery_feedback": "Consistent delivery.",
                "improved_sample_answer": "For example, Dynamo chooses AP while Spanner chooses CP.",
                "ai_likelihood_hint": 88,
            },
            "next_question": {
                "pillar": "domain",
                "difficulty": "intermediate",
                "focus_topic": "Caching",
                "question_text": "How do you prevent stale cache reads?",
            },
        },
        {
            "executive_summary": "Candidate completed the technical interview with proctoring anomalies flagged.",
            "top_strengths": ["Structured definitions"],
            "priority_gaps": ["Original personal examples"],
            "communication_and_confidence_summary": "Steadily delivered.",
            "ethical_readiness_summary": "Needs authentic unassisted verification.",
            "preparation_recommendations": ["Avoid external devices during interviews.", "Explain projects in your own words."],
        },
    ]
    created = client.post(
        "/api/interviews",
        json={"role": "Backend Developer", "difficulty": "intermediate", "mode": "coaching", "total_questions": 4},
    )
    assert created.status_code == 201
    interview_id = created.json()["interview"]["id"]
    proctor_res = client.post(
        f"/api/interviews/{interview_id}/proctor",
        json={
            "events": [
                {
                    "turn_index": 0,
                    "event_type": "look_away",
                    "severity": "medium",
                    "confidence": 0.92,
                    "detail": "Looked right (26 deg yaw)",
                    "metrics": {"pose_Rx": 0.08, "pose_Ry": 0.45, "pose_Rz": 0.02, "gaze_angle_x": 0.42, "gaze_angle_y": 0.05, "confidence": 0.92, "face_count": 1},
                },
                {
                    "turn_index": 0,
                    "event_type": "device_detected",
                    "severity": "high",
                    "confidence": 0.81,
                    "detail": "External device detected: cell phone (81%)",
                    "metrics": {"detected_label": "cell phone"},
                },
            ],
            "snapshot": {
                "frames_analyzed": 20,
                "on_screen_frames": 14,
                "look_away_events": 1,
                "device_detections": 1,
                "detected_devices": ["cell phone"],
            },
        },
    )
    assert proctor_res.status_code == 200
    assert proctor_res.json()["proctoring_summary"]["device_detections"] == 1
    csv_res = client.post(
        f"/api/interviews/{interview_id}/openface-csv",
        json={
            "turn_index": 0,
            "csv_text": "frame,timestamp,confidence,success,gaze_angle_x,gaze_angle_y,pose_Rx,pose_Ry,pose_Rz\n1,0.5,0.95,1,0.05,0.02,0.02,0.03,0.01\n2,4.5,0.93,1,0.44,0.04,0.05,0.45,0.02\n",
        },
    )
    assert csv_res.status_code == 200
    assert csv_res.json()["frames_parsed"] == 2
    answer_text = (
        "1. **Overview**: The CAP theorem states that a distributed data store can simultaneously provide at most two of three guarantees "
        "consistency availability and partition tolerance. Furthermore, it is crucial to note a holistic approach ensures seamless integration."
    )
    turn_res = client.post(
        f"/api/interviews/{interview_id}/turns",
        json={
            "answer_transcript": answer_text,
            "speech_metrics": sample_speech_metrics(),
            "proctoring_snapshot": {
                "frames_analyzed": 20,
                "on_screen_frames": 14,
                "look_away_events": 2,
                "device_detections": 1,
                "clipboard_pastes": 1,
                "detected_devices": ["cell phone"],
            },
        },
    )
    assert turn_res.status_code == 200
    auth_meta = turn_res.json()["evaluation"]["authenticity"]
    assert auth_meta["classification"] == "likely_ai"
    assert auth_meta["plagiarism_score"] >= 35.0
    comp_res = client.post(f"/api/interviews/{interview_id}/complete")
    assert comp_res.status_code == 200
    integrity = comp_res.json()["final_report"]["integrity"]
    assert integrity["status"] == "flagged"
    assert integrity["device_detections"] >= 1
    assert "cell phone" in integrity["detected_devices"]
    assert integrity["ai_response_classification"] == "likely_ai"
    assert len(integrity["timeline_events"]) >= 2
    code = comp_res.json()["verified_report"]["verification_code"]
    pub_res = client.get(f"/api/reports/verify/{code}")
    assert pub_res.status_code == 200
    assert pub_res.json()["report"]["integrity"]["device_detections"] >= 1
    assert len(pub_res.json()["turns"]) >= 1
def test_t15_uninterrupted_session_logs_unconfirmed_flags_and_allows_completion(test_env):
    client, _, fake_groq, _ = test_env
    fake_groq.responses = [
        {
            "pillar": "resume",
            "difficulty": "intermediate",
            "focus_topic": "System Design",
            "question_text": "Tell me about the architecture of your most challenging project.",
        },
        {
            "evaluation": {
                "scores": {
                    "technical_correctness": 8.0,
                    "conceptual_understanding": 8.0,
                    "clarity_of_explanation": 8.0,
                    "completeness": 8.0,
                    "smoothness_and_confidence": 8.0,
                },
                "strengths": ["Clear architecture breakdown"],
                "areas_of_improvement": ["Add latency numbers"],
                "delivery_feedback": "Steady explanation.",
                "improved_sample_answer": "We partitioned services cleanly around read/write paths.",
            },
            "next_question": None,
        },
        {
            "executive_summary": "Candidate completed all questions with solid architectural reasoning.",
            "top_strengths": ["Clear architecture breakdown"],
            "priority_gaps": ["Add concrete latency metrics"],
            "communication_and_confidence_summary": "Confident and structured.",
            "ethical_readiness_summary": "Strong ownership shown.",
            "preparation_recommendations": ["Share latency benchmarks early."],
        },
    ]
    created = client.post(
        "/api/interviews",
        json={"role": "Backend Developer", "difficulty": "intermediate", "mode": "coaching", "total_questions": 4},
    )
    assert created.status_code == 201
    interview_id = created.json()["interview"]["id"]
    proctor_res = client.post(
        f"/api/interviews/{interview_id}/proctor",
        json={
            "events": [
                {"turn_index": 0, "event_type": "fullscreen_exit", "severity": "high", "confidence": 1.0, "detail": "Exited fullscreen"},
                {"turn_index": 0, "event_type": "screen_overlay", "severity": "high", "confidence": 1.0, "detail": "Picture-in-Picture attempt"},
                {"turn_index": 0, "event_type": "no_face", "severity": "high", "confidence": 0.9, "detail": "Face removed from camera"},
                {"turn_index": 0, "event_type": "look_away", "severity": "medium", "confidence": 0.9, "detail": "Looked left"},
                {"turn_index": 0, "event_type": "look_away", "severity": "medium", "confidence": 0.9, "detail": "Looked right"},
                {"turn_index": 0, "event_type": "tab_switch", "severity": "high", "confidence": 1.0, "detail": "Switched browser tab"},
            ],
            "snapshot": {
                "frames_analyzed": 10,
                "on_screen_frames": 4,
                "look_away_events": 2,
                "no_face_events": 1,
                "tab_switches": 1,
                "fullscreen_exits": 1,
                "overlay_events": 1,
                "strike_count": 6,
                "caught_cheating": True,
                "violation_reason": "Caught cheating: exceeded 5 proctoring warnings",
            },
        },
    )
    assert proctor_res.status_code == 200
    assert proctor_res.json()["proctoring_summary"]["caught_cheating"] is False
    allowed_turn = client.post(
        f"/api/interviews/{interview_id}/turns",
        json={"answer_transcript": "We split ingestion and query services behind a message broker to scale cleanly.", "speech_metrics": sample_speech_metrics()},
    )
    assert allowed_turn.status_code == 200
    comp_res = client.post(f"/api/interviews/{interview_id}/complete")
    assert comp_res.status_code == 200
    report = comp_res.json()["final_report"]
    assert "SESSION PAUSED" not in report["executive_summary"]
    assert "cheating" not in report["executive_summary"].lower()
    assert report["integrity"]["caught_cheating"] is False
    assert report["integrity"]["termination_banner"] is None
    assert report["integrity"]["fullscreen_exits"] == 1
    assert report["integrity"]["overlay_events"] == 1
    assert any("unconfirmed" in item.lower() for item in report["integrity"]["flagged_findings"])
def test_t16_intrusion_snapshot_capture_stored_in_supabase_and_report_column(test_env):
    client, store, fake_groq, _ = test_env
    fake_groq.responses = [
        {
            "pillar": "resume",
            "difficulty": "intermediate",
            "focus_topic": "React State",
            "question_text": "How do you structure client state vs server state in Next.js?",
        },
        {
            "evaluation": {
                "scores": {
                    "technical_correctness": 7.5,
                    "conceptual_understanding": 7.5,
                    "clarity_of_explanation": 8.0,
                    "completeness": 7.5,
                    "smoothness_and_confidence": 8.0,
                },
                "strengths": ["Clear distinction"],
                "areas_of_improvement": ["Mention cache invalidation"],
                "delivery_feedback": "Clear explanation.",
                "improved_sample_answer": "Keep server cache synced via tags or query keys.",
            },
            "next_question": None,
        },
        {
            "executive_summary": "Solid explanation with one off-screen glance logged in review.",
            "top_strengths": ["Practical state split"],
            "priority_gaps": ["Deeper cache invalidation strategy"],
            "communication_and_confidence_summary": "Steady tone.",
            "ethical_readiness_summary": "No issues noted.",
            "preparation_recommendations": ["Keep answers concise.", "Stay focused on screen."],
        },
    ]
    created = client.post(
        "/api/interviews",
        json={"role": "Frontend Developer", "difficulty": "intermediate", "mode": "coaching", "total_questions": 3},
    )
    assert created.status_code == 201
    interview_id = created.json()["interview"]["id"]
    fake_jpg_b64 = base64.b64encode(b"\xff\xd8\xff\xe0MOCKJPEGDATA").decode("ascii")
    data_url = f"data:image/jpeg;base64,{fake_jpg_b64}"
    proctor_res = client.post(
        f"/api/interviews/{interview_id}/proctor",
        json={
            "events": [
                {
                    "turn_index": 0,
                    "event_type": "look_away",
                    "severity": "medium",
                    "confidence": 0.91,
                    "detail": "Eyes looked right away from screen",
                    "snapshot_data_url": data_url,
                    "metrics": {"pose_Rx": 0.04, "pose_Ry": 0.22, "pose_Rz": 0.0, "gaze_angle_x": 0.28, "gaze_angle_y": 0.0, "confidence": 0.91, "face_count": 1},
                }
            ],
            "snapshot": {
                "frames_analyzed": 15,
                "on_screen_frames": 12,
                "look_away_events": 1,
                "strike_count": 1,
            },
        },
    )
    assert proctor_res.status_code == 200
    assert proctor_res.json()["captures_saved"] == 1
    assert len(store.snapshot_uploads) == 1
    assert store.snapshot_uploads[0]["content_type"] == "image/jpeg"
    stored_interview = store.get_interview(interview_id)
    assert stored_interview is not None
    assert len(stored_interview["proctoring_captures"]) == 1
    expected_url = stored_interview["proctoring_captures"][0]["image_url"]
    assert expected_url.startswith("https://mock-supabase.local/")
    client.post(
        f"/api/interviews/{interview_id}/turns",
        json={
            "answer_transcript": "I separate async server cache using React Query from local UI toggle state in components.",
            "speech_metrics": sample_speech_metrics(),
            "proctoring_snapshot": {
                "frames_analyzed": 25,
                "on_screen_frames": 22,
                "look_away_events": 1,
                "strike_count": 1,
            },
        },
    )
    comp_res = client.post(f"/api/interviews/{interview_id}/complete")
    assert comp_res.status_code == 200
    integrity = comp_res.json()["final_report"]["integrity"]
    assert len(integrity["captures"]) == 1
    assert integrity["captures"][0]["image_url"] == expected_url
    assert integrity["timeline_events"][0]["snapshot_url"] == expected_url
    assert all("cheating" not in f.lower() for f in integrity["flagged_findings"])
    code = comp_res.json()["verified_report"]["verification_code"]
    pub_res = client.get(f"/api/reports/verify/{code}")
    assert pub_res.status_code == 200
    assert pub_res.json()["report"]["integrity"]["captures"][0]["image_url"] == expected_url
def test_t17_webp_snapshot_budget_caps_at_12_and_evicts_low_priority_captures(test_env):
    client, store, fake_groq, _ = test_env
    fake_groq.responses = [
        {
            "pillar": "resume",
            "difficulty": "intermediate",
            "focus_topic": "APIs",
            "question_text": "Tell me about an API bottleneck you solved.",
        },
        {
            "evaluation": {
                "scores": {
                    "technical_correctness": 7.5,
                    "conceptual_understanding": 7.5,
                    "clarity_of_explanation": 8.0,
                    "completeness": 7.5,
                    "smoothness_and_confidence": 8.0,
                },
                "strengths": ["Concrete example"],
                "areas_of_improvement": ["Share latency numbers"],
                "delivery_feedback": "Good clarity.",
                "improved_sample_answer": "Added Redis caching to cut p95 latency.",
            },
            "next_question": None,
        },
        {
            "executive_summary": "Answered concisely.",
            "top_strengths": ["Clear API explanation"],
            "priority_gaps": ["More benchmarks"],
            "communication_and_confidence_summary": "Steady pacing.",
            "ethical_readiness_summary": "Solid.",
            "preparation_recommendations": ["Cite p95 numbers.", "Keep eyes on screen."],
        },
    ]
    created = client.post(
        "/api/interviews",
        json={"role": "Backend Developer", "difficulty": "intermediate", "mode": "coaching", "total_questions": 3},
    )
    interview_id = created.json()["interview"]["id"]
    webp_b64 = base64.b64encode(b"RIFF\x18\x00\x00\x00WEBPVP8 ").decode("ascii")
    webp_url = f"data:image/webp;base64,{webp_b64}"
    batch_events = [
        {
            "turn_index": 0,
            "event_type": "look_away",
            "severity": "medium",
            "confidence": 0.9,
            "detail": f"Looked away #{i}",
            "snapshot_data_url": webp_url,
            "occurred_at": f"2026-11-29T10:00:{i:02d}Z",
        }
        for i in range(12)
    ]
    r1 = client.post(
        f"/api/interviews/{interview_id}/proctor",
        json={"events": batch_events, "snapshot": {"frames_analyzed": 50, "on_screen_frames": 30, "look_away_events": 12}},
    )
    assert r1.status_code == 200
    assert r1.json()["captures_saved"] == 12
    assert store.snapshot_uploads[0]["content_type"] == "image/webp"
    r2 = client.post(
        f"/api/interviews/{interview_id}/proctor",
        json={
            "events": [
                {
                    "turn_index": 0,
                    "event_type": "look_away",
                    "severity": "medium",
                    "confidence": 0.9,
                    "detail": "Extra low-priority glance after cap",
                    "snapshot_data_url": webp_url,
                    "occurred_at": "2026-11-29T10:01:00Z",
                },
                {
                    "turn_index": 0,
                    "event_type": "device_detected",
                    "severity": "high",
                    "confidence": 0.88,
                    "detail": "External device visible: cell phone",
                    "snapshot_data_url": webp_url,
                    "occurred_at": "2026-11-29T10:01:05Z",
                },
            ],
            "snapshot": {"frames_analyzed": 60, "on_screen_frames": 35, "look_away_events": 13, "device_detections": 1},
        },
    )
    assert r2.status_code == 200
    assert r2.json()["captures_saved"] == 1
    assert len(store.deleted_snapshots) == 1
    captures = store.get_interview(interview_id)["proctoring_captures"]
    assert len(captures) == 12
    assert any(c["event_type"] == "device_detected" for c in captures)
    client.post(
        f"/api/interviews/{interview_id}/turns",
        json={"answer_transcript": "We added read-through Redis caching and indexed composite keys.", "speech_metrics": sample_speech_metrics()},
    )
    comp = client.post(f"/api/interviews/{interview_id}/complete")
    assert comp.status_code == 200
    report_captures = comp.json()["final_report"]["integrity"]["captures"]
    assert len(report_captures) == 12
    assert any(c["event_type"] == "device_detected" for c in report_captures)
    r3 = client.post(
        f"/api/interviews/{interview_id}/proctor",
        json={
            "events": [
                {
                    "turn_index": 5,
                    "event_type": "look_away",
                    "severity": "medium",
                    "confidence": 0.9,
                    "detail": "Last question gaze shift",
                    "snapshot_data_url": webp_url,
                    "occurred_at": "2026-11-29T10:05:10Z",
                }
            ],
            "snapshot": {"frames_analyzed": 80, "on_screen_frames": 50, "look_away_events": 14},
        },
    )
    assert r3.status_code == 200
    assert r3.json()["captures_saved"] == 1
    assert any(c["turn_index"] == 5 for c in r3.json()["proctoring_summary"]["captures"])
    assert len(r3.json()["proctoring_summary"]["captures"]) == 12
def test_t18_first_free_interview_gate_then_user_groq_key_and_quota(test_env):
    client, _, fake_groq, _ = test_env
    fake_groq.responses = [
        {"pillar": "resume", "difficulty": "beginner", "focus_topic": "Intro", "question_text": "Tell me about your favorite web project."},
        {
            "evaluation": {
                "scores": {"technical_correctness": 8, "conceptual_understanding": 8, "clarity_of_explanation": 8, "completeness": 8, "smoothness_and_confidence": 8},
                "strengths": ["Clear structure"],
                "areas_of_improvement": ["Add metrics"],
                "delivery_feedback": "Confident.",
                "improved_sample_answer": "I built a FastAPI and React app with caching.",
            },
            "next_question": None,
        },
        {
            "executive_summary": "Strong first free session.",
            "top_strengths": ["Clear communication"],
            "priority_gaps": ["Deeper edge cases"],
            "communication_and_confidence_summary": "Steady pacing.",
            "ethical_readiness_summary": "Accountable.",
            "preparation_recommendations": ["Practice system design.", "Quantify metrics."],
        },
        {"pillar": "domain", "difficulty": "intermediate", "focus_topic": "Caching", "question_text": "How does stale-while-revalidate work?"},
        {
            "evaluation": {
                "scores": {"technical_correctness": 8.5, "conceptual_understanding": 8.5, "clarity_of_explanation": 8.0, "completeness": 8.0, "smoothness_and_confidence": 8.5},
                "strengths": ["Accurate HTTP cache semantics"],
                "areas_of_improvement": ["Cover CDN invalidation"],
                "delivery_feedback": "Crisp.",
                "improved_sample_answer": "Serve cached response while revalidating asynchronously.",
            },
            "next_question": None,
        },
        {
            "executive_summary": "Unlocked unlimited session with user Groq key.",
            "top_strengths": ["Strong caching depth"],
            "priority_gaps": ["CDN edge eviction"],
            "communication_and_confidence_summary": "Clear.",
            "ethical_readiness_summary": "Solid.",
            "preparation_recommendations": ["Review CDN invalidation.", "Summarize trade-offs first."],
        },
    ]
    first = client.post("/api/interviews", json={"role": "Frontend Developer", "difficulty": "beginner", "total_questions": 3})
    assert first.status_code == 201
    iid1 = first.json()["interview"]["id"]
    dup = client.post("/api/interviews", json={"role": "Frontend Developer", "difficulty": "beginner", "total_questions": 3})
    assert dup.status_code == 402
    client.post(f"/api/interviews/{iid1}/turns", json={"answer_transcript": "I built an analytics dashboard with Next.js and FastAPI caching.", "speech_metrics": sample_speech_metrics()})
    done1 = client.post(f"/api/interviews/{iid1}/complete")
    assert done1.status_code == 200
    prof_before = client.get("/api/profile").json()["user"]
    assert prof_before["free_interview_used"] is True
    assert prof_before["has_groq_key"] is False
    blocked = client.post("/api/interviews", json={"role": "Frontend Developer", "difficulty": "intermediate", "total_questions": 3})
    assert blocked.status_code == 402
    user_key = "gsk_DomiStudentTestKey9876543210ABC"
    saved_key = client.put("/api/profile/groq-key", json={"api_key": user_key})
    assert saved_key.status_code == 200
    saved_user = saved_key.json()["user"]
    assert saved_user["has_groq_key"] is True
    assert "groq_api_key_encrypted" not in saved_user
    assert saved_user["groq_key_preview"].startswith("gsk_Domi")
    assert saved_user["groq_quota"]["requests_limit"] == 14400
    revealed = client.get("/api/profile/groq-key/reveal")
    assert revealed.status_code == 200
    assert revealed.json()["api_key"] == user_key
    second = client.post("/api/interviews", json={"role": "Frontend Developer", "difficulty": "intermediate", "total_questions": 3})
    assert second.status_code == 201
    iid2 = second.json()["interview"]["id"]
    t2 = client.post(f"/api/interviews/{iid2}/turns", json={"answer_transcript": "Stale-while-revalidate returns cached content fast and refreshes in the background.", "speech_metrics": sample_speech_metrics()})
    assert t2.status_code == 200
    done2 = client.post(f"/api/interviews/{iid2}/complete")
    assert done2.status_code == 200
    assert fake_groq.used_api_keys == [user_key, user_key, user_key]
    refreshed = client.post("/api/profile/groq-key/refresh-quota")
    assert refreshed.status_code == 200
    quota = refreshed.json()["user"]["groq_quota"]
    assert quota["total_requests"] >= 4
    assert quota["total_tokens"] > 500
    assert quota["requests_remaining"] == 14390
    removed = client.delete("/api/profile/groq-key")
    assert removed.status_code == 200
    assert removed.json()["user"]["has_groq_key"] is False
    blocked_again = client.post("/api/interviews", json={"role": "Frontend Developer", "difficulty": "intermediate", "total_questions": 3})
    assert blocked_again.status_code == 402
def test_t19_invalid_groq_key_rejected_and_not_persisted(test_env):
    client, store, _, _ = test_env
    bad_fmt = client.put("/api/profile/groq-key", json={"api_key": "not_a_groq_key_at_all_12345"})
    assert bad_fmt.status_code == 422
    rejected = client.put("/api/profile/groq-key", json={"api_key": "gsk_invalid_test_key_should_fail_400"})
    assert rejected.status_code == 400
    prof = client.get("/api/profile").json()["user"]
    assert prof["has_groq_key"] is False
    assert all(not u.get("groq_api_key_encrypted") for u in store.users.values())
@pytest.mark.asyncio
async def test_t20_groq_with_raw_response_async_parse_extracts_headers_and_usage():
    class FakeRawResp:
        headers = {
            "x-ratelimit-limit-requests": "14400",
            "x-ratelimit-remaining-requests": "14397",
            "x-ratelimit-limit-tokens": "6000",
            "x-ratelimit-remaining-tokens": "5700",
        }
        async def parse(self):
            msg = SimpleNamespace(content='{"pillar":"resume","difficulty":"beginner","focus_topic":"Intro","question_text":"Tell me about your favorite project."}')
            choice = SimpleNamespace(message=msg)
            usage = SimpleNamespace(prompt_tokens=110, completion_tokens=45, total_tokens=155)
            return SimpleNamespace(choices=[choice], usage=usage)
    class FakeWithRaw:
        async def create(self, **kwargs):
            return FakeRawResp()
    class FakeCompletions:
        with_raw_response = FakeWithRaw()
        async def create(self, **kwargs):
            raise AssertionError("Expected with_raw_response path to run")
    fake_client = SimpleNamespace(chat=SimpleNamespace(completions=FakeCompletions()))
    service = GroqService(api_key="dummy", client=fake_client)
    res = await service.complete_json([{"role": "user", "content": "hi"}])
    assert res["pillar"] == "resume"
    assert service.last_usage_meta is not None
    assert service.last_usage_meta["total_tokens"] == 155
    assert service.last_usage_meta["requests_remaining"] == 14397
def test_t21_enterprise_onboarding_groq_gate_and_single_attempt_invite_link(test_env):
    client, _, fake_groq, _ = test_env
    fake_groq.responses = [
        {
            "pillar": "resume",
            "difficulty": "intermediate",
            "focus_topic": "Distributed Systems",
            "question_text": "Walk me through how you handle idempotent retries in payment webhooks.",
        },
        {
            "evaluation": {
                "scores": {
                    "technical_correctness": 8.5,
                    "conceptual_understanding": 8.0,
                    "clarity_of_explanation": 8.5,
                    "completeness": 8.0,
                    "smoothness_and_confidence": 8.5,
                },
                "strengths": ["Idempotency key design"],
                "areas_of_improvement": ["Mention dead-letter alerting"],
                "delivery_feedback": "Structured and clear.",
                "improved_sample_answer": "Persist unique webhook IDs inside a DB transaction before applying credits.",
            },
            "next_question": None,
        },
        {
            "executive_summary": "Strong backend systems depth and clear communication.",
            "top_strengths": ["Transactional idempotency"],
            "priority_gaps": ["Dead-letter observability"],
            "communication_and_confidence_summary": "Concise.",
            "ethical_readiness_summary": "Balanced judgment.",
            "preparation_recommendations": ["Add webhook replay metrics."],
        },
    ]
    acct = client.put("/api/profile/account-type", json={"account_type": "enterprise"})
    assert acct.status_code == 200
    assert acct.json()["user"]["account_type"] == "enterprise"
    ent_prof = client.put(
        "/api/enterprise/profile",
        json={
            "full_name": "Rhea Kapoor",
            "company_name": "Acme Robotics",
            "company_logo_url": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
            "company_website": "https://acmerobotics.example.com",
            "company_industry": "AI & Data Engineering",
            "company_size": "51-200",
            "company_description": "Autonomous robotics stack.",
            "enterprise_onboarding_completed": True,
        },
    )
    assert ent_prof.status_code == 200
    assert ent_prof.json()["user"]["company_name"] == "Acme Robotics"
    locked = client.post(
        "/api/enterprise/invites",
        json={
            "candidate_name": "Priya Nair",
            "candidate_email": "priya@example.com",
            "role": "Backend Engineer",
            "difficulty": "intermediate",
            "total_questions": 4,
            "scheduled_at_ist": "2026-11-30T15:30",
            "max_attempts": 1,
        },
    )
    assert locked.status_code == 402
    ent_key = "gsk_AcmeEnterpriseLiveKey1234567890XYZ"
    saved_key = client.put("/api/profile/groq-key", json={"api_key": ent_key})
    assert saved_key.status_code == 200
    created = client.post(
        "/api/enterprise/invites",
        json={
            "candidate_name": "Priya Nair",
            "candidate_email": "priya@example.com",
            "role": "Backend Engineer",
            "difficulty": "intermediate",
            "total_questions": 4,
            "scheduled_at_ist": "2026-11-30T15:30",
            "enforce_schedule": False,
            "max_attempts": 1,
            "notes": "Platform round 1",
        },
    )
    assert created.status_code == 201
    invite_meta = created.json()["invite"]
    token = invite_meta["invite_token"]
    assert invite_meta["max_attempts"] == 1
    assert invite_meta["attempts_remaining"] == 1
    assert "IST" in invite_meta["scheduled_at_ist_label"]
    orig_override = app.dependency_overrides.pop(get_current_user, None)
    try:
        anon_client = TestClient(app)
        pub = anon_client.get(f"/api/public/invites/{token}")
        assert pub.status_code == 200
        pub_json = pub.json()
        assert pub_json["company"]["company_name"] == "Acme Robotics"
        assert pub_json["can_attempt"] is True
        assert pub_json["attempts_remaining"] == 1
        missing_resume = anon_client.post(f"/api/public/invites/{token}/start", json={"resume_json": {}})
        assert missing_resume.status_code == 400
        started = anon_client.post(f"/api/public/invites/{token}/start", json={"resume_json": {"skills": ["Python", "PostgreSQL"], "summary": "Backend engineer experienced with idempotent distributed payment webhooks."}})
        assert started.status_code == 201
        interview_id = started.json()["interview"]["id"]
        webp_b64 = base64.b64encode(b"RIFF\x18\x00\x00\x00WEBPVP8 ").decode("ascii")
        proc = anon_client.post(
            f"/api/public/invites/{token}/attempts/{interview_id}/proctor",
            json={
                "events": [
                    {
                        "turn_index": 0,
                        "event_type": "look_away",
                        "severity": "medium",
                        "confidence": 0.89,
                        "detail": "Eyes looked left away from screen",
                        "snapshot_data_url": f"data:image/webp;base64,{webp_b64}",
                    }
                ],
                "snapshot": {"frames_analyzed": 12, "on_screen_frames": 9, "look_away_events": 1},
            },
        )
        assert proc.status_code == 200
        assert proc.json()["captures_saved"] == 1
        turn = anon_client.post(
            f"/api/public/invites/{token}/attempts/{interview_id}/turns",
            json={"answer_transcript": "We enforce unique idempotency keys in PostgreSQL transactions before processing payments.", "speech_metrics": sample_speech_metrics()},
        )
        assert turn.status_code == 200
        done = anon_client.post(f"/api/public/invites/{token}/attempts/{interview_id}/complete")
        assert done.status_code == 200
        assert done.json()["verified_report"]["candidate_name"] == "Priya Nair"
        assert fake_groq.used_api_keys == [ent_key, ent_key, ent_key]
        reopened = anon_client.get(f"/api/public/invites/{token}")
        assert reopened.status_code == 200
        reopened_json = reopened.json()
        assert reopened_json["attempts_used"] == 1
        assert reopened_json["attempts_remaining"] == 0
        assert reopened_json["can_attempt"] is False
        assert len(reopened_json["completed_attempts"]) == 1
        assert reopened_json["completed_attempts"][0]["final_report"]["integrity"]["captures"][0]["event_type"] == "look_away"
        blocked_retry = anon_client.post(f"/api/public/invites/{token}/start", json={"resume_json": {}})
        assert blocked_retry.status_code == 409
    finally:
        if orig_override is not None:
            app.dependency_overrides[get_current_user] = orig_override
    ent_detail = client.get(f"/api/enterprise/invites/{invite_meta['id']}")
    assert ent_detail.status_code == 200
    ent_attempts = ent_detail.json()["invite"]["attempts"]
    assert len(ent_attempts) == 1
    assert len(ent_attempts[0]["captures"]) == 1
    assert "IST" in ent_attempts[0]["completed_at_ist"]
def test_t22_enterprise_two_attempt_invite_and_ist_schedule_lock(test_env):
    client, _, fake_groq, _ = test_env
    fake_groq.responses = [
        {"pillar": "resume", "difficulty": "intermediate", "focus_topic": "API", "question_text": "Explain rate limiting algorithms."},
        {"evaluation": {"scores": {"technical_correctness": 7.5, "conceptual_understanding": 7.5, "clarity_of_explanation": 7.5, "completeness": 7.5, "smoothness_and_confidence": 7.5}, "strengths": ["Clear"], "areas_of_improvement": ["Compare distributed stores"], "delivery_feedback": "Good.", "improved_sample_answer": "Use token bucket backed by Redis Lua scripts."}, "next_question": None},
        {"executive_summary": "Attempt 1 summary.", "top_strengths": ["Clear baseline"], "priority_gaps": ["Redis atomic scripting"], "communication_and_confidence_summary": "Steady.", "ethical_readiness_summary": "Solid.", "preparation_recommendations": ["Discuss Redis Lua scripts."]},
        {"pillar": "resume", "difficulty": "intermediate", "focus_topic": "API", "question_text": "How would you shard a rate limiter across regions?"},
        {"evaluation": {"scores": {"technical_correctness": 9.0, "conceptual_understanding": 9.0, "clarity_of_explanation": 9.0, "completeness": 8.5, "smoothness_and_confidence": 9.0}, "strengths": ["Regional Redis design"], "areas_of_improvement": ["Mention clock skew"], "delivery_feedback": "Crisp.", "improved_sample_answer": "Use regional Redis clusters with asynchronous global quota sync."}, "next_question": None},
        {"executive_summary": "Attempt 2 improved significantly.", "top_strengths": ["Multi-region design"], "priority_gaps": ["Clock skew details"], "communication_and_confidence_summary": "Strong.", "ethical_readiness_summary": "Solid.", "preparation_recommendations": ["Cover clock drift."]},
    ]
    client.put("/api/profile/account-type", json={"account_type": "enterprise"})
    client.put(
        "/api/enterprise/profile",
        json={"company_name": "VectorLabs", "enterprise_onboarding_completed": True},
    )
    client.put("/api/profile/groq-key", json={"api_key": "gsk_VectorLabsKey1234567890ABCD"})
    locked_sched = client.post(
        "/api/enterprise/invites",
        json={
            "candidate_name": "Future Candidate",
            "role": "Backend Developer",
            "difficulty": "intermediate",
            "total_questions": 4,
            "scheduled_at_ist": "2099-01-01T14:00",
            "enforce_schedule": True,
            "max_attempts": 2,
        },
    )
    assert locked_sched.status_code == 201
    fut_token = locked_sched.json()["invite"]["invite_token"]
    two_try = client.post(
        "/api/enterprise/invites",
        json={
            "candidate_name": "Kabir Mehta",
            "role": "Backend Developer",
            "difficulty": "intermediate",
            "total_questions": 4,
            "scheduled_at_ist": "2026-11-30T10:00",
            "enforce_schedule": False,
            "max_attempts": 2,
        },
    )
    assert two_try.status_code == 201
    token = two_try.json()["invite"]["invite_token"]
    orig_override = app.dependency_overrides.pop(get_current_user, None)
    try:
        anon_client = TestClient(app)
        fut_view = anon_client.get(f"/api/public/invites/{fut_token}")
        assert fut_view.status_code == 200
        assert fut_view.json()["schedule_locked"] is True
        assert anon_client.post(f"/api/public/invites/{fut_token}/start", json={"resume_json": {"skills": ["Go", "Redis"]}}).status_code == 403
        sample_resume = {"skills": ["Python", "Redis", "FastAPI"], "summary": "Backend developer specializing in high-throughput distributed systems."}
        s1 = anon_client.post(f"/api/public/invites/{token}/start", json={"resume_json": sample_resume})
        assert s1.status_code == 201
        id1 = s1.json()["interview"]["id"]
        anon_client.post(f"/api/public/invites/{token}/attempts/{id1}/turns", json={"answer_transcript": "Token bucket controls burst traffic using a bucket refilled at a steady rate.", "speech_metrics": sample_speech_metrics()})
        c1 = anon_client.post(f"/api/public/invites/{token}/attempts/{id1}/complete")
        assert c1.status_code == 200
        after1 = anon_client.get(f"/api/public/invites/{token}").json()
        assert after1["attempts_used"] == 1
        assert after1["attempts_remaining"] == 1
        assert after1["can_attempt"] is True
        assert len(after1["completed_attempts"]) == 1
        s2 = anon_client.post(f"/api/public/invites/{token}/start", json={"resume_json": sample_resume})
        assert s2.status_code == 201
        id2 = s2.json()["interview"]["id"]
        assert id2 != id1
        anon_client.post(f"/api/public/invites/{token}/attempts/{id2}/turns", json={"answer_transcript": "Regional Redis shards with periodic gossip quota sync keep latency local.", "speech_metrics": sample_speech_metrics()})
        c2 = anon_client.post(f"/api/public/invites/{token}/attempts/{id2}/complete")
        assert c2.status_code == 200
        after2 = anon_client.get(f"/api/public/invites/{token}").json()
        assert after2["attempts_used"] == 2
        assert after2["attempts_remaining"] == 0
        assert after2["can_attempt"] is False
        assert len(after2["completed_attempts"]) == 2
        assert anon_client.post(f"/api/public/invites/{token}/start", json={"resume_json": {}}).status_code == 409
    finally:
        if orig_override is not None:
            app.dependency_overrides[get_current_user] = orig_override
