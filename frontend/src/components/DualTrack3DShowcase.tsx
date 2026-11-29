"use client";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { PublicCtaLink } from "./PublicCtaLink";
import { IsometricCube3D, SpatialTiltFrame, useDesktop3D } from "./Spatial3DPrimitives";
const STUDENT_STAGES = [
  {
    id: "ocr",
    label: "01 · Resume Scan",
    badge: "0 bytes uploaded",
    title: "Private in-browser resume read",
    metric: "Private on-device",
    rows: [
      ["Extracted Stack", "Next.js · FastAPI · SQL"],
      ["Project Claim", "CampusRide Queue Engine"],
      ["Privacy Status", "Raw PDF stays in tab"],
    ],
  },
  {
    id: "voice",
    label: "02 · Maya Voice",
    badge: "Live cross-question",
    title: "Hands-free spoken interview",
    metric: "138 WPM · Steady",
    rows: [
      ["Maya Probe", "Preventing race writes on confirm"],
      ["Speech Fluency", "0 filler words · clear pauses"],
      ["Turn Telemetry", "Phase 02 · Resume Deep Dive"],
    ],
  },
  {
    id: "credential",
    label: "03 · QR Proof",
    badge: "HMAC-SHA256",
    title: "Verifiable readiness badge",
    metric: "9.1 / 10 Readiness",
    rows: [
      ["Public Handle", "/u/your-handle"],
      ["Verification", "/verify/code · Tamper-proof"],
      ["Cost to Practice", "First free + Groq unlimited"],
    ],
  },
] as const;
const ENTERPRISE_STAGES = [
  {
    id: "brand",
    label: "01 · Co-Brand",
    badge: "Org Groq Key",
    title: "Organization desk & quota",
    metric: "Unlocked · $0 Fee",
    rows: [
      ["Co-Branded Header", "Your Logo × domi"],
      ["Execution Quota", "Runs on your Groq API key"],
      ["Candidate Login", "Zero password or signup"],
    ],
  },
  {
    id: "invite",
    label: "02 · IST Link",
    badge: "UTC+05:30 Lock",
    title: "Scheduled candidate invite",
    metric: "1 or 2 Attempts",
    rows: [
      ["Invite Route", "/invite/domi-94a..."],
      ["Schedule Control", "Optional lock until IST time"],
      ["Resume Check", "Required before starting"],
    ],
  },
  {
    id: "dossier",
    label: "03 · Dossier",
    badge: "Photo Verified",
    title: "Human-verified candidate audit",
    metric: "8.9 / 10 Latest",
    rows: [
      ["Live Experience", "Zero disruptive screen alerts"],
      ["Snapshot Strip", "Not Confirmed · Verify Photo"],
      ["Attempt Closure", "Reopened links show report only"],
    ],
  },
] as const;
const WAVE_DELAYS = [0, 0.14, 0.28, 0.08, 0.36, 0.2, 0.12, 0.3];
export function DualTrack3DShowcase() {
  const [studentIdx, setStudentIdx] = useState(1);
  const [enterpriseIdx, setEnterpriseIdx] = useState(1);
  const reduced = useReducedMotion();
  const desktop3D = useDesktop3D();
  const activeStudent = STUDENT_STAGES[studentIdx];
  const activeEnterprise = ENTERPRISE_STAGES[enterpriseIdx];
  return (
    <section aria-labelledby="dual-track-heading" className="space-y-8 overflow-x-clip">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
            Two Dedicated Experiences
          </p>
          <h2
            id="dual-track-heading"
            className="mt-2 text-3xl font-semibold tracking-tight text-ink-primary sm:text-4xl"
          >
            Built for students mastering interviews and teams hiring them.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-secondary">
            Move across either 3D workspace stage below to preview how candidates practice locally and how enterprise recruiters run co-branded, zero-login spoken screens.
          </p>
        </div>
        <Link
          href="/for-enterprise"
          prefetch
          className="inline-flex h-10 items-center gap-2 rounded-full border border-[#2563eb]/30 bg-[#eff6ff] px-4 text-xs font-semibold text-[#1d4ed8] transition-colors hover:border-[#2563eb] hover:bg-[#dbeafe]"
        >
          <span>Full Enterprise Feature Guide</span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        <article className="fy-card flex flex-col justify-between p-5 sm:p-7">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-accent-tint px-3 py-1 font-mono text-xs font-semibold text-accent">
                Track A · Students &amp; Candidates
              </span>
              <span className="font-mono text-xs text-ink-muted">First interview free</span>
            </div>
            <SpatialTiltFrame className="py-1 sm:py-2">
              <div
                style={desktop3D ? { transformStyle: "preserve-3d" } : undefined}
                className="relative rounded-2xl border border-[#1d7347]/20 bg-gradient-to-br from-[#eaf4ee] via-white to-[#f6f8f7] p-3.5 shadow-[0_18px_40px_-20px_rgba(22,91,56,0.22)] sm:p-5 sm:shadow-[0_24px_48px_-22px_rgba(22,91,56,0.28)]"
              >
                <div
                  style={desktop3D ? { transform: "translateZ(28px)" } : undefined}
                  className="mb-3.5 flex items-center justify-between gap-2.5 sm:mb-4 sm:gap-3"
                >
                  <div className="flex flex-wrap gap-1.5">
                    {STUDENT_STAGES.map((stage, idx) => (
                      <button
                        key={stage.id}
                        type="button"
                        onClick={() => setStudentIdx(idx)}
                        className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold transition-all ${
                          idx === studentIdx
                            ? "bg-accent text-white shadow-sm"
                            : "border border-line bg-white/95 text-ink-secondary hover:border-accent/40 hover:text-ink-primary"
                        }`}
                      >
                        {stage.label}
                      </button>
                    ))}
                  </div>
                  <div className="hidden shrink-0 sm:block">
                    <IsometricCube3D variant="emerald" faces={["CV", "VOICE", "6X", "QR", "AI", "WPM"]} size={40} />
                  </div>
                </div>
                <div style={desktop3D ? { transform: "translateZ(0px)", transformStyle: "preserve-3d" } : undefined}>
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeStudent.id}
                      initial={reduced ? undefined : desktop3D ? { opacity: 0, rotateX: 8, y: 8 } : { opacity: 0 }}
                      animate={reduced ? undefined : desktop3D ? { opacity: 1, rotateX: 0, y: 0 } : { opacity: 1 }}
                      exit={reduced ? undefined : desktop3D ? { opacity: 0, rotateX: -8, y: -8 } : { opacity: 0 }}
                      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                      className="rounded-xl border border-line bg-white p-3.5 shadow-[0_10px_24px_-14px_rgba(19,26,21,0.16)] sm:p-4 sm:shadow-[0_14px_30px_-14px_rgba(19,26,21,0.18)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                        <div>
                          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                            {activeStudent.badge}
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-ink-primary">{activeStudent.title}</p>
                        </div>
                        <span className="rounded-lg bg-accent-tint px-2.5 py-1 font-mono text-xs font-semibold text-accent">
                          {activeStudent.metric}
                        </span>
                      </div>
                      <div className="mt-3 space-y-2">
                        {activeStudent.rows.map(([k, v]) => (
                          <div key={k} className="flex items-center justify-between gap-3 rounded-lg bg-inset px-3 py-2 text-xs">
                            <span className="text-ink-muted">{k}</span>
                            <span className="text-right font-mono font-medium text-ink-primary">{v}</span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-line pt-3">
                        <div className="flex h-5 items-end gap-1" aria-hidden="true">
                          {WAVE_DELAYS.map((d, i) => (
                            <span
                              key={i}
                              style={{ animationDelay: `${d}s` }}
                              className="domi-wave-bar h-5 w-1 rounded-full bg-accent/80"
                            />
                          ))}
                        </div>
                        <span className="font-mono text-[11px] text-ink-secondary">
                          Maya live voice loop active
                        </span>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
                <div
                  style={desktop3D ? { transform: "translateZ(30px)" } : undefined}
                  className="mt-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="rounded-full border border-[#1d7347]/25 bg-white px-3 py-1 font-mono text-[11px] font-semibold text-accent shadow-sm">
                    Resume-Calibrated &amp; Private
                  </span>
                  <span className="rounded-full border border-line bg-white px-3 py-1 font-mono text-[11px] font-medium text-ink-secondary shadow-sm">
                    Shareable /u/[username]
                  </span>
                </div>
              </div>
            </SpatialTiltFrame>
            <div>
              <h3 className="text-2xl font-semibold tracking-tight text-ink-primary">
                For Students &amp; Job Seekers
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                Practice 1-on-1 spoken interviews anchored to your actual resume projects, get WPM and filler feedback, and publish cryptographically verified reports.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-ink-secondary">
                <li className="flex items-center gap-2.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span>First mock interview free, plus unlimited practice with a Groq key</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span>Six-signal scoring matrix with exact turn rewrite examples</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span>Client-side PDF resume extraction keeps source files on-device</span>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-5">
            <PublicCtaLink
              authHref="/interview/setup"
              guestHref="/auth"
              authLabel="Start mock interview"
              guestLabel="Start student prep free"
              className="fy-primary inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-semibold"
            />
            <Link
              href="/how-it-works"
              prefetch
              className="fy-ghost inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-semibold"
            >
              Student workflow
            </Link>
          </div>
        </article>
        <article className="fy-card flex flex-col justify-between p-5 sm:p-7">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-[#2563eb]/10 px-3 py-1 font-mono text-xs font-semibold text-[#1d4ed8]">
                Track B · Enterprise &amp; Recruiters
              </span>
              <span className="font-mono text-xs text-ink-muted">No candidate sign-in</span>
            </div>
            <SpatialTiltFrame className="py-1 sm:py-2">
              <div
                style={desktop3D ? { transformStyle: "preserve-3d" } : undefined}
                className="relative rounded-2xl border border-[#2563eb]/20 bg-gradient-to-br from-[#eff6ff] via-white to-[#f4f7fb] p-3.5 shadow-[0_18px_40px_-20px_rgba(37,99,235,0.22)] sm:p-5 sm:shadow-[0_24px_48px_-22px_rgba(37,99,235,0.26)]"
              >
                <div
                  style={desktop3D ? { transform: "translateZ(28px)" } : undefined}
                  className="mb-3.5 flex items-center justify-between gap-2.5 sm:mb-4 sm:gap-3"
                >
                  <div className="flex flex-wrap gap-1.5">
                    {ENTERPRISE_STAGES.map((stage, idx) => (
                      <button
                        key={stage.id}
                        type="button"
                        onClick={() => setEnterpriseIdx(idx)}
                        className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold transition-all ${
                          idx === enterpriseIdx
                            ? "bg-[#2563eb] text-white shadow-sm"
                            : "border border-line bg-white/95 text-ink-secondary hover:border-[#2563eb]/40 hover:text-ink-primary"
                        }`}
                      >
                        {stage.label}
                      </button>
                    ))}
                  </div>
                  <div className="hidden shrink-0 sm:block">
                    <IsometricCube3D variant="cobalt" faces={["IST", "0-IN", "2X", "LOG", "KEY", "QR"]} size={40} />
                  </div>
                </div>
                <div style={desktop3D ? { transform: "translateZ(0px)", transformStyle: "preserve-3d" } : undefined}>
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeEnterprise.id}
                      initial={reduced ? undefined : desktop3D ? { opacity: 0, rotateX: 8, y: 8 } : { opacity: 0 }}
                      animate={reduced ? undefined : desktop3D ? { opacity: 1, rotateX: 0, y: 0 } : { opacity: 1 }}
                      exit={reduced ? undefined : desktop3D ? { opacity: 0, rotateX: -8, y: -8 } : { opacity: 0 }}
                      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                      className="rounded-xl border border-blue-200/70 bg-white p-3.5 shadow-[0_10px_24px_-14px_rgba(30,58,138,0.16)] sm:p-4 sm:shadow-[0_14px_30px_-14px_rgba(30,58,138,0.18)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                        <div>
                          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#1d4ed8]">
                            {activeEnterprise.badge}
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-ink-primary">{activeEnterprise.title}</p>
                        </div>
                        <span className="rounded-lg bg-[#eff6ff] px-2.5 py-1 font-mono text-xs font-semibold text-[#1d4ed8]">
                          {activeEnterprise.metric}
                        </span>
                      </div>
                      <div className="mt-3 space-y-2">
                        {activeEnterprise.rows.map(([k, v]) => (
                          <div key={k} className="flex items-center justify-between gap-3 rounded-lg bg-[#f8fafc] px-3 py-2 text-xs">
                            <span className="text-ink-muted">{k}</span>
                            <span className="text-right font-mono font-medium text-ink-primary">{v}</span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-line pt-3 text-[11px]">
                        <span className="font-mono font-semibold text-[#1d4ed8]">
                          Priya Nair · Senior Backend Loop
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-mono font-semibold text-status-pass">
                          2 / 2 attempts locked
                        </span>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
                <div
                  style={desktop3D ? { transform: "translateZ(30px)" } : undefined}
                  className="mt-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="rounded-full border border-[#2563eb]/25 bg-white px-3 py-1 font-mono text-[11px] font-semibold text-[#1d4ed8] shadow-sm">
                    Co-Branded Logo + IST Schedule
                  </span>
                  <span className="rounded-full border border-line bg-white px-3 py-1 font-mono text-[11px] font-medium text-ink-secondary shadow-sm">
                    Uninterrupted Photo Audit
                  </span>
                </div>
              </div>
            </SpatialTiltFrame>
            <div>
              <h3 className="text-2xl font-semibold tracking-tight text-ink-primary">
                For Enterprise Hiring &amp; Campus Drives
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                Launch co-branded candidate links scheduled in IST with 1 or 2 attempts, zero candidate registration, and complete dossiers with captured snapshots.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-ink-secondary">
                <li className="flex items-center gap-2.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2563eb]" />
                  <span>Add company logo &amp; org Groq key to unlock invite creation</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2563eb]" />
                  <span>IST (UTC+05:30) lock + automatic report-only mode after attempts</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2563eb]" />
                  <span>Silent integrity logs attach verification photos to the dossier</span>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-5">
            <Link
              href="/for-enterprise"
              prefetch
              className="inline-flex h-10 items-center justify-center rounded-xl bg-[#2563eb] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
            >
              Explore enterprise features →
            </Link>
            <Link
              href="/auth?portal=enterprise"
              prefetch
              className="fy-ghost inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-semibold"
            >
              Open portal
            </Link>
          </div>
        </article>
      </div>
    </section>
  );
}