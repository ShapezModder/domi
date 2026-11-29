"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { IsometricCube3D, OrbitalHalo3D, SpatialTiltFrame } from "./Spatial3DPrimitives";
const WORKFLOW_DECK = [
  {
    id: "brand",
    tab: "01 · Org Identity",
    kicker: "Co-Branded Candidate Portal",
    title: "Your Company × domi on every link & PDF",
    status: "Onboarding Complete",
    highlights: [
      { label: "Organization", value: "Acme Systems · SaaS (51–200)" },
      { label: "Invite Branding", value: "Custom logo paired beside domi" },
      { label: "PDF Dossier", value: "White-page print + company seal" },
    ],
    footerLeft: "Single recruiter onboarding setup",
    footerRight: "/enterprise/profile",
  },
  {
    id: "groq",
    tab: "02 · Groq Key Gate",
    kicker: "Org-Owned Inference Quota",
    title: "Add org Groq key once to unlock hiring links",
    status: "Workspace Unlocked",
    highlights: [
      { label: "Invite Generator", value: "Unlocked after Groq key validation" },
      { label: "Candidate Cost", value: "$0 fee · No candidate API key" },
      { label: "Key Isolation", value: "Stored privately per organization" },
    ],
    footerLeft: "Zero candidate paywalls",
    footerRight: "Groq Cloud Verified",
  },
  {
    id: "ist",
    tab: "03 · IST & Attempts",
    kicker: "Precision Link Governance",
    title: "IST timestamps & 1 or 2 attempt limits",
    status: "Locked Until 18:30 IST",
    highlights: [
      { label: "Schedule Zone", value: "IST (UTC+05:30) optional time lock" },
      { label: "Attempt Cap", value: "1 or 2 attempts enforced server-side" },
      { label: "Post-Completion", value: "Link switches to read-only report" },
    ],
    footerLeft: "Zero candidate login required",
    footerRight: "/invite/domi-8f3...",
  },
  {
    id: "audit",
    tab: "04 · Photo Dossier",
    kicker: "Uninterrupted Integrity Review",
    title: "Full scores, transcripts & photo evidence",
    status: "8.9 / 10 Readiness",
    highlights: [
      { label: "Room Behavior", value: "No distracting on-screen popups" },
      { label: "Snapshot Strip", value: "Not Confirmed · Verify Photo" },
      { label: "Tamper Proofing", value: "HMAC-SHA256 QR verification" },
    ],
    footerLeft: "Inspect every candidate attempt",
    footerRight: "/enterprise/invites/[id]",
  },
] as const;
export function Enterprise3DStage() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced || paused) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % WORKFLOW_DECK.length);
    }, 4800);
    return () => window.clearInterval(timer);
  }, [reduced, paused]);
  const current = WORKFLOW_DECK[activeIdx];
  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="space-y-4 overflow-x-clip"
    >
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Enterprise workflow 3D showcase">
        {WORKFLOW_DECK.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={idx === activeIdx}
            onClick={() => {
              setActiveIdx(idx);
              setPaused(true);
            }}
            className={`rounded-full px-3 py-1.5 font-mono text-[11px] font-semibold transition-all ${
              idx === activeIdx
                ? "bg-[#2563eb] text-white shadow-sm"
                : "border border-line bg-surface text-ink-secondary hover:border-[#2563eb]/40 hover:text-ink-primary"
            }`}
          >
            {item.tab}
          </button>
        ))}
      </div>
      <SpatialTiltFrame maxTiltX={8} maxTiltY={10} className="py-2">
        <div
          style={{ transformStyle: "preserve-3d" }}
          className="relative rounded-[24px] border border-[#2563eb]/20 bg-gradient-to-br from-[#eff6ff] via-white to-[#eaf4ee]/70 p-4 shadow-[0_28px_60px_-24px_rgba(30,58,138,0.28)] sm:p-6"
        >
          <div
            style={{ transform: "translateZ(-26px) translateY(8px) scale(0.96)" }}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 bottom-2 top-8 rounded-2xl border border-[#2563eb]/15 bg-white/60"
          />
          <div
            style={{ transform: "translateZ(-12px) translateY(4px) scale(0.98)" }}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 bottom-3 top-5 rounded-2xl border border-line bg-white/80"
          />
          <div
            style={{ transform: "translateZ(50px)" }}
            className="relative mb-3 flex flex-wrap items-center justify-between gap-3"
          >
            <OrbitalHalo3D variant="cobalt" tags={["IST Lock", "0-Login", "Webcam Audit"]} />
            <div className="flex items-center gap-3 rounded-2xl border border-[#2563eb]/25 bg-white/95 px-3 py-2 shadow-md">
              <IsometricCube3D variant="cobalt" faces={["ORG", "IST", "1-2X", "OCR", "AI", "QR"]} size={38} />
              <div className="pr-1">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#1d4ed8]">
                  Enterprise Desk
                </p>
                <p className="font-mono text-xs font-semibold text-ink-primary">Ready in 2 mins</p>
              </div>
            </div>
          </div>
          <div style={{ transform: "translateZ(26px)", transformStyle: "preserve-3d" }} className="relative">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.id}
                initial={reduced ? undefined : { opacity: 0, rotateY: -8, x: 14 }}
                animate={reduced ? undefined : { opacity: 1, rotateY: 0, x: 0 }}
                exit={reduced ? undefined : { opacity: 0, rotateY: 8, x: -14 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-2xl border border-blue-200/80 bg-white/95 p-4 shadow-[0_18px_36px_-18px_rgba(19,26,21,0.22)] sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <div>
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#1d4ed8]">
                      {current.kicker}
                    </p>
                    <p className="mt-1 text-base font-semibold text-ink-primary sm:text-lg">{current.title}</p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-status-pass">
                    {current.status}
                  </span>
                </div>
                <div className="mt-3.5 space-y-2">
                  {current.highlights.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-3 rounded-xl border border-line/70 bg-inset/70 px-3.5 py-2.5 text-xs"
                    >
                      <span className="text-ink-muted">{row.label}</span>
                      <span className="text-right font-mono font-medium text-ink-primary">{row.value}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[11px]">
                  <span className="text-ink-secondary">{current.footerLeft}</span>
                  <span className="font-mono font-semibold text-[#1d4ed8]">{current.footerRight}</span>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
          <div
            style={{ transform: "translateZ(60px)" }}
            className="relative mt-3 flex flex-wrap items-center justify-between gap-2"
          >
            <span className="rounded-full border border-emerald-200 bg-white/95 px-3 py-1 font-mono text-[11px] font-semibold text-status-pass shadow-md">
              Mandatory Candidate Resume OCR
            </span>
            <span className="rounded-full border border-[#2563eb]/25 bg-white/95 px-3 py-1 font-mono text-[11px] font-semibold text-[#1d4ed8] shadow-md">
              Print / Verify QR Dossier
            </span>
          </div>
        </div>
      </SpatialTiltFrame>
    </div>
  );
}