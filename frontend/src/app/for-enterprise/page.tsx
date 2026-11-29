import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Enterprise3DStage } from "@/components/Enterprise3DStage";
import { Reveal, SiteFooter } from "@/components/MarketingChrome";
import { Breadcrumbs, FaqSection, JsonLd, type FaqItem } from "@/components/SeoBlocks";
import { buildPageMetadata, SITE_URL } from "@/lib/seo";
export const metadata: Metadata = buildPageMetadata({
  title: "Enterprise AI Voice Screening & Hiring Dossiers",
  description:
    "Run co-branded, zero-login AI technical voice interviews scheduled in IST with your organization Groq key, strict 1–2 attempt caps, and photo-verified candidate dossiers.",
  path: "/for-enterprise",
  keywords: [
    "enterprise AI interviews",
    "automated technical screening",
    "zero-login candidate interview",
    "IST scheduled hiring",
    "verified interview dossier",
  ],
});
const ENTERPRISE_METRICS = [
  { metric: "0-Login Links", label: "Candidates open /invite/[token] and interview without creating an account" },
  { metric: "IST (UTC+05:30)", label: "Schedule assessment timestamps in IST with an optional pre-start lock" },
  { metric: "1 or 2 Attempts", label: "Strict attempt caps flip completed links into read-only report portals" },
  { metric: "Org Groq Key", label: "Pay $0 platform fees as sessions run directly on your organization Groq quota" },
];
const ENTERPRISE_CAPABILITIES = [
  {
    code: "01 · Branding",
    badge: "Co-branded UX",
    title: "Company logo across invites & PDFs",
    summary:
      "Add your organization name, industry, headcount band, description, and logo once during Enterprise onboarding. Candidates see your brand alongside domi on their invite landing screen, room header, and exported report sheet.",
    bullets: [
      "Automatic WebP/PNG logo optimization in company profile",
      "Consistent organization identity inside /invite/[token]",
      "Update company metadata anytime from Company Settings",
    ],
  },
  {
    code: "02 · Quota Gate",
    badge: "Org Groq Key",
    title: "API key gate removes candidate friction",
    summary:
      "Enterprise teams connect a Groq API key inside the console before creating invite links. Every candidate interview executes using your workspace quota, keeping candidate access completely free and sign-in free.",
    bullets: [
      "Validated before saving so broken keys are rejected cleanly",
      "Candidates never configure API keys or credit cards",
      "Rotate or update your organization key in one modal",
    ],
  },
  {
    code: "03 · Scheduler",
    badge: "IST UTC+05:30",
    title: "Exact IST windows & custom calibration",
    summary:
      "Target preset engineering tracks or type any custom role title, choose Beginner to Advanced difficulty, select 4 to 10 questions, attach focus topics and recruiter notes, and schedule exact IST timestamps.",
    bullets: [
      "Optional lock disables Start Attempt until scheduled IST time",
      "Supports custom technical specializations and focus areas",
      "Clear recruiter instructions rendered upfront for candidates",
    ],
  },
  {
    code: "04 · Attempt Caps",
    badge: "1 or 2 runs",
    title: "Smart state transitions per candidate URL",
    summary:
      "Cap each invite link at 1 or 2 attempts. After finishing Attempt 1 on a 2-attempt link, reopening the URL reveals both Attempt 1’s full report and 1 remaining retry. Once attempts hit the cap, only finalized reports appear.",
    bullets: [
      "Zero duplicate interviews beyond approved attempt count",
      "Candidates can review and download their own PDF dossier",
      "Real-time attempt counters synced to Enterprise Desk",
    ],
  },
  {
    code: "05 · Resume & Audio",
    badge: "Zero alerts",
    title: "Mandatory local OCR & uninterrupted calls",
    summary:
      "Invited candidates upload a required PDF or TXT resume parsed client-side right before hardware verification, so Maya tailors questions directly to their real projects without slowing down the interview room.",
    bullets: [
      "Voice indicators communicate STT and model turn processing cleanly",
      "Presence & gaze checks never display intrusive warnings or pause calls",
      "Full mic, camera, and speaker check before starting Question 1",
    ],
  },
  {
    code: "06 · Hiring Dossier",
    badge: "Verify Photo",
    title: "Full scores, transcripts & photo audit strip",
    summary:
      "Search and filter every link across All, Completed, or Pending inside your Enterprise Desk, then open dedicated candidate dossiers containing IST timestamps, 6-signal grades, rewrites, and captured verification frames.",
    bullets: [
      "Balanced snapshot capture across interview turns",
      "Flags labeled Not Confirmed · Verify Photo for human confirmation",
      "Print white-page PDF dossiers stamped with HMAC-SHA256 QR codes",
    ],
  },
];
const FLOW_STEPS = [
  {
    step: "Step 01",
    who: "Hiring Team",
    title: "Configure organization & generate IST invite links",
    desc: "Sign into the Enterprise Portal, upload your company logo, connect your Groq API key to unlock the scheduler, set role + IST time + 1 or 2 attempts, and copy the unique link.",
  },
  {
    step: "Step 02",
    who: "Candidate (No Sign-In)",
    title: "Open co-branded link, upload resume & speak with Maya",
    desc: "Candidates see your logo, allowed attempts, and instructions, upload their mandatory resume (parsed locally in-browser), pass the camera/mic check, and complete a calibrated spoken interview.",
  },
  {
    step: "Step 03",
    who: "Hiring Team + Candidate",
    title: "Review verified reports, IST logs & confirmation photos",
    desc: "Both the candidate's invite portal (when attempts finish) and your Enterprise Dossier show the full 6-signal breakdown, turn transcripts, captured webcam photos, and QR-verifiable PDF.",
  },
];
const ENTERPRISE_FAQS: FaqItem[] = [
  {
    question: "Do invited candidates need a domi account or API key to interview?",
    answer:
      "No. Candidates open their unique /invite/[token] URL, review your company logo and instructions, upload their resume locally, verify hardware, and interview immediately with zero login and zero API setup.",
  },
  {
    question: "How does the 1 or 2 attempt limit behave when a candidate reopens their link?",
    answer:
      "If set to 1 attempt, reopening the link after completion displays only the finalized report and blocks retakes. If set to 2 attempts, reopening after Attempt 1 displays Attempt 1's downloadable report alongside the remaining attempt button until Attempt 2 finishes.",
  },
  {
    question: "Why does domi require an organization Groq API key?",
    answer:
      "Routing candidate interviews through your organization Groq key unlocks unlimited invite generation at zero platform markup and isolates inference usage cleanly inside your enterprise workspace.",
  },
  {
    question: "How are gaze and camera checks presented to candidates and recruiters?",
    answer:
      "Candidates never see distracting gaze alerts or forced pauses while answering. Captured verification frames and model notes are recorded quietly inside the completed Enterprise Dossier and marked for human verification against the photos.",
  },
];
export default function ForEnterprisePage() {
  const enterpriseSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "domi Enterprise Hiring Desk",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: `${SITE_URL}/for-enterprise`,
    description:
      "Co-branded, zero-login AI voice candidate screening platform with IST scheduling, 1–2 attempt caps, mandatory in-browser resume OCR, and QR-verified dossiers with photo inspection.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };
  return (
    <AppShell>
      <JsonLd data={enterpriseSchema} />
      <div className="space-y-12 pb-6 sm:space-y-16">
        <section className="grid items-center gap-10 pt-2 sm:pt-4 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "For Enterprise" }]} />
            <div className="inline-flex items-center gap-2 rounded-full border border-[#2563eb]/25 bg-[#eff6ff] px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#1d4ed8]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2563eb]" />
              Enterprise Hiring Desk
            </div>
            <h1 className="text-4xl font-semibold tracking-tight text-ink-primary sm:text-5xl">
              Screen engineering talent with co-branded, zero-login AI voice interviews.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              Upload your company logo, unlock hiring with your Groq API key, schedule IST candidate links with 1 or 2 attempts, and review complete 6-signal dossiers with captured snapshots.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/auth?portal=enterprise"
                prefetch
                className="inline-flex h-11 items-center justify-center rounded-xl bg-[#2563eb] px-6 text-sm font-semibold text-white shadow-[0_12px_28px_-12px_rgba(37,99,235,0.7)] transition-colors hover:bg-[#1d4ed8]"
              >
                Open Enterprise Portal →
              </Link>
              <Link
                href="/evaluation"
                prefetch
                className="fy-ghost inline-flex h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold"
              >
                View 6-signal rubric
              </Link>
            </div>
          </div>
          <div className="lg:col-span-6">
            <Enterprise3DStage />
          </div>
        </section>
        <Reveal>
          <section aria-label="Enterprise highlights" className="grid gap-3 border-y border-line py-6 sm:grid-cols-2 lg:grid-cols-4">
            {ENTERPRISE_METRICS.map((item) => (
              <div key={item.metric} className="rounded-2xl bg-inset/80 px-5 py-4">
                <p className="font-mono text-base font-semibold text-[#1d4ed8]">{item.metric}</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{item.label}</p>
              </div>
            ))}
          </section>
        </Reveal>
        <section className="space-y-8">
          <Reveal>
            <div className="max-w-3xl">
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#1d4ed8]">
                Enterprise Capabilities
              </p>
              <h2 className="mt-1.5 text-3xl font-semibold tracking-tight text-ink-primary sm:text-4xl">
                Every control recruiting teams need, without forcing candidate logins.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-ink-secondary">
                Purpose-built workflows for fast campus hiring drives, technical first-round triage, and auditable candidate assessments.
              </p>
            </div>
          </Reveal>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {ENTERPRISE_CAPABILITIES.map((cap, idx) => (
              <Reveal key={cap.code} delay={idx * 0.04}>
                <article className="fy-card flex h-full flex-col justify-between p-6 transition-colors duration-200 hover:border-[#2563eb]/40">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#1d4ed8]">{cap.code}</span>
                      <span className="rounded-full bg-[#eff6ff] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#1d4ed8]">
                        {cap.badge}
                      </span>
                    </div>
                    <h3 className="mt-3 text-lg font-semibold tracking-tight text-ink-primary">{cap.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{cap.summary}</p>
                  </div>
                  <ul className="mt-5 space-y-2 border-t border-line pt-4">
                    {cap.bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2 text-xs leading-relaxed text-ink-secondary">
                        <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#eff6ff] text-[10px] font-bold text-[#1d4ed8]">
                          ✓
                        </span>
                        <span>{bullet}</span>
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
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
                Three-Stage Flow
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
                How an enterprise interview link goes from creation to hired dossier
              </h2>
            </div>
          </Reveal>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {FLOW_STEPS.map((item) => (
              <div key={item.step} className="rounded-2xl border border-line bg-inset/60 p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#1d4ed8]">{item.step}</span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-medium text-ink-secondary">
                    {item.who}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-semibold text-ink-primary">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="space-y-6">
          <Reveal>
            <div className="max-w-3xl">
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
                Choose Your Track
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
                How Student Prep compares with Enterprise Hiring
              </h2>
            </div>
          </Reveal>
          <div className="grid gap-6 md:grid-cols-2">
            <article className="fy-card flex flex-col justify-between p-6">
              <div>
                <span className="rounded-full bg-accent-tint px-3 py-1 font-mono text-xs font-semibold text-accent">
                  For Students &amp; Candidates
                </span>
                <h3 className="mt-3 text-xl font-semibold text-ink-primary">Self-Serve Mock Practice</h3>
                <dl className="mt-4 divide-y divide-line text-sm">
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-ink-muted">Entry flow</dt>
                    <dd className="text-right font-medium text-ink-primary">Sign up + onboard resume once</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-ink-muted">Pricing</dt>
                    <dd className="text-right font-medium text-ink-primary">1st free + free Groq key</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-ink-muted">Public proof</dt>
                    <dd className="text-right font-medium text-ink-primary">QR PDF + /u/[username]</dd>
                  </div>
                </dl>
              </div>
              <Link href="/auth" prefetch className="fy-ghost mt-6 inline-flex h-10 items-center justify-center rounded-xl text-sm font-semibold">
                Start Student Prep →
              </Link>
            </article>
            <article className="fy-card flex flex-col justify-between border-[#2563eb]/30 p-6">
              <div>
                <span className="rounded-full bg-[#eff6ff] px-3 py-1 font-mono text-xs font-semibold text-[#1d4ed8]">
                  For Enterprise &amp; Teams
                </span>
                <h3 className="mt-3 text-xl font-semibold text-ink-primary">Co-Branded Hiring Console</h3>
                <dl className="mt-4 divide-y divide-line text-sm">
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-ink-muted">Candidate flow</dt>
                    <dd className="text-right font-medium text-ink-primary">Zero login via /invite/[token]</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-ink-muted">Controls</dt>
                    <dd className="text-right font-medium text-ink-primary">IST schedule + 1 or 2 attempts</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-ink-muted">Review output</dt>
                    <dd className="text-right font-medium text-ink-primary">Scores + photos + PDF dossier</dd>
                  </div>
                </dl>
              </div>
              <Link
                href="/auth?portal=enterprise"
                prefetch
                className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-[#2563eb] text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
              >
                Launch Enterprise Portal →
              </Link>
            </article>
          </div>
        </section>
        <FaqSection
          heading="Enterprise frequently asked questions"
          subheading="Answers on organization onboarding, IST invite links, attempt caps, and verification photos."
          items={ENTERPRISE_FAQS}
        />
        <Reveal>
          <section className="fy-hero rounded-[24px] p-7 sm:p-10">
            <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-xl">
                <p className="font-mono text-xs uppercase tracking-wider text-white/80">Ready to screen candidates?</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Set up your branded Enterprise Hiring Desk in under two minutes.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-white/80">
                  Add your company logo, connect your Groq key, and generate your first no-sign-in IST interview link immediately.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/auth?portal=enterprise"
                  prefetch
                  className="inline-flex h-11 items-center justify-center rounded-xl bg-white px-6 text-sm font-semibold text-ink-primary transition-colors hover:bg-inset"
                >
                  Open Enterprise Portal
                </Link>
                <Link
                  href="/privacy"
                  prefetch
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
                >
                  Read privacy model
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