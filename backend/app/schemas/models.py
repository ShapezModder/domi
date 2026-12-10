import re
from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator
DifficultyLevel = Literal["beginner", "intermediate", "advanced"]
InterviewMode = Literal["coaching", "exam"]
AccountType = Literal["candidate", "enterprise"]
QuestionPillar = Literal["resume", "domain", "teamwork", "situational_ethics"]
ProctorEventType = Literal[
    "look_away",
    "head_turn",
    "device_detected",
    "multiple_faces",
    "no_face",
    "tab_switch",
    "clipboard_paste",
    "fullscreen_exit",
    "screen_overlay",
]
ProctorSeverity = Literal["low", "medium", "high"]
ALLOWED_ROLES = [
    "Frontend Developer",
    "Backend Developer",
    "Full Stack Developer",
    "Data / ML Engineer",
    "DevOps / Cloud Engineer",
    "Mobile Developer",
    "Software Engineer (General)",
]
class SocialLink(BaseModel):
    label: str = Field(min_length=1, max_length=40)
    url: str = Field(min_length=8, max_length=300)
    @field_validator("label")
    @classmethod
    def clean_label(cls, value: str) -> str:
        return value.strip()
    @field_validator("url")
    @classmethod
    def validate_url(cls, value: str) -> str:
        cleaned = value.strip()
        if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
            raise ValueError("Social link URL must start with http:// or https://")
        return cleaned
class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    username: Optional[str] = Field(default=None, min_length=3, max_length=40)
    phone: str = Field(default="", max_length=32)
    institution: str = Field(default="", max_length=160)
    degree: str = Field(default="", max_length=120)
    graduation_year: Optional[int] = Field(default=None, ge=1990, le=2035)
    preferred_roles: list[str] = Field(default_factory=list, max_length=8)
    experience_level: DifficultyLevel = "beginner"
    bio: str = Field(default="", max_length=600)
    avatar_url: str = Field(default="", max_length=150000)
    social_links: list[SocialLink] = Field(default_factory=list, max_length=8)
    onboarding_completed: Optional[bool] = None
    @field_validator("full_name", "phone", "institution", "degree", "bio")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()
    @field_validator("username")
    @classmethod
    def normalize_username(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = re.sub(r"[^a-z0-9-]+", "-", value.strip().lower()).strip("-")
        if len(cleaned) < 3:
            raise ValueError("Username must be at least 3 alphanumeric characters")
        return cleaned
class GroqKeyUpdateRequest(BaseModel):
    api_key: str = Field(min_length=20, max_length=200)
    @field_validator("api_key")
    @classmethod
    def clean_api_key(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned.startswith("gsk_"):
            raise ValueError("Groq API key must start with gsk_")
        return cleaned
class AccountTypeUpdateRequest(BaseModel):
    account_type: AccountType
class EnterpriseProfileUpdateRequest(BaseModel):
    full_name: str = Field(default="", max_length=120)
    phone: str = Field(default="", max_length=32)
    company_name: str = Field(min_length=2, max_length=140)
    company_logo_url: str = Field(default="", max_length=200000)
    company_website: str = Field(default="", max_length=240)
    company_industry: str = Field(default="", max_length=120)
    company_size: str = Field(default="", max_length=60)
    company_description: str = Field(default="", max_length=600)
    enterprise_onboarding_completed: Optional[bool] = None
    @field_validator("full_name", "phone", "company_name", "company_website", "company_industry", "company_size", "company_description")
    @classmethod
    def strip_enterprise_text(cls, value: str) -> str:
        return value.strip()
class ContextSection(BaseModel):
    heading: str = Field(default="", max_length=300)
    content: str = Field(default="", max_length=20000)
    key_points: list[str] = Field(default_factory=list, max_length=50)


class SessionContextJSON(BaseModel):
    title: str = Field(default="", max_length=300)
    source_files: list[str] = Field(default_factory=list, max_length=25)
    summary: str = Field(default="", max_length=4000)
    sections: list[ContextSection] = Field(default_factory=list, max_length=100)
    key_terms: list[str] = Field(default_factory=list, max_length=80)
    raw_excerpt: str = Field(default="", max_length=50000)


class EnterpriseTemplateCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=140)
    domain: str = Field(default="", max_length=140)
    role: str = Field(default="", max_length=140)
    difficulty: DifficultyLevel = "intermediate"
    interests: list[str] = Field(default_factory=list, max_length=12)
    total_questions: int = Field(default=6, ge=3, le=12)
    max_attempts: int = Field(default=1, ge=1, le=2)
    session_prompt: str = Field(default="", max_length=10000)
    context_json: Optional[SessionContextJSON] = None
    context_file_names: list[str] = Field(default_factory=list, max_length=25)
    evaluate_candidate: bool = True
    notes: str = Field(default="", max_length=2000)

    @field_validator("name", "domain", "role", "session_prompt", "notes")
    @classmethod
    def strip_template_text(cls, value: str) -> str:
        return value.strip()


class EnterpriseTemplateUpdateRequest(EnterpriseTemplateCreateRequest):
    pass


class EnterpriseInviteCreateRequest(BaseModel):
    candidate_name: str = Field(min_length=2, max_length=120)
    candidate_email: str = Field(default="", max_length=160)
    role: str = Field(min_length=2, max_length=140)
    domain: str = Field(default="", max_length=140)
    template_id: Optional[str] = Field(default=None, max_length=64)
    difficulty: DifficultyLevel = "intermediate"
    interests: list[str] = Field(default_factory=list, max_length=12)
    total_questions: int = Field(default=6, ge=3, le=12)
    scheduled_at_ist: str = Field(min_length=10, max_length=64)
    enforce_schedule: bool = False
    max_attempts: int = Field(default=1, ge=1, le=2)
    session_prompt: str = Field(default="", max_length=10000)
    context_json: Optional[SessionContextJSON] = None
    context_file_names: list[str] = Field(default_factory=list, max_length=25)
    evaluate_candidate: bool = True
    notes: str = Field(default="", max_length=2000)

    @field_validator("candidate_name", "candidate_email", "role", "domain", "scheduled_at_ist", "session_prompt", "notes")
    @classmethod
    def strip_invite_text(cls, value: str) -> str:
        return value.strip()


class BatchCandidateEntry(BaseModel):
    candidate_name: str = Field(min_length=2, max_length=120)
    candidate_email: str = Field(default="", max_length=160)

    @field_validator("candidate_name", "candidate_email")
    @classmethod
    def strip_entry(cls, value: str) -> str:
        return value.strip()


class EnterpriseBatchInviteCreateRequest(BaseModel):
    template_id: str = Field(min_length=2, max_length=64)
    candidates: list[BatchCandidateEntry] = Field(min_length=1, max_length=50)
    scheduled_at_ist: str = Field(min_length=10, max_length=64)
    enforce_schedule: bool = False
    notes: str = Field(default="", max_length=600)

    @field_validator("scheduled_at_ist", "notes")
    @classmethod
    def strip_batch_text(cls, value: str) -> str:
        return value.strip()
class ResumeProject(BaseModel):
    name: str = Field(default="", max_length=120)
    tech: list[str] = Field(default_factory=list, max_length=12)
    highlights: str = Field(default="", max_length=400)
class ResumeExperience(BaseModel):
    role: str = Field(default="", max_length=120)
    org: str = Field(default="", max_length=120)
    highlights: str = Field(default="", max_length=400)
class ResumeJSON(BaseModel):
    summary: str = Field(default="", max_length=500)
    skills: list[str] = Field(default_factory=list, max_length=30)
    projects: list[ResumeProject] = Field(default_factory=list, max_length=8)
    experience: list[ResumeExperience] = Field(default_factory=list, max_length=6)
    interests_and_hobbies: list[str] = Field(default_factory=list, max_length=15)
    education: str = Field(default="", max_length=200)
class PublicInviteStartRequest(BaseModel):
    resume_json: ResumeJSON = Field(default_factory=ResumeJSON)
class ResumeNormalizeRequest(BaseModel):
    raw_text: str = Field(min_length=30, max_length=12000)
    ocr_engine: str = Field(default="ocria-nano-1", max_length=64)
class SpeechMetrics(BaseModel):
    duration_seconds: float = Field(ge=0.0, le=1800.0)
    speaking_seconds: float = Field(ge=0.0, le=1800.0)
    word_count: int = Field(ge=0, le=3000)
    words_per_minute: float = Field(ge=0.0, le=400.0)
    short_pauses_800ms_to_2000ms: int = Field(default=0, ge=0, le=200)
    long_pauses_over_2000ms: int = Field(default=0, ge=0, le=200)
    filler_word_count: int = Field(default=0, ge=0, le=300)
    filler_words_detected: list[str] = Field(default_factory=list, max_length=20)
    stutter_or_repetition_count: int = Field(default=0, ge=0, le=200)
    stutter_examples: list[str] = Field(default_factory=list, max_length=10)
    volume_stability_score: float = Field(default=0.8, ge=0.0, le=1.0)
    input_mode: Literal["voice", "text"] = "voice"
class OpenFaceFrameMetrics(BaseModel):
    pose_Rx: float = 0.0
    pose_Ry: float = 0.0
    pose_Rz: float = 0.0
    gaze_angle_x: float = 0.0
    gaze_angle_y: float = 0.0
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    face_count: int = Field(default=1, ge=0, le=10)
    detected_label: str = Field(default="", max_length=64)
class ProctorEventItem(BaseModel):
    turn_index: int = Field(default=0, ge=0, le=20)
    event_type: ProctorEventType
    severity: ProctorSeverity = "low"
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    detail: str = Field(default="", max_length=240)
    metrics: OpenFaceFrameMetrics = Field(default_factory=OpenFaceFrameMetrics)
    snapshot_data_url: Optional[str] = Field(default=None, max_length=160000)
    snapshot_url: Optional[str] = Field(default=None, max_length=1000)
    occurred_at: Optional[str] = Field(default=None, max_length=64)
class ProctorSnapshot(BaseModel):
    frames_analyzed: int = Field(default=0, ge=0, le=100000)
    on_screen_frames: int = Field(default=0, ge=0, le=100000)
    look_away_events: int = Field(default=0, ge=0, le=10000)
    head_turn_events: int = Field(default=0, ge=0, le=10000)
    device_detections: int = Field(default=0, ge=0, le=1000)
    multi_face_events: int = Field(default=0, ge=0, le=1000)
    no_face_events: int = Field(default=0, ge=0, le=1000)
    tab_switches: int = Field(default=0, ge=0, le=1000)
    clipboard_pastes: int = Field(default=0, ge=0, le=1000)
    fullscreen_exits: int = Field(default=0, ge=0, le=1000)
    overlay_events: int = Field(default=0, ge=0, le=1000)
    strike_count: int = Field(default=0, ge=0, le=1000)
    caught_cheating: bool = False
    violation_reason: str = Field(default="", max_length=300)
    max_yaw_deg: float = Field(default=0.0, ge=0.0, le=180.0)
    max_pitch_deg: float = Field(default=0.0, ge=0.0, le=180.0)
    detected_devices: list[str] = Field(default_factory=list, max_length=12)
class ProctorTelemetryRequest(BaseModel):
    events: list[ProctorEventItem] = Field(default_factory=list, max_length=60)
    snapshot: ProctorSnapshot = Field(default_factory=ProctorSnapshot)
class ResponseAuthenticity(BaseModel):
    human_likelihood: float = Field(ge=0.0, le=100.0)
    ai_likelihood: float = Field(ge=0.0, le=100.0)
    classification: Literal["human", "mixed", "likely_ai"] = "human"
    plagiarism_score: float = Field(default=0.0, ge=0.0, le=100.0)
    matched_source: Optional[str] = Field(default=None, max_length=160)
    flagged_reasons: list[str] = Field(default_factory=list, max_length=8)
class IntegrityTimelineEvent(BaseModel):
    turn_index: int = 0
    event_type: str
    severity: str
    detail: str
    occurred_at: str
    snapshot_url: Optional[str] = None
class ProctorCaptureItem(BaseModel):
    turn_index: int = 0
    event_type: str = "look_away"
    detail: str = ""
    image_url: str = ""
    occurred_at: str = ""
class IntegrityReportSummary(BaseModel):
    integrity_score: float = Field(default=100.0, ge=0.0, le=100.0)
    status: Literal["clean", "attention_needed", "flagged"] = "clean"
    tracking_engine: str = "Browser Vision & Gaze Alignment Analysis"
    eye_contact_percent: float = Field(default=100.0, ge=0.0, le=100.0)
    look_away_count: int = 0
    head_turn_count: int = 0
    device_detections: int = 0
    detected_devices: list[str] = Field(default_factory=list)
    multiple_faces_count: int = 0
    no_face_count: int = 0
    tab_switches: int = 0
    clipboard_pastes: int = 0
    fullscreen_exits: int = 0
    overlay_events: int = 0
    strike_count: int = 0
    caught_cheating: bool = False
    termination_banner: Optional[str] = None
    human_authenticity_percent: float = Field(default=100.0, ge=0.0, le=100.0)
    ai_response_classification: Literal["human", "mixed", "likely_ai"] = "human"
    plagiarism_score: float = Field(default=0.0, ge=0.0, le=100.0)
    flagged_findings: list[str] = Field(default_factory=list)
    timeline_events: list[IntegrityTimelineEvent] = Field(default_factory=list)
    captures: list[ProctorCaptureItem] = Field(default_factory=list)
class InterviewCreateRequest(BaseModel):
    role: str = Field(min_length=2, max_length=80)
    difficulty: DifficultyLevel = "intermediate"
    interests: list[str] = Field(default_factory=list, max_length=8)
    mode: InterviewMode = "coaching"
    total_questions: int = Field(default=6, ge=3, le=12)
    resume_json: ResumeJSON = Field(default_factory=ResumeJSON)
    @field_validator("role")
    @classmethod
    def validate_role(cls, value: str) -> str:
        cleaned = value.strip()
        if cleaned not in ALLOWED_ROLES:
            raise ValueError(f"Unsupported role. Choose from: {', '.join(ALLOWED_ROLES)}")
        return cleaned
class TurnSubmitRequest(BaseModel):
    answer_transcript: str = Field(min_length=10, max_length=8000)
    speech_metrics: SpeechMetrics
    proctoring_snapshot: Optional[ProctorSnapshot] = None
    @field_validator("answer_transcript")
    @classmethod
    def clean_transcript(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 10:
            raise ValueError("Answer must be at least 10 characters long")
        return cleaned
class EvaluationScores(BaseModel):
    technical_correctness: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    conceptual_understanding: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    clarity_of_explanation: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    completeness: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    smoothness_and_confidence: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    ethical_correctness: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    overall_score: Optional[float] = Field(default=None, ge=0.0, le=10.0)
class EvaluationResult(BaseModel):
    evaluation_enabled: bool = True
    scores: Optional[EvaluationScores] = None
    strengths: list[str] = Field(default_factory=list, max_length=5)
    areas_of_improvement: list[str] = Field(default_factory=list, max_length=5)
    delivery_feedback: str = Field(default="", max_length=600)
    ethical_assessment: Optional[str] = Field(default=None, max_length=600)
    improved_sample_answer: str = Field(min_length=10, max_length=2500)
    authenticity: Optional[ResponseAuthenticity] = None
class GeneratedQuestion(BaseModel):
    pillar: QuestionPillar
    difficulty: DifficultyLevel
    focus_topic: str = Field(min_length=2, max_length=120)
    question_text: str = Field(min_length=12, max_length=1000)
class FinalReport(BaseModel):
    evaluation_enabled: bool = True
    overall_score: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    dimension_averages: dict[str, float] = Field(default_factory=dict)
    executive_summary: str = Field(min_length=10, max_length=1500)
    top_strengths: list[str] = Field(default_factory=list, max_length=5)
    priority_gaps: list[str] = Field(default_factory=list, max_length=5)
    communication_and_confidence_summary: str = Field(default="", max_length=800)
    ethical_readiness_summary: str = Field(default="", max_length=800)
    preparation_recommendations: list[str] = Field(default_factory=list, max_length=6)
    integrity: Optional[IntegrityReportSummary] = None
