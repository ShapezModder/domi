import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Reveal, SiteFooter } from "@/components/MarketingChrome";
import { PublicCtaLink } from "@/components/PublicCtaLink";
import { Breadcrumbs, FaqSection, type FaqItem } from "@/components/SeoBlocks";
import { buildPageMetadata } from "@/lib/seo";
export const metadata: Metadata = buildPageMetadata({
  title: "6-Signal Scoring Rubric & QR Verification",
  description:
    "Inspect how domi grades engineering interviews across technical correctness, conceptual depth, clarity, spoken WPM telemetry, completeness, ethical judgment, and HMAC-SHA256 verification.",
  path: "/evaluation",
  keywords: ["interview rubric", "speech telemetry", "AI interview scoring", "verified interview certificate"],
});
const RUBRIC_SIGNALS = [
  {
    code: "01",
    name: "Technical correctness",
    weight: "Core Engineering",
    summary: "Accuracy of data structures, APIs, state management, database guarantees, and real-world system trade-offs.",
    strong: "Explains row-level locking, idempotency keys, or cache invalidation accurately for their own stack.",
    weak: "Confuses client vs server boundaries or guesses terminology when pressed on implementation details.",
  },
  {
    code: "02",
    name: "Conceptual depth",
    weight: "Architecture",
    summary: "Understanding why systems behave the way they do under load, latency, concurrency, or failure.",
    strong: "Traces bottlenecks, memory/network constraints, and why an alternative design was rejected.",
    weak: "Repeats tutorial abstractions without explaining what happens when assumptions break.",
  },
  {
    code: "03",
    name: "Clarity & structure",
    weight: "Communication",
    summary: "Ability to frame context, action, trade-offs, and outcome concisely without losing the listener.",
    strong: "Leads with the direct answer, structures multi-part reasoning cleanly, and stays on point.",
    weak: "Buries the key decision inside long tangents or jumps randomly between unrelated details.",
  },
  {
    code: "04",
    name: "Smoothness & confidence",
    weight: "Voice Telemetry",
    summary: "Measured from speaking cadence (WPM), long-pause frequency, filler density, and verbal restarts.",
    strong: "Steady 115–150 WPM pace with deliberate micro-pauses instead of anxious filler loops.",
    weak: "Frequent 3s+ stalls, rushed delivery under follow-ups, or repetitive hedging phrases.",
  },
  {
    code: "05",
    name: "Completeness",
    weight: "Edge Cases",
    summary: "Handling constraints, validation, error recovery, accessibility, and operational follow-through.",
    strong: "Proactively surfaces retry limits, malformed input handling, and rollback behavior.",
    weak: "Describes only the happy path and drops requirements introduced mid-question.",
  },
  {
    code: "06",
    name: "Ethical judgment",
    weight: "Ownership",
    summary: "Data privacy instincts, honesty about gaps, team accountability, and composure under deadline pressure.",
    strong: "Refuses unsafe shortcuts (like shipping unmasked PII), owns past mistakes, and proposes safe fixes.",
    weak: "Deflects blame onto teammates or compromises user safety purely to hit a demo deadline.",
  },
];
const TELEMETRY_METRICS = [
  {
    label: "Speaking Pace",
    target: "115 – 150 WPM",
    note: "Tracks natural conversational clarity versus rushed or hesitant delivery.",
  },
  {
    label: "Long Pauses",
    target: "< 2 per response",
    note: "Detects unplanned dead-air gaps (>2.5s) separate from thoughtful breathing.",
  },
  {
    label: "Filler & Repetition",
    target: "< 4% token ratio",
    note: "Flags verbal crutches and repeated starts without penalizing natural tone.",
  },
  {
    label: "Camera Framing",
    target: "Manual confirmation",
    note: "Model flags are unconfirmed notes verified by humans against snapshots.",
  },
];
const EVALUATION_FAQS: FaqItem[] = [
  {
    question: "How are QR-verified readiness reports protected against tampering?",
    answer:
      "Every finalized report receives a unique verification code backed by a server-issued HMAC-SHA256 digest encoding candidate identity, role, overall score, and timestamp.",
  },
  {
    question: "Does domi automatically disqualify candidates for looking away?",
    answer:
      "Never. Vision tracking runs silently without interrupting or logging candidates out, and automated notes are explicitly marked as unconfirmed model signals to review alongside snapshots.",
  },
];
export default function EvaluationPage() {
  return (
    <AppShell>
      <div className="space-y-14 pb-6">
        <section className="space-y-4 pt-2 sm:pt-4">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Evaluation" }]} />
          <Reveal>
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-accent-tint/70 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Evaluation &amp; Scoring
            </div>
            <h1 className="mt-5 max-w-4xl text-4xl font-semibold tracking-tight text-ink-primary sm:text-5xl">
              Scored across engineering substance, spoken delivery, and ethical judgment.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              Keyword checklists reward rehearsed buzzwords. domi grades every spoken turn across six transparent signals, combining technical reasoning with acoustic delivery metrics and cryptographic verification.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <PublicCtaLink
                authHref="/interview/setup"
                guestHref="/auth"
                authLabel="Run a scored session"
                guestLabel="Start free evaluation"
                className="fy-primary inline-flex h-11 items-center justify-center rounded-xl px-6 text-sm font-semibold transition-colors"
              />
              <Link
                href="/how-it-works"
                prefetch
                className="inline-flex h-11 items-center justify-center rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink-primary transition-colors hover:bg-inset"
              >
                See interview workflow
              </Link>
            </div>
          </Reveal>
        </section>
        <section className="space-y-6">
          <Reveal>
            <div>
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">Six-signal rubric</p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
                What every response is measured against
              </h2>
            </div>
          </Reveal>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {RUBRIC_SIGNALS.map((signal, idx) => (
              <Reveal key={signal.code} delay={idx * 0.05}>
                <article className="fy-card flex h-full flex-col justify-between p-6 transition-colors duration-200 hover:border-line-strong">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-accent">Signal {signal.code}</span>
                      <span className="rounded-full bg-accent-tint px-2.5 py-0.5 text-[11px] font-medium text-accent">
                        {signal.weight}
                      </span>
                    </div>
                    <h3 className="mt-3 text-lg font-semibold text-ink-primary">{signal.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{signal.summary}</p>
                  </div>
                  <div className="mt-5 space-y-3 border-t border-line pt-4 text-xs">
                    <div className="rounded-xl bg-accent-tint/55 p-3">
                      <p className="font-semibold text-accent">High signal</p>
                      <p className="mt-1 leading-relaxed text-ink-secondary">{signal.strong}</p>
                    </div>
                    <div className="rounded-xl bg-inset p-3">
                      <p className="font-semibold text-ink-primary">Common gap</p>
                      <p className="mt-1 leading-relaxed text-ink-secondary">{signal.weak}</p>
                    </div>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>
        <section className="fy-card p-6 sm:p-8 lg:p-10">
          <Reveal>
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5">
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">Delivery telemetry</p>
                <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
                  How you say it matters as much as what you know
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                  Strong engineers often undersell themselves when they rush through explanations or freeze under follow-up questions. domi quantifies spoken delivery objectively so you can tighten pacing before real interviews.
                </p>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2 lg:col-span-7">
                {TELEMETRY_METRICS.map((metric) => (
                  <div key={metric.label} className="rounded-2xl border border-line bg-inset p-5">
                    <p className="text-xs font-medium text-ink-muted">{metric.label}</p>
                    <p className="mt-1.5 font-mono text-lg font-semibold text-accent">{metric.target}</p>
                    <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{metric.note}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </section>
        <section className="grid gap-6 lg:grid-cols-12">
          <Reveal className="lg:col-span-7">
            <div className="fy-card flex h-full flex-col justify-between p-6 sm:p-8">
              <div>
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">Tamper-evident credentials</p>
                <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary">
                  HMAC-SHA256 signed PDF reports &amp; QR verification
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                  Every completed assessment can be exported as a clean white-page PDF report carrying a cryptographic verification code and scannable QR link so recruiters can confirm authenticity in one click.
                </p>
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-line bg-inset p-3.5">
                  <p className="font-mono text-xs font-semibold text-accent">01 · Signed</p>
                  <p className="mt-1 text-xs text-ink-secondary">Server-issued HMAC-SHA256 digest binds scores and timestamp.</p>
                </div>
                <div className="rounded-xl border border-line bg-inset p-3.5">
                  <p className="font-mono text-xs font-semibold text-accent">02 · Scannable</p>
                  <p className="mt-1 text-xs text-ink-secondary">Embedded QR resolves directly to the public verification ledger.</p>
                </div>
                <div className="rounded-xl border border-line bg-inset p-3.5">
                  <p className="font-mono text-xs font-semibold text-accent">03 · Shareable</p>
                  <p className="mt-1 text-xs text-ink-secondary">Attach badges to your public student profile or recruiter dossier.</p>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-4 border-t border-line pt-4 text-xs font-semibold">
                <Link href="/for-enterprise" prefetch className="text-[#1d4ed8] transition-colors hover:underline">
                  Enterprise Candidate Dossiers →
                </Link>
                <Link href="/privacy" prefetch className="text-accent transition-colors hover:underline">
                  Read privacy model →
                </Link>
              </div>
            </div>
          </Reveal>
          <Reveal delay={0.08} className="lg:col-span-5">
            <div className="fy-hero flex h-full flex-col justify-between rounded-[20px] p-6 sm:p-8">
              <div className="relative z-10">
                <span className="inline-flex rounded-full border border-white/25 bg-white/10 px-3 py-1 font-mono text-[11px] text-white">
                  Sample Verified Output
                </span>
                <p className="mt-5 text-3xl font-semibold tracking-tight text-white">8.9 / 10</p>
                <p className="mt-1 text-sm text-white/80">Full Stack Engineering Loop · Verified Readiness</p>
                <div className="mt-6 space-y-2.5 text-xs text-white/90">
                  <div className="flex items-center justify-between border-b border-white/15 pb-2">
                    <span>Technical correctness</span>
                    <span className="font-mono font-semibold">9.2</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-white/15 pb-2">
                    <span>Conceptual depth</span>
                    <span className="font-mono font-semibold">8.7</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-white/15 pb-2">
                    <span>Smoothness &amp; pace</span>
                    <span className="font-mono font-semibold">136 WPM</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Ethical judgment</span>
                    <span className="font-mono font-semibold">9.4</span>
                  </div>
                </div>
              </div>
              <div className="relative z-10 mt-8">
                <PublicCtaLink
                  authHref="/interview/setup"
                  guestHref="/auth"
                  authLabel="Start your next evaluation"
                  guestLabel="Get your verified score"
                  className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-white px-5 text-sm font-semibold text-ink-primary transition-colors hover:bg-inset"
                />
              </div>
            </div>
          </Reveal>
        </section>
        <FaqSection items={EVALUATION_FAQS} />
      </div>
      <SiteFooter />
    </AppShell>
  );
}
