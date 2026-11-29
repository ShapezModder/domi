from datetime import datetime, timezone
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from app.core.config import Settings, get_settings
from app.core.database import BaseStore, get_store
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.models import (
    InterviewCreateRequest,
    ProctorTelemetryRequest,
    ResumeJSON,
    TurnSubmitRequest,
)
from app.services.authenticity_service import analyze_response_authenticity
from app.services.groq_service import GroqService, get_groq_service
from app.services.openface_service import (
    build_integrity_report_summary,
    decode_snapshot_data_url,
    merge_proctoring_summary,
    parse_openface_csv,
    resolve_openface_binary,
)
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
from app.services.user_groq import (
    get_user_interview_counts,
    record_user_groq_usage,
    resolve_user_groq_key,
)
router = APIRouter(prefix="/api/interviews", tags=["interviews"])
class OpenFaceCsvRequest(BaseModel):
    csv_text: str = Field(min_length=10, max_length=200000)
    turn_index: int = Field(default=0, ge=0, le=20)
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
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    user_key = resolve_user_groq_key(user, settings)
    if not user_key:
        completed_count, in_progress_count = get_user_interview_counts(store, user["id"])
        if completed_count >= 1:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail="Your 1 free interview is finalized. Add your free Groq API key to unlock unlimited interviews.",
            )
        if in_progress_count >= 1:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail="You already have 1 free interview in progress. Complete it or add your free Groq API key to start another.",
            )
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
    effective_groq = groq.for_api_key(user_key) if user_key else groq
    raw_q1 = await effective_groq.complete_json(messages=messages, temperature=0.45, max_tokens=500)
    if user_key:
        record_user_groq_usage(store, user, effective_groq.last_usage_meta)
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
    settings: Settings = Depends(get_settings),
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
    user_key = resolve_user_groq_key(user, settings)
    effective_groq = groq.for_api_key(user_key) if user_key else groq
    raw_result = await effective_groq.complete_json(messages=messages, temperature=0.3, max_tokens=1300)
    if user_key:
        record_user_groq_usage(store, user, effective_groq.last_usage_meta)
    raw_eval = raw_result.get("evaluation") if isinstance(raw_result.get("evaluation"), dict) else raw_result
    evaluation = normalize_evaluation_payload(raw_eval, pillar=active_turn["pillar"])
    ai_hint = raw_eval.get("ai_likelihood_hint") if isinstance(raw_eval.get("ai_likelihood_hint"), (int, float)) else None
    prior_answered = [t for t in turns if t.get("answer_transcript") is not None]
    authenticity = analyze_response_authenticity(
        transcript=body.answer_transcript,
        speech_metrics=body.speech_metrics,
        resume=resume,
        prior_turns=prior_answered,
        proctor_snapshot=body.proctoring_snapshot,
        llm_ai_hint=ai_hint,
    )
    evaluation.authenticity = authenticity
    eval_dict = evaluation.model_dump()
    if body.proctoring_snapshot is not None:
        merged_summary = merge_proctoring_summary(interview.get("proctoring_summary"), body.proctoring_snapshot)
        store.update_interview(interview_id, {"proctoring_summary": merged_summary})
    updated_turn = store.update_turn(
        active_turn["id"],
        {
            "answer_transcript": body.answer_transcript,
            "speech_metrics": body.speech_metrics.model_dump(),
            "evaluation": eval_dict,
            "authenticity": authenticity.model_dump(),
            "proctoring_snapshot": body.proctoring_snapshot.model_dump() if body.proctoring_snapshot else None,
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
        "evaluation": eval_dict,
        "current_turn": next_turn,
        "turns": all_turns,
    }
MAX_CAPTURES_PER_INTERVIEW = 12
HIGH_PRIORITY_CAPTURE_EVENTS = {"device_detected", "multiple_faces", "fullscreen_exit", "screen_overlay"}
@router.post("/{interview_id}/proctor")
async def record_proctor_telemetry(
    interview_id: str,
    body: ProctorTelemetryRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    interview = _authorize_interview(store, interview_id, user["id"])
    now_iso = datetime.now(timezone.utc).isoformat()
    prev_summary = interview.get("proctoring_summary") or {}
    existing_captures = list(interview.get("proctoring_captures") or prev_summary.get("captures") or [])
    turn_capture_counts: dict[int, int] = {}
    for cap in existing_captures:
        tid = int(cap.get("turn_index") or 0)
        turn_capture_counts[tid] = turn_capture_counts.get(tid, 0) + 1
    processed_events: list[dict[str, Any]] = []
    new_captures: list[dict[str, Any]] = []
    for ev in body.events:
        ev_dict = ev.model_dump(exclude={"snapshot_data_url"})
        metrics_dict = dict(ev_dict.get("metrics") or {})
        ev_occurred_at = ev.occurred_at or now_iso
        ev_dict["occurred_at"] = ev_occurred_at
        ev_turn = int(ev.turn_index)
        total_so_far = len(existing_captures) + len(new_captures)
        can_upload_more = (
            total_so_far < MAX_CAPTURES_PER_INTERVIEW
            or ev.event_type in HIGH_PRIORITY_CAPTURE_EVENTS
            or turn_capture_counts.get(ev_turn, 0) < 2
        )
        final_url = str(ev.snapshot_url or "")
        if not final_url and ev.snapshot_data_url and can_upload_more:
            decoded = decode_snapshot_data_url(ev.snapshot_data_url)
            if decoded:
                img_bytes, content_type = decoded
                uploaded_url = store.upload_proctoring_snapshot(
                    interview_id=interview_id,
                    user_id=user["id"],
                    image_bytes=img_bytes,
                    content_type=content_type,
                )
                if uploaded_url:
                    final_url = uploaded_url
                elif len(ev.snapshot_data_url) <= 36000:
                    final_url = ev.snapshot_data_url
        if final_url:
            ev_dict["snapshot_url"] = final_url
            metrics_dict["snapshot_url"] = final_url
            new_captures.append(
                {
                    "turn_index": ev_turn,
                    "event_type": ev.event_type,
                    "detail": ev.detail,
                    "image_url": final_url,
                    "occurred_at": ev_occurred_at,
                }
            )
            turn_capture_counts[ev_turn] = turn_capture_counts.get(ev_turn, 0) + 1
        ev_dict["metrics"] = metrics_dict
        processed_events.append(ev_dict)
    saved_events = store.add_proctoring_events(
        interview_id=interview_id,
        user_id=user["id"],
        events=processed_events,
    )
    combined_captures = [*existing_captures, *new_captures]
    if len(combined_captures) > MAX_CAPTURES_PER_INTERVIEW:
        high_caps = [c for c in combined_captures if c.get("event_type") in HIGH_PRIORITY_CAPTURE_EVENTS]
        other_caps = [c for c in combined_captures if c.get("event_type") not in HIGH_PRIORITY_CAPTURE_EVENTS]
        kept_high = high_caps[-MAX_CAPTURES_PER_INTERVIEW:]
        slots_left = max(0, MAX_CAPTURES_PER_INTERVIEW - len(kept_high))
        kept_other: list[dict[str, Any]] = []
        if slots_left > 0 and other_caps:
            selected_ids: set[int] = set()
            latest_by_turn: dict[int, tuple[int, dict[str, Any]]] = {}
            for idx, cap in enumerate(other_caps):
                latest_by_turn[int(cap.get("turn_index") or 0)] = (idx, cap)
            for turn_key in sorted(latest_by_turn.keys(), reverse=True):
                if len(kept_other) >= slots_left:
                    break
                idx, cap = latest_by_turn[turn_key]
                selected_ids.add(idx)
                kept_other.append(cap)
            if len(kept_other) < slots_left:
                for idx in range(len(other_caps) - 1, -1, -1):
                    if idx in selected_ids:
                        continue
                    kept_other.append(other_caps[idx])
                    selected_ids.add(idx)
                    if len(kept_other) >= slots_left:
                        break
        kept_urls = {c.get("image_url") for c in [*kept_high, *kept_other] if c.get("image_url")}
        evicted_urls = [c.get("image_url") for c in combined_captures if c.get("image_url") and c.get("image_url") not in kept_urls]
        if evicted_urls:
            store.delete_proctoring_snapshots([u for u in evicted_urls if isinstance(u, str)])
        merged_captures = sorted([*kept_high, *kept_other], key=lambda item: str(item.get("occurred_at") or ""))
    else:
        merged_captures = combined_captures
    merged_summary = merge_proctoring_summary(prev_summary, body.snapshot, captures=merged_captures)
    store.update_interview(
        interview_id,
        {
            "proctoring_summary": merged_summary,
            "proctoring_captures": merged_captures,
        },
    )
    return {
        "saved_events": len(saved_events) or len(processed_events),
        "captures_saved": len(new_captures),
        "proctoring_summary": merged_summary,
    }
@router.post("/{interview_id}/openface-csv")
async def ingest_openface_csv(
    interview_id: str,
    body: OpenFaceCsvRequest,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    store: BaseStore = Depends(get_store),
) -> dict[str, Any]:
    user = store.get_or_create_user(auth_user.firebase_uid, auth_user.email, auth_user.name)
    interview = _authorize_interview(store, interview_id, user["id"])
    snapshot, events = parse_openface_csv(body.csv_text, turn_index=body.turn_index)
    saved_events = store.add_proctoring_events(
        interview_id=interview_id,
        user_id=user["id"],
        events=[ev.model_dump() for ev in events],
    )
    merged_summary = merge_proctoring_summary(interview.get("proctoring_summary"), snapshot)
    store.update_interview(interview_id, {"proctoring_summary": merged_summary})
    return {
        "frames_parsed": snapshot.frames_analyzed,
        "saved_events": len(saved_events) or len(events),
        "proctoring_summary": merged_summary,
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
    proctor_summary = interview.get("proctoring_summary") or {}
    proctor_events = store.list_proctoring_events(interview_id)
    proctor_captures = interview.get("proctoring_captures") or proctor_summary.get("captures") or []
    integrity = build_integrity_report_summary(
        summary_raw=proctor_summary,
        events=proctor_events,
        answered_turns=answered_turns,
        openface_binary_present=bool(resolve_openface_binary(settings)),
        captures_raw=proctor_captures,
    )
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
    user_key = resolve_user_groq_key(user, settings)
    effective_groq = groq.for_api_key(user_key) if user_key else groq
    raw_report = await effective_groq.complete_json(messages=messages, temperature=0.35, max_tokens=1100)
    if user_key:
        record_user_groq_usage(store, user, effective_groq.last_usage_meta)
    final_report = normalize_final_report(raw_report, dim_averages, overall_score, integrity=integrity)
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
