"use client";
import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { Reveal, SiteFooter } from "@/components/MarketingChrome";
const PIPELINE_STEPS = [
  {
    step: "01",
    tag: "Onboard once",
    title: "Silent local resume parsing",
    summary:
      "Drop your PDF resume during onboarding. OCRia-nano-1 runs directly inside your browser to extract projects, coursework, internships, technical stack, and personal interests.",
    details: [
      "Zero PDF bytes leave your device during extraction",
      "Structured skills & project claims saved to your profile",
      "Reused automatically across every future mock interview",
    ],
    badge: "In-browser OCR",
  },
  {
    step: "02",
    tag: "Calibrate",
    title: "Role, level & focus targeting",
    summary:
      "Pick your target engineering role, seniority bar, and interview emphasis—from system design and APIs to behavioral ownership and ethical trade-offs.",
    details: [
      "Custom target roles: Frontend, Backend, Full Stack, AI/ML, Systems",
      "Difficulty scales from internship screens to new-grad loops",
      "Optional focus notes so Maya probes the areas you care about",
    ],
    badge: "Adaptive scope",
  },
  {
    step: "03",
    tag: "Live voice call",
    title: "1-on-1 spoken conversation with Maya",
    summary:
      "No awkward text boxes or rigid scripts. Speak naturally while Maya listens through local speech-to-text, synthesizes natural voice responses, and cross-questions your answers.",
    details: [
      "Hands-free turn-taking with real-time pause & pace sensing",
      "Follow-ups anchored to the exact architecture you described",
      "Live webcam framing & gaze stability checks stay 100% local",
    ],
    badge: "Real-time voice",
  },
  {
    step: "04",
    tag: "Verify & share",
    title: "QR-signed report & public profile",
    summary:
      "Walk away with a detailed 6-signal breakdown, turn-by-turn transcript coaching, a printable white-page PDF stamped with an HMAC-SHA256 QR code, and a shareable profile.",
    details: [
      "Public verification endpoint at /verify/[code] for recruiters",
      "Unique /u/[username] showcase with verified readiness badges",
      "Track score progression across every attempt on your dashboard",
    ],
    badge: "Cryptographic proof",
  },
];
const SESSION_PHASES = [
  {
    phase: "Phase 01",
    name: "Warmup & Rapport",
    duration: "~2 min",
    prompt: "“I saw you built CampusRide and play chess—what pushed you to build the scheduling engine from scratch?”",
    purpose: "Establishes baseline speaking cadence, confidence, and genuine ownership before technical pressure begins.",
  },
  {
    phase: "Phase 02",
    name: "Resume Deep Dive",
    duration: "~5 min",
    prompt: "“Walk me through how your Next.js checkout flow prevented double-booking when two students clicked confirm simultaneously.”",
    purpose: "Tests whether project bullets reflect hands-on engineering decisions or surface-level buzzwords.",
  },
  {
    phase: "Phase 03",
    name: "Expertise Cross-Check",
    duration: "~5 min",
    prompt: "“You mentioned streaming FastAPI tokens to React. What happens on slow 3G connections or dropped sockets?”",
    purpose: "Probes conceptual depth, failure modes, edge cases, and architectural trade-offs under follow-up questioning.",
  },
  {
    phase: "Phase 04",
    name: "Ethics & Pressure",
    duration: "~3 min",
    prompt: "“It’s two hours before demo day and a teammate wants to ship unmasked PII logs to hit the deadline. What do you do?”",
    purpose: "Evaluates engineering integrity, data safety instincts, and composure when trade-offs aren’t purely technical.",
  },
  {
    phase: "Phase 05",
    name: "Structured Debrief",
    duration: "Instant",
    prompt: "6-signal score matrix, WPM & filler telemetry, actionable rewrite suggestions, and HMAC-SHA256 signed PDF export.",
    purpose: "Turns every practice loop into measurable improvement you can verify and share.",
  },
];
export default function HowItWorksPage() {
  const { user, loading } = useAuth();
  const [activePhase, setActivePhase] = useState(0);
  const primaryHref = !loading && user ? "/interview/setup" : "/auth";
  return (
    <AppShell>
      <div className="space-y-16 pb-6">
        <section className="pt-4 sm:pt-8">
          <Reveal>
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-accent-tint/70 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Platform Workflow
            </div>
            <h1 className="mt-5 max-w-4xl text-4xl font-semibold tracking-tight text-ink-primary sm:text-5xl">
              From raw resume PDF to verified interview readiness in four deliberate stages.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              domi replaces passive question banks with a realistic, spoken 1-on-1 engineering loop that reads your actual projects locally, challenges your assumptions live, and issues verifiable proof of readiness.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={primaryHref}
                prefetch
                className="fy-primary inline-flex h-11 items-center justify-center rounded-xl px-6 text-sm font-semibold transition-colors"
              >
                {user ? "Start a mock interview" : "Start practicing free"}
              </Link>
              <Link
                href="/evaluation"
                prefetch
                className="inline-flex h-11 items-center justify-center rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink-primary transition-colors hover:bg-inset"
              >
                Explore the 6-signal rubric
              </Link>
            </div>
          </Reveal>
        </section>
        <section className="space-y-6">
          <Reveal>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">End-to-end architecture</p>
                <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
                  How every session runs under the hood
                </h2>
              </div>
              <span className="rounded-full border border-line bg-inset px-3 py-1 font-mono text-xs text-ink-secondary">
                4-stage loop · ~15 min total
              </span>
            </div>
          </Reveal>
          <div className="grid gap-5 md:grid-cols-2">
            {PIPELINE_STEPS.map((item, idx) => (
              <Reveal key={item.step} delay={idx * 0.06}>
                <article className="fy-card group flex h-full flex-col justify-between p-6 transition-colors duration-200 hover:border-line-strong sm:p-7">
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs font-semibold text-accent">
                        {item.step} · {item.tag}
                      </span>
                      <span className="rounded-full bg-accent-tint px-2.5 py-0.5 text-xs font-medium text-accent">
                        {item.badge}
                      </span>
                    </div>
                    <h3 className="mt-3 text-xl font-semibold tracking-tight text-ink-primary">
                      {item.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                      {item.summary}
                    </p>
                  </div>
                  <ul className="mt-6 space-y-2 border-t border-line pt-4">
                    {item.details.map((detail) => (
                      <li key={detail} className="flex items-start gap-2.5 text-xs leading-relaxed text-ink-secondary">
                        <span className="mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent-tint text-[10px] font-bold text-accent">
                          ✓
                        </span>
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              </Reveal>
            ))}
          </div>
        </section>
        <section className="fy-card p-6 sm:p-8 lg:p-10">
          <Reveal>
            <div className="max-w-2xl">
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">Inside the live call</p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
                How Maya paces a 15-minute interview
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                Select any phase to inspect what Maya asks and what signal that stage isolates.
              </p>
            </div>
          </Reveal>
          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-5">
              {SESSION_PHASES.map((p, index) => {
                const selected = index === activePhase;
                return (
                  <button
                    key={p.phase}
                    type="button"
                    onClick={() => setActivePhase(index)}
                    className={`flex w-full items-center justify-between rounded-xl border px-4 py-3.5 text-left transition-all ${
                      selected
                        ? "border-accent bg-accent-tint/70 shadow-sm"
                        : "border-line bg-surface hover:border-line-strong hover:bg-inset"
                    }`}
                  >
                    <div>
                      <p className={`font-mono text-[11px] font-semibold uppercase tracking-wider ${selected ? "text-accent" : "text-ink-muted"}`}>
                        {p.phase}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-ink-primary">{p.name}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 font-mono text-xs ${selected ? "bg-accent text-white" : "bg-inset text-ink-secondary"}`}>
                      {p.duration}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-col justify-between rounded-2xl border border-line bg-inset p-6 sm:p-8 lg:col-span-7">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-accent-tint px-3 py-1 font-mono text-xs font-semibold text-accent">
                    {SESSION_PHASES[activePhase].phase} · {SESSION_PHASES[activePhase].name}
                  </span>
                  <span className="font-mono text-xs text-ink-muted">
                    Target window: {SESSION_PHASES[activePhase].duration}
                  </span>
                </div>
                <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Sample Maya Prompt
                </p>
                <blockquote className="mt-2 rounded-xl border border-line bg-surface p-5 text-base font-medium leading-relaxed text-ink-primary sm:text-lg">
                  {SESSION_PHASES[activePhase].prompt}
                </blockquote>
              </div>
              <div className="mt-6 border-t border-line pt-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  What this stage measures
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                  {SESSION_PHASES[activePhase].purpose}
                </p>
              </div>
            </div>
          </div>
        </section>
        <section className="fy-hero rounded-[24px] p-7 sm:p-10">
          <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <p className="font-mono text-xs uppercase tracking-wider text-white/80">Ready to test your pitch?</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Run your first adaptive mock interview in under two minutes.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-white/80">
                Upload your resume once locally, choose your target engineering loop, and get an honest read on where you stand.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href={primaryHref}
                prefetch
                className="inline-flex h-11 items-center justify-center rounded-xl bg-white px-6 text-sm font-semibold text-ink-primary transition-colors hover:bg-inset"
              >
                {user ? "Launch interview setup" : "Create free account"}
              </Link>
              <Link
                href="/privacy"
                prefetch
                className="inline-flex h-11 items-center justify-center rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
              >
                Read privacy architecture
              </Link>
            </div>
          </div>
        </section>
      </div>
      <SiteFooter />
    </AppShell>
  );
}
