from typing import Any, Optional
from app.schemas.models import (
    DifficultyLevel,
    EvaluationResult,
    EvaluationScores,
    FinalReport,
    GeneratedQuestion,
    IntegrityReportSummary,
    QuestionPillar,
    ResumeJSON,
)
InterviewStage = str
def has_substantial_resume(resume: ResumeJSON) -> bool:
    return bool(
        resume.skills
        or resume.projects
        or resume.experience
        or resume.interests_and_hobbies
        or len((resume.summary or "").strip()) >= 20
        or len((resume.education or "").strip()) >= 10
    )
def plan_interview_stages(
    total_questions: int,
    resume: ResumeJSON,
    has_custom_context: bool = False,
) -> list[tuple[InterviewStage, QuestionPillar]]:
    if has_custom_context:
        stages: list[tuple[InterviewStage, QuestionPillar]] = [("custom_opening", "domain")]
        for idx in range(1, total_questions):
            stages.append((f"custom_followup_{idx}", "domain"))
        return stages[:total_questions]
    has_projects = bool(resume.projects)
    full_flow: list[tuple[InterviewStage, QuestionPillar]] = [
        ("intro", "resume" if has_substantial_resume(resume) else "teamwork"),
        ("intro_followup", "teamwork"),
        ("achievements", "resume" if has_substantial_resume(resume) else "domain"),
        ("achievements_followup", "domain"),
        ("expertise", "domain"),
        ("cross_question", "domain"),
        ("project_overview", "resume" if has_projects else "domain"),
        ("project_deep_dive", "resume" if has_projects else "domain"),
        ("situational_ethics", "situational_ethics"),
        ("situational_pressure", "situational_ethics"),
        ("teamwork_pressure", "teamwork"),
        ("closing_ethics", "situational_ethics"),
    ]
    if total_questions <= 5:
        compact_flow: list[tuple[InterviewStage, QuestionPillar]] = [
            ("intro", "resume" if has_substantial_resume(resume) else "teamwork"),
            ("achievements", "resume" if has_substantial_resume(resume) else "domain"),
            ("expertise", "domain"),
            ("cross_question", "resume" if has_projects else "domain"),
            ("situational_ethics", "situational_ethics"),
        ]
        selected = compact_flow[:total_questions]
        if total_questions >= 3 and selected[-1][1] != "situational_ethics":
            selected[-1] = ("situational_ethics", "situational_ethics")
        return selected
    if total_questions == 6:
        return [
            ("intro", "resume" if has_substantial_resume(resume) else "teamwork"),
            ("intro_followup", "teamwork"),
            ("achievements", "resume" if has_substantial_resume(resume) else "domain"),
            ("expertise", "domain"),
            ("cross_question", "resume" if has_projects else "domain"),
            ("situational_ethics", "situational_ethics"),
        ]
    if total_questions <= 8:
        return [
            ("intro", "resume" if has_substantial_resume(resume) else "teamwork"),
            ("intro_followup", "teamwork"),
            ("achievements", "resume" if has_substantial_resume(resume) else "domain"),
            ("expertise", "domain"),
            ("cross_question", "domain"),
            ("project_overview", "resume" if has_projects else "domain"),
            ("project_deep_dive", "resume" if has_projects else "domain"),
            ("situational_ethics", "situational_ethics"),
        ][:total_questions]
    return full_flow[:total_questions]
def plan_pillar_sequence(total_questions: int, resume: ResumeJSON) -> list[QuestionPillar]:
    return [pillar for _, pillar in plan_interview_stages(total_questions, resume)]
def adapt_difficulty(current: DifficultyLevel, last_score: float) -> DifficultyLevel:
    levels: list[DifficultyLevel] = ["beginner", "intermediate", "advanced"]
    idx = levels.index(current)
    if last_score >= 8.2 and idx < 2:
        return levels[idx + 1]
    if last_score <= 4.2 and idx > 0:
        return levels[idx - 1]
    return current
def clamp_score(value: Any, default: float = 5.0) -> float:
    try:
        num = float(value)
    except (TypeError, ValueError):
        num = default
    return round(max(0.0, min(10.0, num)), 1)
def compute_overall_score(scores: EvaluationScores, pillar: Optional[QuestionPillar] = None) -> float:
    if scores.ethical_correctness is not None or pillar in ("teamwork", "situational_ethics"):
        ethical = scores.ethical_correctness if scores.ethical_correctness is not None else 6.5
        if pillar in ("teamwork", "situational_ethics"):
            weighted = (
                ethical * 0.30
                + scores.completeness * 0.20
                + scores.clarity_of_explanation * 0.20
                + scores.smoothness_and_confidence * 0.15
                + scores.conceptual_understanding * 0.10
                + scores.technical_correctness * 0.05
            )
        else:
            weighted = (
                scores.technical_correctness * 0.20
                + scores.conceptual_understanding * 0.20
                + scores.completeness * 0.15
                + scores.clarity_of_explanation * 0.15
                + scores.smoothness_and_confidence * 0.10
                + ethical * 0.20
            )
    else:
        weighted = (
            scores.technical_correctness * 0.30
            + scores.conceptual_understanding * 0.25
            + scores.completeness * 0.20
            + scores.clarity_of_explanation * 0.15
            + scores.smoothness_and_confidence * 0.10
        )
    return round(weighted, 2)
def normalize_no_eval_payload(raw_eval: dict[str, Any]) -> EvaluationResult:
    sample_answer = str(
        raw_eval.get("improved_sample_answer")
        or "A strong response should directly reference the key concepts and details from the provided session context."
    ).strip()[:2500]
    if len(sample_answer) < 10:
        sample_answer = "A strong response should directly reference the key concepts and details from the provided session context."
    return EvaluationResult(
        evaluation_enabled=False,
        scores=None,
        strengths=[],
        areas_of_improvement=[],
        delivery_feedback="",
        ethical_assessment=None,
        improved_sample_answer=sample_answer,
    )


def build_no_eval_final_report(
    questions_answered: int,
    integrity: Optional[IntegrityReportSummary] = None,
) -> FinalReport:
    return FinalReport(
        evaluation_enabled=False,
        overall_score=None,
        dimension_averages={},
        executive_summary=(
            f"Session completed with {questions_answered} question(s) recorded. "
            "Candidate evaluation was disabled by the organizer; this report contains only the "
            "questions asked, participant responses, context-grounded suggested answers, and the proctoring integrity audit."
        ),
        top_strengths=[],
        priority_gaps=[],
        communication_and_confidence_summary="",
        ethical_readiness_summary="",
        preparation_recommendations=[],
        integrity=integrity,
    )


def normalize_evaluation_payload(raw_eval: dict[str, Any], pillar: QuestionPillar) -> EvaluationResult:
    raw_scores = raw_eval.get("scores") if isinstance(raw_eval.get("scores"), dict) else {}
    ethical_raw = raw_scores.get("ethical_correctness")
    ethical_val: Optional[float] = None
    if pillar in ("situational_ethics", "teamwork"):
        ethical_val = clamp_score(ethical_raw, default=6.5)
    elif ethical_raw is not None:
        ethical_val = clamp_score(ethical_raw, default=7.0)
    scores = EvaluationScores(
        technical_correctness=clamp_score(raw_scores.get("technical_correctness")),
        conceptual_understanding=clamp_score(raw_scores.get("conceptual_understanding")),
        clarity_of_explanation=clamp_score(raw_scores.get("clarity_of_explanation")),
        completeness=clamp_score(raw_scores.get("completeness")),
        smoothness_and_confidence=clamp_score(raw_scores.get("smoothness_and_confidence")),
        ethical_correctness=ethical_val,
        overall_score=0.0,
    )
    scores.overall_score = compute_overall_score(scores, pillar=pillar)
    strengths = [str(item).strip() for item in (raw_eval.get("strengths") or []) if str(item).strip()][:5]
    if not strengths:
        strengths = ["Addressed the core prompt with relevant context."]
    improvements = [str(item).strip() for item in (raw_eval.get("areas_of_improvement") or []) if str(item).strip()][:5]
    if not improvements:
        improvements = ["Expand on edge cases and concrete trade-offs."]
    delivery = str(raw_eval.get("delivery_feedback") or "Steady pacing and clear articulation.").strip()[:600]
    ethical_note_raw = raw_eval.get("ethical_assessment")
    ethical_note = str(ethical_note_raw).strip()[:600] if ethical_note_raw else None
    sample_answer = str(raw_eval.get("improved_sample_answer") or "Structure your response around context, design choices, trade-offs, and measurable outcomes.").strip()[:2500]
    if len(sample_answer) < 10:
        sample_answer = "Structure your response around context, design choices, trade-offs, and measurable outcomes."
    return EvaluationResult(
        scores=scores,
        strengths=strengths,
        areas_of_improvement=improvements,
        delivery_feedback=delivery,
        ethical_assessment=ethical_note,
        improved_sample_answer=sample_answer,
    )
def normalize_question_payload(
    raw_q: Optional[dict[str, Any]],
    fallback_pillar: QuestionPillar,
    fallback_difficulty: DifficultyLevel,
) -> GeneratedQuestion:
    data = raw_q if isinstance(raw_q, dict) else {}
    pillar_candidate = data.get("pillar", fallback_pillar)
    pillar: QuestionPillar = (
        pillar_candidate
        if pillar_candidate in ("resume", "domain", "teamwork", "situational_ethics")
        else fallback_pillar
    )
    diff_candidate = data.get("difficulty", fallback_difficulty)
    difficulty: DifficultyLevel = (
        diff_candidate if diff_candidate in ("beginner", "intermediate", "advanced") else fallback_difficulty
    )
    focus = str(data.get("focus_topic") or "Conversation").strip()[:120] or "Conversation"
    text = str(data.get("question_text") or "").strip()[:1000]
    if len(text) < 12:
        text = "Tell me a bit about yourself and what got you interested in building software."
    return GeneratedQuestion(
        pillar=pillar,
        difficulty=difficulty,
        focus_topic=focus,
        question_text=text,
    )
def compute_dimension_averages(turns: list[dict[str, Any]]) -> tuple[dict[str, float], float]:
    keys = [
        "technical_correctness",
        "conceptual_understanding",
        "clarity_of_explanation",
        "completeness",
        "smoothness_and_confidence",
        "ethical_correctness",
    ]
    buckets: dict[str, list[float]] = {k: [] for k in keys}
    turn_overalls: list[float] = []
    for turn in turns:
        evaluation = turn.get("evaluation") or {}
        scores = evaluation.get("scores") or {}
        if not scores:
            continue
        for key in keys:
            val = scores.get(key)
            if val is not None:
                buckets[key].append(float(val))
        if scores.get("overall_score") is not None:
            turn_overalls.append(float(scores["overall_score"]))
    averages: dict[str, float] = {}
    for key, vals in buckets.items():
        if vals:
            averages[key] = round(sum(vals) / len(vals), 2)
    overall = round(sum(turn_overalls) / len(turn_overalls), 2) if turn_overalls else 0.0
    return averages, overall
def normalize_final_report(
    raw_report: dict[str, Any],
    dimension_averages: dict[str, float],
    overall_score: float,
    integrity: Optional[IntegrityReportSummary] = None,
) -> FinalReport:
    strengths = [str(x).strip() for x in (raw_report.get("top_strengths") or []) if str(x).strip()][:5]
    if not strengths:
        strengths = ["Demonstrated consistent engagement across core questions."]
    gaps = [str(x).strip() for x in (raw_report.get("priority_gaps") or []) if str(x).strip()][:5]
    if not gaps:
        gaps = ["Deepen structured problem decomposition and edge-case analysis."]
    recs = [str(x).strip() for x in (raw_report.get("preparation_recommendations") or []) if str(x).strip()][:6]
    if len(recs) < 2:
        recs = [
            "Practice explaining architectural trade-offs concisely under a 90-second timer.",
            "Review core data structures, system boundaries, and ethical decision frameworks.",
        ]
    exec_summary = str(raw_report.get("executive_summary") or "Completed the structured mock interview across technical, behavioral, and situational dimensions.").strip()[:1500]
    if len(exec_summary) < 20:
        exec_summary = "Completed the structured mock interview across technical, behavioral, and situational dimensions."
    comm_summary = str(raw_report.get("communication_and_confidence_summary") or "Maintained steady pacing with opportunities to tighten transitions and reduce pauses.").strip()[:800]
    if len(comm_summary) < 10:
        comm_summary = "Maintained steady pacing with opportunities to tighten transitions."
    ethical_summary = str(raw_report.get("ethical_readiness_summary") or "Demonstrated sound engineering judgment and accountability in scenario questions.").strip()[:800]
    if len(ethical_summary) < 10:
        ethical_summary = "Demonstrated sound engineering judgment and accountability in scenario questions."
    return FinalReport(
        overall_score=overall_score,
        dimension_averages=dimension_averages,
        executive_summary=exec_summary,
        top_strengths=strengths,
        priority_gaps=gaps,
        communication_and_confidence_summary=comm_summary,
        ethical_readiness_summary=ethical_summary,
        preparation_recommendations=recs,
        integrity=integrity,
    )
