import base64
import csv
from datetime import datetime, timezone
import io
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from typing import Any, Optional
from app.core.config import Settings
from app.schemas.models import (
    IntegrityReportSummary,
    IntegrityTimelineEvent,
    ProctorCaptureItem,
    ProctorEventItem,
    ProctorSnapshot,
)
OPENFACE_CSV_FIELDS = (
    "frame",
    "timestamp",
    "confidence",
    "success",
    "gaze_angle_x",
    "gaze_angle_y",
    "pose_Rx",
    "pose_Ry",
    "pose_Rz",
)
def resolve_openface_binary(settings: Settings) -> Optional[str]:
    configured = (settings.openface_bin or "").strip()
    if configured and Path(configured).exists():
        return configured
    repo_root = Path(__file__).resolve().parents[3]
    for rel in (
        "openface/x64/Release/FeatureExtraction.exe",
        "openface/build/bin/FeatureExtraction",
        "openface/FeatureExtraction.exe",
        "tools/openface/x64/Release/FeatureExtraction.exe",
        "tools/openface/build/bin/FeatureExtraction",
        "tools/openface/FeatureExtraction.exe",
    ):
        candidate = repo_root / rel
        if candidate.exists():
            return str(candidate)
    return shutil.which("FeatureExtraction")
def parse_openface_csv(csv_text: str, turn_index: int = 0) -> tuple[ProctorSnapshot, list[ProctorEventItem]]:
    reader = csv.DictReader(io.StringIO(csv_text))
    frames = 0
    on_screen = 0
    look_aways = 0
    head_turns = 0
    no_face = 0
    max_yaw = 0.0
    max_pitch = 0.0
    events: list[ProctorEventItem] = []
    last_look_away_ts = -10.0
    last_head_turn_ts = -10.0
    for raw_row in reader:
        row = {k.strip(): (v.strip() if v else "") for k, v in raw_row.items() if k}
        frames += 1
        success = row.get("success", "1") in ("1", "true", "True")
        confidence = float(row.get("confidence") or 0.0)
        ts = float(row.get("timestamp") or frames * 0.5)
        pose_rx_deg = abs(math.degrees(float(row.get("pose_Rx") or 0.0)))
        pose_ry_deg = math.degrees(float(row.get("pose_Ry") or 0.0))
        pose_rz_deg = math.degrees(float(row.get("pose_Rz") or 0.0))
        gaze_x = float(row.get("gaze_angle_x") or 0.0)
        gaze_y = float(row.get("gaze_angle_y") or 0.0)
        max_yaw = max(max_yaw, abs(pose_ry_deg))
        max_pitch = max(max_pitch, pose_rx_deg)
        if not success or confidence < 0.45:
            no_face += 1
            continue
        is_head_turn = abs(pose_ry_deg) >= 21.0 or pose_rx_deg >= 19.0
        is_gaze_away = abs(gaze_x) >= 0.34 or abs(gaze_y) >= 0.30
        if is_head_turn:
            head_turns += 1
            if ts - last_head_turn_ts >= 3.5 and len(events) < 40:
                direction = "left" if pose_ry_deg < 0 else "right"
                events.append(
                    ProctorEventItem(
                        turn_index=turn_index,
                        event_type="head_turn",
                        severity="medium",
                        confidence=min(1.0, max(0.5, confidence)),
                        detail=f"Head turned {direction} ({abs(pose_ry_deg):.0f}° yaw)",
                        metrics={
                            "pose_Rx": round(math.radians(pose_rx_deg), 3),
                            "pose_Ry": round(math.radians(pose_ry_deg), 3),
                            "pose_Rz": round(math.radians(pose_rz_deg), 3),
                            "gaze_angle_x": round(gaze_x, 3),
                            "gaze_angle_y": round(gaze_y, 3),
                            "confidence": round(confidence, 3),
                            "face_count": 1,
                        },
                    )
                )
                last_head_turn_ts = ts
        elif is_gaze_away:
            look_aways += 1
            if ts - last_look_away_ts >= 3.5 and len(events) < 40:
                direction = "right" if gaze_x > 0 else "left"
                events.append(
                    ProctorEventItem(
                        turn_index=turn_index,
                        event_type="look_away",
                        severity="medium",
                        confidence=min(1.0, max(0.5, confidence)),
                        detail=f"Off-screen eye gaze ({direction})",
                        metrics={
                            "pose_Rx": round(math.radians(pose_rx_deg), 3),
                            "pose_Ry": round(math.radians(pose_ry_deg), 3),
                            "pose_Rz": round(math.radians(pose_rz_deg), 3),
                            "gaze_angle_x": round(gaze_x, 3),
                            "gaze_angle_y": round(gaze_y, 3),
                            "confidence": round(confidence, 3),
                            "face_count": 1,
                        },
                    )
                )
                last_look_away_ts = ts
        else:
            on_screen += 1
    snapshot = ProctorSnapshot(
        frames_analyzed=frames,
        on_screen_frames=on_screen,
        look_away_events=look_aways,
        head_turn_events=head_turns,
        no_face_events=no_face,
        max_yaw_deg=round(max_yaw, 1),
        max_pitch_deg=round(max_pitch, 1),
    )
    return snapshot, events
def run_openface_on_media(media_path: str, settings: Settings, turn_index: int = 0) -> Optional[tuple[ProctorSnapshot, list[ProctorEventItem]]]:
    binary = resolve_openface_binary(settings)
    if not binary or not os.path.exists(media_path):
        return None
    with tempfile.TemporaryDirectory() as tmp_dir:
        proc = subprocess.run(
            [binary, "-f", media_path, "-out_dir", tmp_dir, "-pose", "-gaze"],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        if proc.returncode != 0:
            return None
        csv_files = list(Path(tmp_dir).glob("*.csv"))
        if not csv_files:
            return None
        return parse_openface_csv(csv_files[0].read_text(encoding="utf-8", errors="ignore"), turn_index=turn_index)
_DATA_URL_RE = re.compile(r"^data:(image/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$", re.IGNORECASE)
def decode_snapshot_data_url(data_url: Optional[str]) -> Optional[tuple[bytes, str]]:
    if not data_url or not isinstance(data_url, str):
        return None
    match = _DATA_URL_RE.match(data_url.strip())
    if not match:
        return None
    mime_raw = match.group(1).lower()
    content_type = "image/jpeg" if mime_raw == "image/jpg" else mime_raw
    b64_payload = re.sub(r"\s+", "", match.group(2))
    try:
        raw_bytes = base64.b64decode(b64_payload, validate=True)
    except Exception:
        return None
    if not raw_bytes or len(raw_bytes) > 102400:
        return None
    return raw_bytes, content_type
def sanitize_observation_text(text: str) -> str:
    cleaned = str(text or "").strip()
    if not cleaned:
        return ""
    lowered = cleaned.lower()
    if "cheat" in lowered or "violat" in lowered or "warning" in lowered or "strike" in lowered:
        return "Session paused after repeated off-screen focus or environment interruptions."
    return cleaned
def merge_proctoring_summary(
    existing: Optional[dict[str, Any]],
    incoming: ProctorSnapshot,
    captures: Optional[list[dict[str, Any]]] = None,
) -> dict[str, Any]:
    prev = existing if isinstance(existing, dict) else {}
    devices: list[str] = list(dict.fromkeys([*(prev.get("detected_devices") or []), *incoming.detected_devices]))[:12]
    strike_count = max(int(prev.get("strike_count") or 0), incoming.strike_count)
    caught = bool(prev.get("caught_cheating") or incoming.caught_cheating or strike_count > 5)
    reason = sanitize_observation_text(incoming.violation_reason or str(prev.get("violation_reason") or ""))
    if caught and not reason:
        reason = "Session paused after repeated off-screen focus or environment interruptions."
    merged_captures = captures if captures is not None else list(prev.get("captures") or [])
    return {
        "frames_analyzed": max(int(prev.get("frames_analyzed") or 0), incoming.frames_analyzed),
        "on_screen_frames": max(int(prev.get("on_screen_frames") or 0), incoming.on_screen_frames),
        "look_away_events": max(int(prev.get("look_away_events") or 0), incoming.look_away_events),
        "head_turn_events": max(int(prev.get("head_turn_events") or 0), incoming.head_turn_events),
        "device_detections": max(int(prev.get("device_detections") or 0), incoming.device_detections),
        "multi_face_events": max(int(prev.get("multi_face_events") or 0), incoming.multi_face_events),
        "no_face_events": max(int(prev.get("no_face_events") or 0), incoming.no_face_events),
        "tab_switches": max(int(prev.get("tab_switches") or 0), incoming.tab_switches),
        "clipboard_pastes": max(int(prev.get("clipboard_pastes") or 0), incoming.clipboard_pastes),
        "fullscreen_exits": max(int(prev.get("fullscreen_exits") or 0), incoming.fullscreen_exits),
        "overlay_events": max(int(prev.get("overlay_events") or 0), incoming.overlay_events),
        "strike_count": strike_count,
        "caught_cheating": caught,
        "violation_reason": reason,
        "max_yaw_deg": round(max(float(prev.get("max_yaw_deg") or 0.0), incoming.max_yaw_deg), 1),
        "max_pitch_deg": round(max(float(prev.get("max_pitch_deg") or 0.0), incoming.max_pitch_deg), 1),
        "detected_devices": devices,
        "captures": merged_captures[-12:],
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
def build_integrity_report_summary(
    summary_raw: Optional[dict[str, Any]],
    events: list[dict[str, Any]],
    answered_turns: list[dict[str, Any]],
    openface_binary_present: bool = False,
    captures_raw: Optional[list[dict[str, Any]]] = None,
) -> IntegrityReportSummary:
    summary = summary_raw if isinstance(summary_raw, dict) else {}
    frames = int(summary.get("frames_analyzed") or 0)
    on_screen = int(summary.get("on_screen_frames") or 0)
    eye_pct = round((on_screen / frames) * 100.0, 1) if frames > 0 else 100.0
    look_away = int(summary.get("look_away_events") or sum(1 for e in events if e.get("event_type") == "look_away"))
    head_turn = int(summary.get("head_turn_events") or sum(1 for e in events if e.get("event_type") == "head_turn"))
    device_count = int(summary.get("device_detections") or sum(1 for e in events if e.get("event_type") == "device_detected"))
    multi_face = int(summary.get("multi_face_events") or sum(1 for e in events if e.get("event_type") == "multiple_faces"))
    no_face = int(summary.get("no_face_events") or sum(1 for e in events if e.get("event_type") == "no_face"))
    tab_switches = int(summary.get("tab_switches") or sum(1 for e in events if e.get("event_type") == "tab_switch"))
    pastes = int(summary.get("clipboard_pastes") or sum(1 for e in events if e.get("event_type") == "clipboard_paste"))
    fullscreen_exits = int(summary.get("fullscreen_exits") or sum(1 for e in events if e.get("event_type") == "fullscreen_exit"))
    overlay_events = int(summary.get("overlay_events") or sum(1 for e in events if e.get("event_type") == "screen_overlay"))
    computed_strikes = look_away + head_turn + device_count + multi_face + no_face + tab_switches + pastes + fullscreen_exits + overlay_events
    strike_count = max(int(summary.get("strike_count") or 0), computed_strikes)
    caught_cheating = bool(summary.get("caught_cheating") or strike_count > 5)
    detected_devices = list(summary.get("detected_devices") or [])
    for e in events:
        if e.get("event_type") == "device_detected":
            label = (e.get("metrics") or {}).get("detected_label")
            if label and label not in detected_devices:
                detected_devices.append(str(label))
    auth_items = [
        (t.get("authenticity") or (t.get("evaluation") or {}).get("authenticity"))
        for t in answered_turns
    ]
    auth_items = [item for item in auth_items if isinstance(item, dict)]
    if auth_items:
        avg_human = round(sum(float(a.get("human_likelihood", 100.0)) for a in auth_items) / len(auth_items), 1)
        peak_plagiarism = round(max(float(a.get("plagiarism_score", 0.0)) for a in auth_items), 1)
    else:
        avg_human = 100.0
        peak_plagiarism = 0.0
    ai_class: str = "human"
    if avg_human < 50.0:
        ai_class = "likely_ai"
    elif avg_human < 75.0:
        ai_class = "mixed"
    penalty = (
        min(20.0, look_away * 2.5)
        + min(18.0, head_turn * 2.5)
        + min(35.0, device_count * 18.0)
        + min(25.0, multi_face * 15.0)
        + min(10.0, no_face * 2.5)
        + min(24.0, tab_switches * 8.0)
        + min(25.0, pastes * 12.0)
        + min(30.0, fullscreen_exits * 12.0)
        + min(30.0, overlay_events * 15.0)
        + max(0.0, (100.0 - avg_human) * 0.35)
        + peak_plagiarism * 0.30
    )
    if caught_cheating:
        penalty = max(penalty, 75.0)
    integrity_score = round(max(0.0, min(100.0, 100.0 - penalty)), 1)
    findings: list[str] = []
    if caught_cheating:
        findings.append("Session paused automatically after repeated off-screen focus or environment interruptions.")
    if fullscreen_exits > 0:
        findings.append("Fullscreen mode was exited during the session.")
    if overlay_events > 0:
        findings.append("Screen-on-screen overlay, extension frame, or Picture-in-Picture activity appeared.")
    if device_count > 0:
        labels = ", ".join(detected_devices) if detected_devices else "external device"
        findings.append(f"External device visible on camera ({labels}).")
    if look_away > 0 or head_turn > 0:
        findings.append(f"Candidate looked away or turned away from screen ({eye_pct:.0f}% on-screen alignment).")
    if multi_face > 0:
        findings.append("Multiple faces appeared in the camera frame.")
    if no_face > 0:
        findings.append("Candidate moved out of the camera frame.")
    if tab_switches > 0:
        findings.append("Interview window or browser tab lost focus.")
    if pastes > 0:
        findings.append("Clipboard text pasted into a typed answer.")
    if ai_class != "human":
        findings.append(f"Response style suggests {ai_class.replace('_', ' ')} assistance ({avg_human:.0f}% human score).")
    if peak_plagiarism >= 25.0:
        findings.append(f"Elevated similarity / phrase overlap detected (up to {peak_plagiarism:.0f}%).")
    if not findings:
        findings.append("Consistent on-screen attention, clear framing, and authentic spoken responses.")
    status_label: str = "clean"
    if caught_cheating or integrity_score < 60.0 or device_count > 0 or multi_face > 0 or fullscreen_exits > 0 or overlay_events > 0 or ai_class == "likely_ai" or peak_plagiarism >= 45.0:
        status_label = "flagged"
    elif integrity_score < 85.0 or look_away >= 3 or head_turn >= 3 or tab_switches >= 2 or ai_class == "mixed":
        status_label = "attention_needed"
    termination_banner = (
        sanitize_observation_text(str(summary.get("violation_reason") or "")) or "Session paused after repeated off-screen focus or environment interruptions."
        if caught_cheating
        else None
    )
    merged_capture_dicts: list[dict[str, Any]] = []
    seen_capture_keys: set[str] = set()
    persisted_captures = [*(captures_raw or []), *(summary.get("captures") or [])]
    for raw_cap in persisted_captures:
        if not isinstance(raw_cap, dict):
            continue
        img_url = str(raw_cap.get("image_url") or "")
        occ = str(raw_cap.get("occurred_at") or "")
        key = img_url if img_url.startswith("http") else f"{occ}|{img_url[:80]}|{raw_cap.get('event_type') or ''}"
        if not img_url or key in seen_capture_keys:
            continue
        seen_capture_keys.add(key)
        merged_capture_dicts.append(raw_cap)
    at_capture_cap = len(merged_capture_dicts) >= 12
    if not at_capture_cap:
        for e in events:
            img_url = str(e.get("snapshot_url") or (e.get("metrics") or {}).get("snapshot_url") or "")
            if not img_url:
                continue
            occ = str(e.get("occurred_at") or "")
            key = img_url if img_url.startswith("http") else f"{occ}|{img_url[:80]}|{e.get('event_type') or ''}"
            if key in seen_capture_keys:
                continue
            seen_capture_keys.add(key)
            merged_capture_dicts.append(
                {
                    "turn_index": int(e.get("turn_index") or 0),
                    "event_type": str(e.get("event_type") or "look_away"),
                    "detail": str(e.get("detail") or ""),
                    "image_url": img_url,
                    "occurred_at": occ,
                }
            )
    captures_out = [
        ProctorCaptureItem(
            turn_index=int(c.get("turn_index") or 0),
            event_type=str(c.get("event_type") or "look_away"),
            detail=sanitize_observation_text(str(c.get("detail") or "")) or str(c.get("detail") or ""),
            image_url=str(c.get("image_url") or ""),
            occurred_at=str(c.get("occurred_at") or ""),
        )
        for c in merged_capture_dicts[:12]
    ]
    surviving_urls = {c.image_url for c in captures_out if c.image_url}
    cap_by_key: dict[str, str] = {
        f"{c.occurred_at}|{c.event_type}": c.image_url for c in captures_out if c.image_url
    }
    timeline: list[IntegrityTimelineEvent] = []
    for e in events[:24]:
        occ = str(e.get("occurred_at") or "")
        ev_type = str(e.get("event_type") or "event")
        raw_snap_url = (
            str(e.get("snapshot_url") or (e.get("metrics") or {}).get("snapshot_url") or "")
            or cap_by_key.get(f"{occ}|{ev_type}")
            or ""
        )
        snap_url = raw_snap_url if (not at_capture_cap or raw_snap_url in surviving_urls) else None
        timeline.append(
            IntegrityTimelineEvent(
                turn_index=int(e.get("turn_index") or 0),
                event_type=ev_type,
                severity=str(e.get("severity") or "low"),
                detail=str(e.get("detail") or ""),
                occurred_at=occ,
                snapshot_url=snap_url or None,
            )
        )
    engine_label = (
        "OpenFace FeatureExtraction + Client Vision (Pose, Gaze & Object)"
        if openface_binary_present
        else "OpenFace Schema + Client Vision (Pose, Gaze & Object)"
    )
    return IntegrityReportSummary(
        integrity_score=integrity_score,
        status=status_label,
        tracking_engine=engine_label,
        eye_contact_percent=eye_pct,
        look_away_count=look_away,
        head_turn_count=head_turn,
        device_detections=device_count,
        detected_devices=detected_devices[:8],
        multiple_faces_count=multi_face,
        no_face_count=no_face,
        tab_switches=tab_switches,
        clipboard_pastes=pastes,
        fullscreen_exits=fullscreen_exits,
        overlay_events=overlay_events,
        strike_count=strike_count,
        caught_cheating=caught_cheating,
        termination_banner=termination_banner,
        human_authenticity_percent=avg_human,
        ai_response_classification=ai_class,
        plagiarism_score=peak_plagiarism,
        flagged_findings=findings[:8],
        timeline_events=timeline,
        captures=captures_out,
    )
