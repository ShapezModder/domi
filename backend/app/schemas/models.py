import re
from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator
DifficultyLevel = Literal["beginner", "intermediate", "advanced"]
InterviewMode = Literal["coaching", "exam"]
QuestionPillar = Literal["resume", "domain", "teamwork", "situational_ethics"]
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
    @field_validator("answer_transcript")
    @classmethod
    def clean_transcript(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 10:
            raise ValueError("Answer must be at least 10 characters long")
        return cleaned
class EvaluationScores(BaseModel):
    technical_correctness: float = Field(ge=0.0, le=10.0)
    conceptual_understanding: float = Field(ge=0.0, le=10.0)
    clarity_of_explanation: float = Field(ge=0.0, le=10.0)
    completeness: float = Field(ge=0.0, le=10.0)
    smoothness_and_confidence: float = Field(ge=0.0, le=10.0)
    ethical_correctness: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    overall_score: float = Field(ge=0.0, le=10.0)
class EvaluationResult(BaseModel):
    scores: EvaluationScores
    strengths: list[str] = Field(min_length=1, max_length=5)
    areas_of_improvement: list[str] = Field(min_length=1, max_length=5)
    delivery_feedback: str = Field(min_length=5, max_length=600)
    ethical_assessment: Optional[str] = Field(default=None, max_length=600)
    improved_sample_answer: str = Field(min_length=10, max_length=2500)
class GeneratedQuestion(BaseModel):
    pillar: QuestionPillar
    difficulty: DifficultyLevel
    focus_topic: str = Field(min_length=2, max_length=120)
    question_text: str = Field(min_length=12, max_length=1000)
class FinalReport(BaseModel):
    overall_score: float = Field(ge=0.0, le=10.0)
    dimension_averages: dict[str, float]
    executive_summary: str = Field(min_length=20, max_length=1500)
    top_strengths: list[str] = Field(min_length=1, max_length=5)
    priority_gaps: list[str] = Field(min_length=1, max_length=5)
    communication_and_confidence_summary: str = Field(min_length=10, max_length=800)
    ethical_readiness_summary: str = Field(min_length=10, max_length=800)
    preparation_recommendations: list[str] = Field(min_length=2, max_length=6)
