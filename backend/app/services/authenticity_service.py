import math
import re
from typing import Any, Optional
from app.schemas.models import ProctorSnapshot, ResponseAuthenticity, ResumeJSON, SpeechMetrics
CANONICAL_CORPUS: list[tuple[str, str]] = [
    (
        "CAP theorem definition",
        "the cap theorem states that a distributed data store can simultaneously provide at most two of three guarantees consistency availability and partition tolerance",
    ),
    (
        "ACID properties definition",
        "acid stands for atomicity consistency isolation and durability guaranteeing reliable processing of database transactions even in the event of errors or power failures",
    ),
    (
        "React Virtual DOM boilerplate",
        "the virtual dom is a lightweight in memory representation of the real dom that react uses to diff changes and batch updates efficiently through reconciliation",
    ),
    (
        "REST vs GraphQL boilerplate",
        "rest uses multiple resource endpoints with fixed data structures whereas graphql uses a single endpoint allowing clients to specify the exact data fields they need preventing overfetching and underfetching",
    ),
    (
        "Microservices overview boilerplate",
        "microservices architecture structures an application as a collection of loosely coupled independently deployable services organized around business capabilities",
    ),
    (
        "JavaScript event loop boilerplate",
        "the event loop continuously monitors the call stack and callback queue pushing asynchronous callbacks onto the call stack once the synchronous execution stack is empty",
    ),
    (
        "STAR behavioral template",
        "in this situation i was tasked with leading the team by carefully analyzing the root cause implementing a scalable solution and ultimately delivering measurable results",
    ),
]
AI_PHRASE_PATTERNS = [
    r"\bfurthermore\b",
    r"\bmoreover\b",
    r"\bconsequently\b",
    r"\bit is crucial to note\b",
    r"\bit is important to note\b",
    r"\bholistic approach\b",
    r"\bseamless integration\b",
    r"\brobust and scalable\b",
    r"\bcomprehensive solution\b",
    r"\bleveraging cutting[- ]edge\b",
    r"\bin summary\b",
    r"\bin conclusion\b",
    r"\bfirstly\b.*\bsecondly\b",
    r"\bkey takeaways?\b",
    r"\bdelve into\b",
    r"\bfoster collaboration\b",
]
def _normalize_words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower())
def _ngrams(words: list[str], n: int) -> set[tuple[str, ...]]:
    if len(words) < n:
        return set()
    return {tuple(words[i : i + n]) for i in range(len(words) - n + 1)}
def _containment(source_words: list[str], target_words: list[str], n: int = 4) -> float:
    src_grams = _ngrams(source_words, n)
    tgt_grams = _ngrams(target_words, n)
    if not src_grams or not tgt_grams:
        return 0.0
    overlap = len(src_grams & tgt_grams)
    return (overlap / min(len(src_grams), len(tgt_grams))) * 100.0
def analyze_response_authenticity(
    transcript: str,
    speech_metrics: SpeechMetrics,
    resume: ResumeJSON,
    prior_turns: list[dict[str, Any]],
    proctor_snapshot: Optional[ProctorSnapshot] = None,
    llm_ai_hint: Optional[float] = None,
) -> ResponseAuthenticity:
    text = transcript.strip()
    words = _normalize_words(text)
    sentences = [s.strip() for s in re.split(r"[.!?]+", text) if len(s.strip().split()) >= 4]
    reasons: list[str] = []
    ai_points = 0.0
    if re.search(r"(\*\*[^*]+\*\*|^\s*\d+\.\s+\*\*)", text, re.MULTILINE):
        ai_points += 42.0
        reasons.append("Contains formatted markdown headings or numbered AI bullet syntax")
    lower_text = text.lower()
    phrase_hits = sum(1 for pat in AI_PHRASE_PATTERNS if re.search(pat, lower_text, re.DOTALL))
    if phrase_hits >= 2:
        ai_points += min(32.0, phrase_hits * 11.0)
        reasons.append("High density of scripted LLM transition phrases")
    elif phrase_hits == 1 and len(words) >= 45:
        ai_points += 10.0
    if len(sentences) >= 4:
        lengths = [len(s.split()) for s in sentences]
        mean_len = sum(lengths) / len(lengths)
        if mean_len >= 12.0:
            variance = sum((x - mean_len) ** 2 for x in lengths) / len(lengths)
            cv = math.sqrt(variance) / mean_len
            if cv < 0.18:
                ai_points += 18.0
                reasons.append("Unusually uniform sentence rhythm typical of generated scripts")
    if speech_metrics.input_mode == "voice":
        wpm = speech_metrics.words_per_minute
        fillers = speech_metrics.filler_word_count
        stutters = speech_metrics.stutter_or_repetition_count
        if wpm >= 185.0 and fillers == 0 and stutters == 0 and len(words) >= 55:
            ai_points += 20.0
            reasons.append("Rapid, unhesitating recitation pace suggesting off-screen reading")
        elif wpm >= 150.0 and fillers == 0 and stutters == 0 and phrase_hits >= 1 and len(words) >= 60:
            ai_points += 12.0
    if proctor_snapshot is not None:
        if proctor_snapshot.clipboard_pastes > 0 and speech_metrics.input_mode == "text":
            ai_points += 45.0
            reasons.append("Clipboard paste detected during typed answer submission")
        off_screen_signals = proctor_snapshot.look_away_events + proctor_snapshot.head_turn_events
        if off_screen_signals >= 3 and len(words) >= 40:
            ai_points += 18.0
            reasons.append("Frequent off-screen eye gaze or head turns while answering")
        if proctor_snapshot.device_detections > 0:
            ai_points += 25.0
            reasons.append("External device visible on camera while responding")
    if llm_ai_hint is not None:
        hint_pct = max(0.0, min(100.0, float(llm_ai_hint)))
        ai_points = ai_points * 0.65 + hint_pct * 0.35
    ai_likelihood = round(max(0.0, min(100.0, ai_points)), 1)
    human_likelihood = round(100.0 - ai_likelihood, 1)
    if ai_likelihood >= 55.0:
        classification: str = "likely_ai"
    elif ai_likelihood >= 28.0:
        classification = "mixed"
    else:
        classification = "human"
    plagiarism_peak = 0.0
    matched_source: Optional[str] = None
    for label, sample in CANONICAL_CORPUS:
        score = _containment(words, _normalize_words(sample), n=4)
        if score > plagiarism_peak:
            plagiarism_peak = score
            matched_source = label
    for prev in prior_turns:
        prev_text = prev.get("answer_transcript") or ""
        if not prev_text:
            continue
        score = _containment(words, _normalize_words(prev_text), n=5)
        if score > plagiarism_peak:
            plagiarism_peak = score
            matched_source = f"Repeated from Question {int(prev.get('turn_index', 0)) + 1}"
    resume_chunks = [
        resume.summary,
        *[p.highlights for p in resume.projects],
        *[e.highlights for e in resume.experience],
    ]
    resume_words = _normalize_words(" ".join(c for c in resume_chunks if c))
    if len(resume_words) >= 12:
        resume_overlap = _containment(words, resume_words, n=5)
        if resume_overlap >= 45.0 and resume_overlap > plagiarism_peak:
            plagiarism_peak = resume_overlap
            matched_source = "Verbatim reading from uploaded resume text"
    plagiarism_score = round(min(100.0, plagiarism_peak), 1)
    if plagiarism_score >= 30.0 and matched_source:
        reasons.append(f"High text overlap ({plagiarism_score:.0f}%): {matched_source}")
    elif plagiarism_score < 15.0:
        matched_source = None
    return ResponseAuthenticity(
        human_likelihood=human_likelihood,
        ai_likelihood=ai_likelihood,
        classification=classification,
        plagiarism_score=plagiarism_score,
        matched_source=matched_source,
        flagged_reasons=reasons[:6],
    )
