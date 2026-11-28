import type { SpeechMetrics } from "./types";
const FILLER_PATTERNS = [
  "you know",
  "sort of",
  "kind of",
  "basically",
  "actually",
  "literally",
  "um",
  "uh",
  "er",
  "ah",
  "like",
];
export interface AcousticPauseTelemetry {
  durationSeconds: number;
  speakingSeconds: number;
  shortPauses: number;
  longPauses: number;
  volumeStabilityScore: number;
}
export function analyzeSpeechMetrics(
  transcript: string,
  acoustic: AcousticPauseTelemetry,
  inputMode: "voice" | "text"
): SpeechMetrics {
  const cleaned = transcript.trim();
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const effectiveMinutes = Math.max(acoustic.speakingSeconds / 60, acoustic.durationSeconds / 60, 0.08);
  const wpm = inputMode === "voice" && wordCount > 0 ? Math.min(350, Math.round(wordCount / effectiveMinutes)) : 0;
  const lower = cleaned.toLowerCase();
  const fillerDetected: string[] = [];
  let fillerCount = 0;
  for (const phrase of FILLER_PATTERNS) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "gi");
    const matches = lower.match(regex);
    if (matches && matches.length > 0) {
      fillerCount += matches.length;
      if (!fillerDetected.includes(phrase)) {
        fillerDetected.push(phrase);
      }
    }
  }
  const stutterExamples: string[] = [];
  let stutterCount = 0;
  const repeatRegex = /\b([a-zA-Z]{1,16})(?:\s+|-)(\1)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = repeatRegex.exec(cleaned)) !== null) {
    stutterCount += 1;
    if (stutterExamples.length < 8) {
      stutterExamples.push(match[0]);
    }
  }
  return {
    duration_seconds: Number(acoustic.durationSeconds.toFixed(1)),
    speaking_seconds: Number(acoustic.speakingSeconds.toFixed(1)),
    word_count: wordCount,
    words_per_minute: Number(wpm.toFixed(1)),
    short_pauses_800ms_to_2000ms: acoustic.shortPauses,
    long_pauses_over_2000ms: acoustic.longPauses,
    filler_word_count: fillerCount,
    filler_words_detected: fillerDetected.slice(0, 12),
    stutter_or_repetition_count: stutterCount,
    stutter_examples: stutterExamples,
    volume_stability_score: Number(Math.max(0, Math.min(1, acoustic.volumeStabilityScore)).toFixed(2)),
    input_mode: inputMode,
  };
}
