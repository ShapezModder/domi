import uuid
from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any, Optional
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
        return [i for i in self.interviews.values() if i["user_id"] == user_id][:limit]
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
class FakeGroqService(GroqService):
    def __init__(self, responses: Optional[list[dict[str, Any]]] = None) -> None:
        super().__init__(api_key="test-key")
        self.responses = list(responses or [])
        self.calls: list[list[dict[str, str]]] = []
    async def complete_json(
        self,
        messages: list[dict[str, str]],
        temperature: float = 0.35,
        max_tokens: int = 1200,
    ) -> dict[str, Any]:
        self.calls.append(messages)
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
