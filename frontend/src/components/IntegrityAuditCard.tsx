"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  buildObservationEntries,
  formatCaptureTime,
  sanitizeAuditLine,
  type ObservationEntry,
} from "@/lib/integrityDisplay";
import { useScrollLock } from "@/lib/useScrollLock";
import type { IntegrityReportSummary } from "@/lib/types";
const STATUS_STYLES: Record<IntegrityReportSummary["status"], { label: string; cls: string }> = {
  clean: {
    label: "Clear · No Model Doubts",
    cls: "border-emerald-200 bg-emerald-50 text-status-pass",
  },
  attention_needed: {
    label: "Unconfirmed Model Doubts · Verify Photos",
    cls: "border-amber-200 bg-amber-50 text-status-warn",
  },
  flagged: {
    label: "Unconfirmed Model Flags · Manual Review",
    cls: "border-amber-200 bg-amber-50 text-status-warn",
  },
};
const AI_CLASS_LABELS: Record<IntegrityReportSummary["ai_response_classification"], string> = {
  human: "Human Spoken / Original",
  mixed: "Mixed / Rehearsed Signals",
  likely_ai: "Likely AI-Assisted / Scripted",
};
export function IntegrityAuditCard({ integrity }: { integrity?: IntegrityReportSummary | null }) {
  const [selectedCapture, setSelectedCapture] = useState<ObservationEntry | null>(null);
  useScrollLock(Boolean(selectedCapture));
  useEffect(() => {
    if (!selectedCapture) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedCapture(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedCapture]);
  if (!integrity) return null;
  const badge = STATUS_STYLES[integrity.status] || STATUS_STYLES.clean;
  const entries = buildObservationEntries(integrity);
  const hasPhotos = entries.some((entry) => Boolean(entry.imageUrl));
  const cleanFindings = integrity.flagged_findings
    .map((item) => sanitizeAuditLine(item))
    .filter(Boolean);
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
            Session Focus, Camera &amp; Authenticity Review
          </p>
          <h2 className="mt-1 text-lg font-semibold text-ink-primary">
            Screen attention, captured snapshots &amp; response originality
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">{integrity.tracking_engine}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${badge.cls}`}>
            {badge.label}
          </span>
          <div className="rounded-xl border border-line bg-accent-tint px-4 py-2 text-center">
            <div className="font-mono text-xl font-semibold tabular-nums text-accent">
              {integrity.integrity_score.toFixed(0)}%
            </div>
            <div className="text-[11px] font-medium text-ink-secondary">Focus Index</div>
          </div>
        </div>
      </div>
      {(entries.length > 0 || integrity.status !== "clean") && (
        <div role="note" className="mt-4 rounded-xl border border-amber-300 bg-amber-50/75 p-4 text-xs leading-relaxed text-ink-primary">
          <p className="font-semibold text-amber-900">
            Unconfirmed Automated Observations — Confirm Manually With Photos
          </p>
          <p className="mt-1 text-amber-900/85">
            These flags are not confirmed violations. Our browser vision model only marked possible gaze shifts or environment moments of doubt without interrupting the candidate. Inspect the captured snapshots alongside each item to confirm manually.
          </p>
        </div>
      )}
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-inset/70 p-4">
          <p className="text-xs text-ink-muted">Screen Focus Alignment</p>
          <p className="mt-1 font-mono text-lg font-semibold text-ink-primary">
            {integrity.eye_contact_percent.toFixed(0)}% on-screen
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary">
            {integrity.look_away_count > 0 || integrity.head_turn_count > 0
              ? "Off-screen gaze or head turns observed"
              : "Eyes stayed centered on screen"}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-inset/70 p-4">
          <p className="text-xs text-ink-muted">Camera &amp; Environment</p>
          <p className="mt-1 font-mono text-base font-semibold text-ink-primary">
            {integrity.detected_devices.length > 0
              ? integrity.detected_devices.join(", ")
              : integrity.fullscreen_exits > 0 || integrity.tab_switches > 0 || integrity.overlay_events > 0
                ? "Window shift noted"
                : "Clear framing"}
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary">
            {integrity.detected_devices.length > 0
              ? "External device spotted in camera view"
              : "No phones, overlays, or extra faces"}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-inset/70 p-4">
          <p className="text-xs text-ink-muted">Originality &amp; Overlap</p>
          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-ink-primary">
              {AI_CLASS_LABELS[integrity.ai_response_classification]}
            </p>
            <span className="font-mono text-xs font-semibold text-accent">
              {integrity.human_authenticity_percent.toFixed(0)}% human
            </span>
          </div>
          <p className="mt-0.5 text-xs text-ink-secondary">
            {integrity.plagiarism_score.toFixed(0)}% phrase overlap across responses
          </p>
        </div>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-line bg-canvas p-4 lg:col-span-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            Focus &amp; Originality Summary
          </p>
          <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink-primary">
            {cleanFindings.map((finding, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span>{finding}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-line bg-canvas p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              Captured Snapshots &amp; Unconfirmed Model Doubts
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {entries.length > 0 && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-mono text-[10px] font-medium text-amber-900">
                  Not Confirmed · Verify Photo
                </span>
              )}
              {hasPhotos && (
                <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 font-mono text-[10px] font-medium text-accent">
                  Stored in Supabase
                </span>
              )}
            </div>
          </div>
          {entries.length === 0 ? (
            <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
              No off-screen gaze shifts, external devices, or window interruptions were recorded during this session.
            </p>
          ) : (
            <ul className="mt-3 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
              {entries.map((entry, idx) => (
                <li
                  key={`${entry.occurredAt}-${idx}`}
                  className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:flex-row sm:items-start"
                >
                  {entry.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setSelectedCapture(entry)}
                      className="group relative aspect-video w-full shrink-0 overflow-hidden rounded-lg border border-line bg-inset sm:w-36"
                      aria-label={`View snapshot for Question ${entry.turnIndex + 1}: ${entry.eventLabel}`}
                    >
                      <Image
                        src={entry.imageUrl}
                        alt={`Camera capture during Question ${entry.turnIndex + 1}: ${entry.eventLabel}`}
                        width={320}
                        height={180}
                        unoptimized
                        className="h-full w-full object-cover"
                      />
                    </button>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                        <span className="rounded bg-accent-tint px-1.5 py-0.5 font-mono text-[10px] text-accent">
                          Q{entry.turnIndex + 1}
                        </span>
                        <span>{entry.eventLabel}</span>
                      </span>
                      {entry.occurredAt && (
                        <span className="font-mono text-[11px] text-ink-muted">
                          {formatCaptureTime(entry.occurredAt)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{entry.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {selectedCapture &&
        selectedCapture.imageUrl &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Captured session snapshot"
            onClick={() => setSelectedCapture(null)}
            className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden overscroll-contain bg-black/70 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl overflow-hidden rounded-[24px] border border-line bg-surface p-4 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                    Question {selectedCapture.turnIndex + 1} · {selectedCapture.eventLabel}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-secondary">{selectedCapture.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCapture(null)}
                  aria-label="Close snapshot preview"
                  className="rounded-full border border-line bg-inset px-3.5 py-1.5 text-xs font-medium text-ink-primary hover:bg-surface"
                >
                  Close
                </button>
              </div>
              <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-inset">
                <Image
                  src={selectedCapture.imageUrl}
                  alt={selectedCapture.detail}
                  width={640}
                  height={360}
                  unoptimized
                  className="h-auto w-full object-contain"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}