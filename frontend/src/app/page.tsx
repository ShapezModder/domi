"use client";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { DomiCrowdHero } from "@/components/DomiCrowdHero";
import { Reveal, SiteFooter } from "@/components/MarketingChrome";
const PLATFORM_PILLARS = [
  { metric: "100% Local", label: "PDF OCR, mic STT & webcam stay in-browser" },
  { metric: "6 Signals", label: "Technical depth, delivery & ethical judgment" },
  { metric: "Live Voice", label: "Hands-free 1-on-1 cross-questioning with Maya" },
  { metric: "HMAC-SHA256", label: "Cryptographically signed QR readiness reports" },
];
const DEEP_DIVE_PAGES = [
  {
    href: "/how-it-works",
    tag: "Workflow",
    title: "How it works",
    desc: "Walk through all four stages—from silent local resume parsing and role calibration to Maya’s live 5-phase voice loop.",
    cta: "Explore workflow",
  },
  {
    href: "/evaluation",
    tag: "Rubric & Verification",
    title: "Evaluation",
    desc: "Inspect every scoring signal, WPM and pause telemetry thresholds, and how recruiters verify your QR-signed PDF.",
    cta: "View scoring rubric",
  },
  {
    href: "/privacy",
    tag: "Architecture",
    title: "Privacy",
    desc: "See exactly what stays inside your browser tab versus what is saved to your account ledger and public profile.",
    cta: "Read privacy model",
  },
];
export default function HomePage() {
  const { user, loading } = useAuth();
  const primaryHref = !loading && user ? "/dashboard" : "/auth";
  const interviewHref = !loading && user ? "/interview/setup" : "/auth";
  return (
    <AppShell fullBleed>
      <DomiCrowdHero primaryHref={primaryHref} />
      <div className="mx-auto max-w-6xl space-y-20 bg-canvas px-4 py-12 sm:px-6 sm:py-16">
        <Reveal>
          <section aria-label="Platform capabilities" className="grid gap-3 border-y border-line py-6 sm:grid-cols-2 lg:grid-cols-4">
            {PLATFORM_PILLARS.map((item) => (
              <div key={item.metric} className="rounded-2xl bg-inset/80 px-5 py-4">
                <p className="font-mono text-base font-semibold text-accent">{item.metric}</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{item.label}</p>
              </div>
            ))}
          </section>
        </Reveal>
        <section className="space-y-8">
          <Reveal>
            <div className="max-w-3xl">
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">Complete Interview Stack</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink-primary sm:text-4xl">
                Everything a candidate needs to practice, measure, and prove readiness.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-ink-secondary">
                Built from the ground up for students and early-career engineers—combining real-time spoken AI interviews with verifiable credentials and zero-upload privacy.
              </p>
            </div>
          </Reveal>
          <div className="grid gap-6 lg:grid-cols-12">
            <Reveal className="lg:col-span-7">
              <article className="fy-card flex h-full flex-col justify-between p-6 transition-colors duration-200 hover:border-line-strong sm:p-8">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-accent-tint px-3 py-1 font-mono text-xs font-semibold text-accent">
                      01 · Live Voice Interviewer
                    </span>
                    <span className="font-mono text-xs text-ink-muted">Adaptive follow-ups</span>
                  </div>
                  <h3 className="mt-4 text-2xl font-semibold tracking-tight text-ink-primary">
                    Natural 1-on-1 spoken interviews with Maya
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                    Maya never reads from a static trivia sheet. She opens with your background, cross-questions specific engineering decisions from your resume, and tests how you handle production pressure and ethical dilemmas.
                  </p>
                </div>
                <div className="mt-6 rounded-2xl border border-line bg-inset p-4 sm:p-5">
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span className="font-mono font-semibold text-accent">Maya · Follow-up Probe</span>
                    <span>Turn 04 / 10</span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-ink-primary">
                    “You mentioned CampusRide used Next.js and SQL. How did you prevent double-booking when two students hit confirm at the exact same millisecond?”
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="rounded-lg border border-line bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-secondary">
                      Resume-anchored
                    </span>
                    <span className="rounded-lg border border-line bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-secondary">
                      Hands-free STT + TTS
                    </span>
                    <span className="rounded-lg border border-line bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-secondary">
                      Live pace tracking
                    </span>
                  </div>
                </div>
              </article>
            </Reveal>
            <Reveal delay={0.07} className="lg:col-span-5">
              <article className="fy-card flex h-full flex-col justify-between p-6 transition-colors duration-200 hover:border-line-strong sm:p-8">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-accent-tint px-3 py-1 font-mono text-xs font-semibold text-accent">
                      02 · In-Browser OCR
                    </span>
                    <span className="font-mono text-xs text-ink-muted">OCRia-nano-1</span>
                  </div>
                  <h3 className="mt-4 text-2xl font-semibold tracking-tight text-ink-primary">
                    Silent local resume parsing
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                    Upload your PDF once during onboarding. OCRia-nano-1 parses projects, coursework, and technical stack right inside your browser tab—your raw PDF file never leaves your device.
                  </p>
                </div>
                <div className="mt-6 space-y-2.5 rounded-2xl border border-line bg-inset p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-ink-primary">resume_2026.pdf</span>
                    <span className="rounded-full bg-accent-tint px-2 py-0.5 font-mono text-[11px] font-semibold text-accent">
                      Parsed locally
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {["Next.js", "FastAPI", "PostgreSQL", "System Design", "CampusRide"].map((chip) => (
                      <span key={chip} className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            </Reveal>
            <Reveal className="lg:col-span-6">
              <article className="fy-card flex h-full flex-col justify-between p-6 transition-colors duration-200 hover:border-line-strong sm:p-8">
                <div>
                  <span className="rounded-full bg-accent-tint px-3 py-1 font-mono text-xs font-semibold text-accent">
                    03 · Six-Signal Rubric & Voice Telemetry
                  </span>
                  <h3 className="mt-4 text-2xl font-semibold tracking-tight text-ink-primary">
                    Objective scoring beyond keyword matching
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                    Every answer is scored across technical correctness, conceptual depth, clarity, completeness, smoothness (WPM, pauses, fillers), and ethical judgment—with turn-by-turn rewrite guidance.
                  </p>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {[
                    ["Correctness", "9.2"],
                    ["Depth", "8.7"],
                    ["Clarity", "9.0"],
                    ["Pace", "136 WPM"],
                    ["Completeness", "8.6"],
                    ["Ethics", "9.4"],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-xl border border-line bg-inset px-3 py-2.5">
                      <p className="text-[11px] text-ink-muted">{k}</p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-accent">{v}</p>
                    </div>
                  ))}
                </div>
              </article>
            </Reveal>
            <Reveal delay={0.07} className="lg:col-span-6">
              <article className="fy-card flex h-full flex-col justify-between p-6 transition-colors duration-200 hover:border-line-strong sm:p-8">
                <div>
                  <span className="rounded-full bg-accent-tint px-3 py-1 font-mono text-xs font-semibold text-accent">
                    04 · Verified Credentials & Public Profile
                  </span>
                  <h3 className="mt-4 text-2xl font-semibold tracking-tight text-ink-primary">
                    QR-signed PDF reports & shareable /u/[username]
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                    Export a crisp white-page report stamped with an HMAC-SHA256 QR verification link, and claim a unique student handle with your avatar, intro, social links, and dynamic OpenGraph share card.
                  </p>
                </div>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-inset p-4">
                  <div>
                    <p className="font-mono text-xs font-semibold text-accent">domi.app/u/your-handle</p>
                    <p className="mt-0.5 text-xs text-ink-secondary">Unique conflict-free handle · Verified badge ledger</p>
                  </div>
                  <span className="rounded-lg border border-line bg-surface px-3 py-1.5 font-mono text-xs font-semibold text-ink-primary">
                    /verify/[code]
                  </span>
                </div>
              </article>
            </Reveal>
          </div>
        </section>
        <section className="space-y-6">
          <Reveal>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">Platform Documentation</p>
                <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
                  Dive deeper into each part of domi
                </h2>
              </div>
            </div>
          </Reveal>
          <div className="grid gap-5 md:grid-cols-3">
            {DEEP_DIVE_PAGES.map((item, idx) => (
              <Reveal key={item.href} delay={idx * 0.06}>
                <Link
                  href={item.href}
                  prefetch
                  className="fy-card group flex h-full flex-col justify-between p-6 transition-colors duration-200 hover:border-accent/50"
                >
                  <div>
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
                      {item.tag}
                    </span>
                    <h3 className="mt-2.5 text-xl font-semibold text-ink-primary group-hover:text-accent">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                      {item.desc}
                    </p>
                  </div>
                  <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
                    {item.cta}
                    <span aria-hidden="true">→</span>
                  </span>
                </Link>
              </Reveal>
            ))}
          </div>
        </section>
        <Reveal>
          <section className="fy-hero rounded-[24px] p-7 sm:p-10">
            <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-xl">
                <p className="font-mono text-xs uppercase tracking-wider text-white/80">Built for serious prep</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Walk into your next technical loop sounding sharp, structured, and verified.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-white/80">
                  Camera video, speech transcription, and PDF OCR stay on your device. Create an account and run your first mock interview free.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href={interviewHref}
                  prefetch
                  className="inline-flex h-11 items-center justify-center rounded-xl bg-white px-6 text-sm font-semibold text-ink-primary transition-colors hover:bg-inset"
                >
                  {user ? "Start an interview" : "Create free account"}
                </Link>
                <Link
                  href="/how-it-works"
                  prefetch
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
                >
                  See how it works
                </Link>
              </div>
            </div>
          </section>
        </Reveal>
        <SiteFooter />
      </div>
    </AppShell>
  );
}
