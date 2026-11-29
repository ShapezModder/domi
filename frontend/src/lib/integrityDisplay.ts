import type { IntegrityReportSummary } from "./types";
export interface ObservationEntry {
  turnIndex: number;
  eventType: string;
  eventLabel: string;
  detail: string;
  severity: string;
  occurredAt: string;
  imageUrl?: string;
}
const EVENT_LABELS: Record<string, string> = {
  look_away: "Suspected off-screen gaze",
  head_turn: "Suspected head turn",
  device_detected: "Suspected external object",
  multiple_faces: "Suspected multiple faces",
  no_face: "Face possibly out of frame",
  tab_switch: "Tab or window focus shift",
  clipboard_paste: "Clipboard paste logged",
  fullscreen_exit: "Fullscreen exited",
  screen_overlay: "Screen overlay / extension",
};
export function formatEventLabel(eventType: string): string {
  return EVENT_LABELS[eventType] || "Unconfirmed model observation";
}
export function sanitizeExecutiveSummary(text: string): string {
  const cleaned = (text || "").trim();
  if (!cleaned) return "";
  return cleaned.replace(
    /^(CAUGHT VIOLATING TERMS|CAUGHT CHEATING|SESSION PAUSED\s*·\s*FOCUS & ENVIRONMENT NOTICE)\s*:\s*/i,
    ""
  );
}
export function sanitizeAuditLine(text: string): string {
  const cleaned = (text || "").trim();
  if (!cleaned) return "";
  const lower = cleaned.toLowerCase();
  if (
    lower.includes("cheat") ||
    lower.includes("violat") ||
    lower.includes("proctoring warning") ||
    lower.includes("proctoring strike") ||
    lower.includes("session paused")
  ) {
    return "Unconfirmed automated model doubt logged; verify manually using captured photos.";
  }
  return cleaned;
}
export function buildObservationEntries(integrity?: IntegrityReportSummary | null): ObservationEntry[] {
  if (!integrity) return [];
  const entries: ObservationEntry[] = [];
  const seen = new Set<string>();
  const addEntry = (candidate: ObservationEntry) => {
    const key = `${candidate.turnIndex}|${candidate.eventType}|${candidate.occurredAt.slice(0, 19)}`;
    if (seen.has(key)) {
      const existing = entries.find(
        (e) => `${e.turnIndex}|${e.eventType}|${e.occurredAt.slice(0, 19)}` === key
      );
      if (existing && !existing.imageUrl && candidate.imageUrl) {
        existing.imageUrl = candidate.imageUrl;
      }
      return;
    }
    seen.add(key);
    entries.push(candidate);
  };
  for (const cap of integrity.captures || []) {
    addEntry({
      turnIndex: cap.turn_index || 0,
      eventType: cap.event_type || "look_away",
      eventLabel: formatEventLabel(cap.event_type || "look_away"),
      detail: sanitizeAuditLine(cap.detail || "") || formatEventLabel(cap.event_type || "look_away"),
      severity: cap.event_type === "device_detected" || cap.event_type === "multiple_faces" || cap.event_type === "fullscreen_exit" ? "high" : "medium",
      occurredAt: cap.occurred_at || "",
      imageUrl: cap.image_url || undefined,
    });
  }
  for (const ev of integrity.timeline_events || []) {
    addEntry({
      turnIndex: ev.turn_index || 0,
      eventType: ev.event_type || "event",
      eventLabel: formatEventLabel(ev.event_type || "event"),
      detail: sanitizeAuditLine(ev.detail || "") || formatEventLabel(ev.event_type || "event"),
      severity: ev.severity || "low",
      occurredAt: ev.occurred_at || "",
      imageUrl: ev.snapshot_url || undefined,
    });
  }
  return entries.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
}
export function formatCaptureTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}