"use client";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Reveal, SiteFooter } from "@/components/MarketingChrome";
const SECTIONS = [
  {
    code: "01",
    title: "Local-First Browser Processing",
    items: [
      "Webcam video frames used for framing and presence checks stay strictly inside your browser memory and are never uploaded or recorded.",
      "PDF resumes are parsed locally on your device using OCRia-nano-1. Your original PDF file never leaves your browser.",
      "Spoken microphone audio is transcribed locally via in-browser speech-to-text before interview turns are evaluated.",
      "Voice replies are synthesized without storing raw voiceprints.",
    ],
  },
  {
    code: "02",
    title: "Data Stored on Supabase",
    items: [
      "Account & Identity: User ID, email address, display name, unique conflict-free username, profile photo URL, bio, and social links you add.",
      "Structured Resume Context: Extracted skills, project titles, target role, and onboarding preferences you confirm (never the raw PDF).",
      "Interview Records: Question-and-answer transcripts, 6-signal evaluation scores, speaking pace (WPM), pause metrics, and coaching feedback.",
      "Verification Ledger: Cryptographic HMAC-SHA256 verification codes and summary metadata required to validate exported PDF reports at /verify/[code].",
    ],
  },
  {
    code: "03",
    title: "How We Use Your Data",
    items: [
      "Personalize Maya’s spoken follow-up questions to your actual engineering projects and target role.",
      "Display your longitudinal score history, dashboard insights, and transcript coaching.",
      "Render your public student profile at /u/[username] and dynamic OpenGraph preview cards when you choose to share your link.",
      "Authenticate recruiters or institutions verifying your signed readiness reports.",
    ],
  },
  {
    code: "04",
    title: "Visibility, Retention & Your Controls",
    items: [
      "We do not sell student data, serve third-party ads, or train external public models on your webcam or raw PDFs.",
      "You can edit your username, avatar, bio, and social links at any time from your Profile workspace.",
      "To request full account export or permanent deletion of your Supabase records, contact manika.founder@makersneedmore.com.",
    ],
  },
];
export default function PrivacyPolicyPage() {
  return (
    <AppShell>
      <div className="space-y-12 pb-6">
        <section className="pt-4 sm:pt-8">
          <Reveal>
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-accent-tint/70 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Legal & Data Governance
            </div>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-ink-primary sm:text-5xl">
              Privacy Policy
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-secondary">
              Last updated: November 2026. This policy explains what domi processes strictly inside your browser, what structured records are stored on Supabase, and how you control your data.
            </p>
          </Reveal>
        </section>
        <section className="grid gap-6 md:grid-cols-2">
          {SECTIONS.map((section, idx) => (
            <Reveal key={section.code} delay={idx * 0.05}>
              <article className="fy-card h-full p-6 sm:p-8">
                <span className="font-mono text-xs font-semibold text-accent">{section.code}</span>
                <h2 className="mt-2 text-xl font-semibold text-ink-primary">{section.title}</h2>
                <ul className="mt-4 space-y-3">
                  {section.items.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm leading-relaxed text-ink-secondary">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </Reveal>
          ))}
        </section>
        <section className="fy-card flex flex-wrap items-center justify-between gap-4 p-6 sm:p-8">
          <div>
            <h2 className="text-lg font-semibold text-ink-primary">Questions or data deletion requests?</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Reach our founder directly via Gmail with your account email.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href="https://mail.google.com/mail/?view=cm&fs=1&to=manika.founder@makersneedmore.com"
              target="_blank"
              rel="noopener noreferrer"
              className="fy-primary inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-semibold transition-colors"
            >
              Email manika.founder@makersneedmore.com
            </a>
            <Link
              href="/privacy"
              prefetch
              className="inline-flex h-10 items-center justify-center rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-inset"
            >
              Architecture overview
            </Link>
          </div>
        </section>
      </div>
      <SiteFooter />
    </AppShell>
  );
}
