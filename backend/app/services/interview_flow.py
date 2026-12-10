from datetime import datetime, timezone
from typing import Any, Optional
from fastapi import HTTPException, status
from app.core.config import Settings
from app.core.database import BaseStore
from app.schemas.models import (
    DifficultyLevel,
    InterviewMode,
    ProctorTelemetryRequest,
    ResumeJSON,
    TurnSubmitRequest,
)
from app.services.authenticity_service import analyze_response_authenticity
from app.services.groq_service import GroqService
from app.services.interview_service import (
    adapt_difficulty,
    build_no_eval_final_report,
    compute_dimension_averages,
    has_substantial_resume,
    normalize_evaluation_payload,
    normalize_final_report,
    normalize_no_eval_payload,
    normalize_question_payload,
    plan_interview_stages,
)
from app.services.openface_service import (
    build_integrity_report_summary,
    decode_snapshot_data_url,
    merge_proctoring_summary,
    resolve_openface_binary,
)
from app.services.prompts import (
    build_evaluate_and_next_messages,
    build_final_report_messages,
    build_first_question_messages,
)
from app.services.report_signing import generate_verification_code, sign_report
from app.services.user_groq import record_user_groq_usage, resolve_user_groq_key
MAX_CAPTURES_PER_INTERVIEW = 12
HIGH_PRIORITY_CAPTURE_EVENTS = {"device_detected", "multiple_faces", "fullscreen_exit", "screen_overlay"}
async def start_interview_session(
    *,
    store: BaseStore,
    groq: GroqService,
    settings: Settings,
    key_owner_user: dict[str, Any],
    role: str,
    difficulty: DifficultyLevel,
    interests: list[str],
    mode: InterviewMode,
    total_questions: int,
    resume_json: ResumeJSON,
    invite_id: Optional[str] = None,
    attempt_number: int = 1,
    candidate_name: str = "",
    domain: str = "",
    session_prompt: str = "",
    context_json: Optional[dict[str, Any]] = None,
    evaluate_candidate: bool = True,
) -> dict[str, Any]:
    resume_profile_id = None
    if invite_id is None and has_substantial_resume(resume_json):
        saved_resume = store.save_resume_profile(
            user_id=key_owner_user["id"],
            parsed_json=resume_json.model_dump(),
            ocr_engine="ocria-nano-1",
        )
        resume_profile_id = saved_resume["id"]
    has_custom_context = bool((session_prompt or "").strip() or context_json)
    stages = plan_interview_stages(total_questions, resume_json, has_custom_context=has_custom_context)
    first_stage, first_pillar = stages[0]
    messages = build_first_question_messages(
        role=role,
        difficulty=difficulty,
        interests=interests,
        resume=resume_json,
        first_pillar=first_pillar,
        first_stage=first_stage,
        domain=domain,
        session_prompt=session_prompt,
        context_json=context_json,
        evaluate_candidate=evaluate_candidate,
    )
    user_key = resolve_user_groq_key(key_owner_user, settings)
    effective_groq = groq.for_api_key(user_key) if user_key else groq
    raw_q1 = await effective_groq.complete_json(
        messages=messages,
        temperature=0.25 if has_custom_context else 0.45,
        max_tokens=500,
    )
    if user_key:
        record_user_groq_usage(store, key_owner_user, effective_groq.last_usage_meta)
    q1 = normalize_question_payload(raw_q1, fallback_pillar=first_pillar, fallback_difficulty=difficulty)
    record: dict[str, Any] = {
        "user_id": key_owner_user["id"],
        "resume_profile_id": resume_profile_id,
        "role": role,
        "difficulty": difficulty,
        "interests": interests,
        "mode": mode,
        "total_questions": total_questions,
        "status": "in_progress",
        "resume_snapshot": resume_json.model_dump(),
    }
    if invite_id is not None:
        record["invite_id"] = invite_id
        record["attempt_number"] = attempt_number
        record["candidate_name"] = candidate_name
        record["domain"] = domain
        record["session_prompt"] = session_prompt
        record["context_json"] = context_json or {}
        record["evaluate_candidate"] = evaluate_candidate
    interview = store.create_interview(record)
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
async def process_interview_turn(
    *,
    store: BaseStore,
    groq: GroqService,
    settings: Settings,
    key_owner_user: dict[str, Any],
    interview: dict[str, Any],
    body: TurnSubmitRequest,
) -> dict[str, Any]:
    interview_id = interview["id"]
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
    domain = str(interview.get("domain") or "")
    session_prompt = str(interview.get("session_prompt") or "")
    context_json = interview.get("context_json") if isinstance(interview.get("context_json"), dict) else None
    evaluate_candidate = bool(interview.get("evaluate_candidate", True))
    has_custom_context = bool(session_prompt.strip() or (context_json and any(context_json.values())))
    stages = plan_interview_stages(total_questions, resume, has_custom_context=has_custom_context)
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
        domain=domain,
        session_prompt=session_prompt,
        context_json=context_json,
        evaluate_candidate=evaluate_candidate,
    )
    user_key = resolve_user_groq_key(key_owner_user, settings)
    effective_groq = groq.for_api_key(user_key) if user_key else groq
    raw_result = await effective_groq.complete_json(
        messages=messages,
        temperature=0.2 if has_custom_context else 0.3,
        max_tokens=1300,
    )
    if user_key:
        record_user_groq_usage(store, key_owner_user, effective_groq.last_usage_meta)
    raw_eval = raw_result.get("evaluation") if isinstance(raw_result.get("evaluation"), dict) else raw_result
    if evaluate_candidate:
        evaluation = normalize_evaluation_payload(raw_eval, pillar=active_turn["pillar"])
    else:
        evaluation = normalize_no_eval_payload(raw_eval)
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
    turn_score = evaluation.scores.overall_score if (evaluate_candidate and evaluation.scores) else None
    updated_turn = store.update_turn(
        active_turn["id"],
        {
            "answer_transcript": body.answer_transcript,
            "speech_metrics": body.speech_metrics.model_dump(),
            "evaluation": eval_dict,
            "authenticity": authenticity.model_dump(),
            "proctoring_snapshot": body.proctoring_snapshot.model_dump() if body.proctoring_snapshot else None,
            "score": turn_score,
        },
    )
    next_turn = None
    if has_next and next_pillar is not None:
        adapted_diff = (
            adapt_difficulty(current_diff, evaluation.scores.overall_score)
            if (evaluate_candidate and evaluation.scores and evaluation.scores.overall_score is not None)
            else current_diff
        )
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
def record_proctor_batch(
    *,
    store: BaseStore,
    owner_user_id: str,
    interview: dict[str, Any],
    body: ProctorTelemetryRequest,
) -> dict[str, Any]:
    interview_id = interview["id"]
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
                    user_id=owner_user_id,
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
        user_id=owner_user_id,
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
def ensure_verified_report(
    store: BaseStore,
    settings: Settings,
    owner_user: dict[str, Any],
    interview: dict[str, Any],
    report_dict: dict[str, Any],
    questions_answered: int,
    overall_score: float,
    candidate_name_override: str = "",
) -> dict[str, Any]:
    existing = store.get_verified_report_by_interview(interview["id"])
    if existing:
        return existing
    issued_at = datetime.now(timezone.utc).isoformat()
    code = generate_verification_code()
    candidate_name = (
        candidate_name_override
        or str(interview.get("candidate_name") or "").strip()
        or owner_user.get("full_name")
        or owner_user.get("email")
        or "Candidate"
    )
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
            "user_id": owner_user["id"],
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
async def finalize_interview_session(
    *,
    store: BaseStore,
    groq: GroqService,
    settings: Settings,
    key_owner_user: dict[str, Any],
    interview: dict[str, Any],
    candidate_name_override: str = "",
) -> dict[str, Any]:
    interview_id = interview["id"]
    turns = store.list_turns(interview_id)
    answered_turns = [t for t in turns if t.get("evaluation") or t.get("answer_transcript") is not None]
    evaluate_candidate = bool(interview.get("evaluate_candidate", True))
    if interview["status"] == "completed" and interview.get("final_report"):
        verified_report = ensure_verified_report(
            store=store,
            settings=settings,
            owner_user=key_owner_user,
            interview=interview,
            report_dict=interview["final_report"],
            questions_answered=len(answered_turns),
            overall_score=float(interview.get("overall_score") or 0.0),
            candidate_name_override=candidate_name_override,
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
    if not evaluate_candidate:
        final_report = build_no_eval_final_report(len(answered_turns), integrity=integrity)
        report_dict = final_report.model_dump()
        updated_interview = store.update_interview(
            interview_id,
            {
                "status": "completed",
                "final_report": report_dict,
                "overall_score": None,
                "completed_at": datetime.now(timezone.utc).isoformat(),
            },
        )
        verified_report = ensure_verified_report(
            store=store,
            settings=settings,
            owner_user=key_owner_user,
            interview=updated_interview,
            report_dict=report_dict,
            questions_answered=len(answered_turns),
            overall_score=0.0,
            candidate_name_override=candidate_name_override,
        )
        return {
            "interview": updated_interview,
            "final_report": report_dict,
            "verified_report": verified_report,
            "turns": turns,
        }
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
    domain = str(interview.get("domain") or "")
    session_prompt = str(interview.get("session_prompt") or "")
    context_json = interview.get("context_json") if isinstance(interview.get("context_json"), dict) else None
    messages = build_final_report_messages(
        role=interview["role"],
        difficulty=interview["difficulty"],
        interests=interview.get("interests") or [],
        dimension_averages=dim_averages,
        overall_score=overall_score,
        turn_summaries=turn_summaries,
        domain=domain,
        session_prompt=session_prompt,
        context_json=context_json,
    )
    user_key = resolve_user_groq_key(key_owner_user, settings)
    effective_groq = groq.for_api_key(user_key) if user_key else groq
    raw_report = await effective_groq.complete_json(messages=messages, temperature=0.35, max_tokens=1100)
    if user_key:
        record_user_groq_usage(store, key_owner_user, effective_groq.last_usage_meta)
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
    verified_report = ensure_verified_report(
        store=store,
        settings=settings,
        owner_user=key_owner_user,
        interview=updated_interview,
        report_dict=report_dict,
        questions_answered=len(answered_turns),
        overall_score=overall_score,
        candidate_name_override=candidate_name_override,
    )
    return {
        "interview": updated_interview,
        "final_report": report_dict,
        "verified_report": verified_report,
        "turns": turns,
    }
