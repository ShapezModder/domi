from datetime import datetime, timezone
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from app.core.config import Settings, get_settings
from app.core.database import BaseStore, get_store
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.models import InterviewCreateRequest, ResumeJSON, TurnSubmitRequest
from app.services.groq_service import GroqService, get_groq_service
from app.services.interview_service import (
    adapt_difficulty,
    compute_dimension_averages,
    has_substantial_resume,
    normalize_evaluation_payload,
    normalize_final_report,
    normalize_question_payload,
    plan_interview_stages,
    plan_pillar_sequence,
)
from app.services.prompts import (
    build_evaluate_and_next_messages,
    build_final_report_messages,
    build_first_question_messages,
)
from app.services.report_signing import generate_verification_code, sign_report
router = APIRouter(prefix="/api/interviews", tags=["interviews"])
def _authorize_interview(store: BaseStore, interview_id: str, user_id: str) -> dict[str, Any]:
    interview = store.get_interview(interview_id)
    if not interview:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview session not found")
    if interview["user_id"] != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to this interview session")
    return interview
@router.get("")
async def list_interviews(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    items = store.list_interviews(user["id"])
    return {"interviews": items}
@router.post("", status_code=status.HTTP_201_CREATED)
async def create_interview(
    body: InterviewCreateRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    groq: GroqService = Depends(get_groq_service),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    resume_profile_id = None
    if has_substantial_resume(body.resume_json):
        saved_resume = store.save_resume_profile(
            user_id=user["id"],
            parsed_json=body.resume_json.model_dump(),
            ocr_engine="ocria-nano-1",
        )
        resume_profile_id = saved_resume["id"]
    stages = plan_interview_stages(body.total_questions, body.resume_json)
    first_stage, first_pillar = stages[0]
    messages = build_first_question_messages(
        role=body.role,
        difficulty=body.difficulty,
        interests=body.interests,
        resume=body.resume_json,
        first_pillar=first_pillar,
        first_stage=first_stage,
    )
    raw_q1 = await groq.complete_json(messages=messages, temperature=0.45, max_tokens=500)
    q1 = normalize_question_payload(raw_q1, fallback_pillar=first_pillar, fallback_difficulty=body.difficulty)
    interview = store.create_interview(
        {
            "user_id": user["id"],
            "resume_profile_id": resume_profile_id,
            "role": body.role,
            "difficulty": body.difficulty,
            "interests": body.interests,
            "mode": body.mode,
            "total_questions": body.total_questions,
            "status": "in_progress",
            "resume_snapshot": body.resume_json.model_dump(),
        }
    )
    first_turn = store.create_turn(
        {
            "interview_id": interview["id"],
            "turn_index": 0,
            "pillar": q1.pillar,
            "difficulty": q1.difficulty,
            "focus_topic": q1.focus_topic,
            "question_text": q1.question_text,
        }
    )
    return {
        "interview": interview,
        "current_turn": first_turn,
        "turns": [first_turn],
    }
@router.get("/{interview_id}")
async def get_interview(
    interview_id: str,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    interview = _authorize_interview(store, interview_id, user["id"])
    turns = store.list_turns(interview_id)
    current_turn = next((t for t in turns if t.get("answer_transcript") is None), None)
    verified_report = store.get_verified_report_by_interview(interview_id)
    return {
        "interview": interview,
        "current_turn": current_turn,
        "turns": turns,
        "verified_report": verified_report,
    }
@router.post("/{interview_id}/turns")
async def submit_turn(
    interview_id: str,
    body: TurnSubmitRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    groq: GroqService = Depends(get_groq_service),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    interview = _authorize_interview(store, interview_id, user["id"])
    if interview["status"] != "in_progress":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Interview session is already completed",
        )
    turns = store.list_turns(interview_id)
    active_turn = next((t for t in turns if t.get("answer_transcript") is None), None)
    if active_turn is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No pending question awaiting an answer",
        )
    resume = ResumeJSON.model_validate(interview.get("resume_snapshot") or {})
    total_questions = int(interview["total_questions"])
    current_idx = int(active_turn["turn_index"])
    stages = plan_interview_stages(total_questions, resume)
    next_idx = current_idx + 1
    has_next = next_idx < total_questions
    next_stage, next_pillar = stages[next_idx] if has_next else (None, None)
    current_diff = active_turn["difficulty"]
    history_summary = [
        {
            "turn": t["turn_index"] + 1,
            "pillar": t["pillar"],
            "question": t["question_text"][:160],
            "answer_excerpt": (t.get("answer_transcript") or "")[:240],
            "score": t.get("score"),
        }
        for t in turns
        if t.get("answer_transcript") is not None
    ]
    messages = build_evaluate_and_next_messages(
        role=interview["role"],
        interests=interview.get("interests") or [],
        resume=resume,
        current_turn_index=current_idx,
        total_questions=total_questions,
        current_pillar=active_turn["pillar"],
        current_difficulty=current_diff,
        question_text=active_turn["question_text"],
        answer_transcript=body.answer_transcript,
        speech_metrics=body.speech_metrics,
        history_summary=history_summary,
        next_pillar=next_pillar,
        next_difficulty=current_diff if has_next else None,
        next_stage=next_stage,
    )
    raw_result = await groq.complete_json(messages=messages, temperature=0.3, max_tokens=1300)
    raw_eval = raw_result.get("evaluation") if isinstance(raw_result.get("evaluation"), dict) else raw_result
    evaluation = normalize_evaluation_payload(raw_eval, pillar=active_turn["pillar"])
    updated_turn = store.update_turn(
        active_turn["id"],
        {
            "answer_transcript": body.answer_transcript,
            "speech_metrics": body.speech_metrics.model_dump(),
            "evaluation": evaluation.model_dump(),
            "score": evaluation.scores.overall_score,
        },
    )
    next_turn = None
    if has_next and next_pillar is not None:
        adapted_diff = adapt_difficulty(current_diff, evaluation.scores.overall_score)
        next_q = normalize_question_payload(
            raw_result.get("next_question"),
            fallback_pillar=next_pillar,
            fallback_difficulty=adapted_diff,
        )
        next_turn = store.create_turn(
            {
                "interview_id": interview_id,
                "turn_index": next_idx,
                "pillar": next_q.pillar,
                "difficulty": next_q.difficulty,
                "focus_topic": next_q.focus_topic,
                "question_text": next_q.question_text,
            }
        )
    all_turns = store.list_turns(interview_id)
    return {
        "completed": not has_next,
        "evaluated_turn": updated_turn,
        "evaluation": evaluation.model_dump(),
        "current_turn": next_turn,
        "turns": all_turns,
    }
def _ensure_verified_report(
    store: BaseStore,
    settings: Settings,
    user: dict[str, Any],
    interview: dict[str, Any],
    report_dict: dict[str, Any],
    questions_answered: int,
    overall_score: float,
) -> dict[str, Any]:
    existing = store.get_verified_report_by_interview(interview["id"])
    if existing:
        return existing
    issued_at = datetime.now(timezone.utc).isoformat()
    code = generate_verification_code()
    candidate_name = user.get("full_name") or user.get("email") or "Candidate"
    signature = sign_report(
        secret=settings.signing_key(),
        verification_code=code,
        interview_id=interview["id"],
        candidate_name=candidate_name,
        role=interview["role"],
        overall_score=overall_score,
        issued_at=issued_at,
    )
    return store.create_verified_report(
        {
            "verification_code": code,
            "interview_id": interview["id"],
            "user_id": user["id"],
            "candidate_name": candidate_name,
            "role": interview["role"],
            "difficulty": interview["difficulty"],
            "questions_answered": questions_answered,
            "overall_score": overall_score,
            "report_json": report_dict,
            "signature": signature,
            "issued_at": issued_at,
        }
    )
@router.post("/{interview_id}/complete")
async def complete_interview(
    interview_id: str,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
    groq: GroqService = Depends(get_groq_service),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    interview = _authorize_interview(store, interview_id, user["id"])
    turns = store.list_turns(interview_id)
    answered_turns = [t for t in turns if t.get("evaluation")]
    if interview["status"] == "completed" and interview.get("final_report"):
        verified_report = _ensure_verified_report(
            store=store,
            settings=settings,
            user=user,
            interview=interview,
            report_dict=interview["final_report"],
            questions_answered=len(answered_turns),
            overall_score=float(interview.get("overall_score") or 0.0),
        )
        return {
            "interview": interview,
            "final_report": interview["final_report"],
            "verified_report": verified_report,
            "turns": turns,
        }
    if not answered_turns:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot generate report before answering at least one question",
        )
    dim_averages, overall_score = compute_dimension_averages(answered_turns)
    turn_summaries = [
        {
            "turn": t["turn_index"] + 1,
            "pillar": t["pillar"],
            "focus_topic": t.get("focus_topic", ""),
            "score": t.get("score"),
            "strengths": (t.get("evaluation") or {}).get("strengths", []),
            "gaps": (t.get("evaluation") or {}).get("areas_of_improvement", []),
            "delivery": (t.get("evaluation") or {}).get("delivery_feedback", ""),
            "ethics": (t.get("evaluation") or {}).get("ethical_assessment"),
        }
        for t in answered_turns
    ]
    messages = build_final_report_messages(
        role=interview["role"],
        difficulty=interview["difficulty"],
        interests=interview.get("interests") or [],
        dimension_averages=dim_averages,
        overall_score=overall_score,
        turn_summaries=turn_summaries,
    )
    raw_report = await groq.complete_json(messages=messages, temperature=0.35, max_tokens=1100)
    final_report = normalize_final_report(raw_report, dim_averages, overall_score)
    report_dict = final_report.model_dump()
    updated_interview = store.update_interview(
        interview_id,
        {
            "status": "completed",
            "final_report": report_dict,
            "overall_score": overall_score,
            "completed_at": datetime.now(timezone.utc).isoformat(),
        },
    )
    verified_report = _ensure_verified_report(
        store=store,
        settings=settings,
        user=user,
        interview=updated_interview,
        report_dict=report_dict,
        questions_answered=len(answered_turns),
        overall_score=overall_score,
    )
    return {
        "interview": updated_interview,
        "final_report": report_dict,
        "verified_report": verified_report,
        "turns": turns,
    }
