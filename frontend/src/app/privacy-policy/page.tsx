import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Reveal, SiteFooter } from "@/components/MarketingChrome";
import { Breadcrumbs } from "@/components/SeoBlocks";
import { buildPageMetadata } from "@/lib/seo";
export const metadata: Metadata = buildPageMetadata({
  title: "Privacy Policy & Data Governance",
  description:
    "domi Privacy Policy covering local browser OCR and speech processing, structured account data, verification codes, and account deletion rights.",
  path: "/privacy-policy",
  keywords: ["domi privacy policy", "student interview data governance"],
});
const SECTIONS = [
  {
    code: "01",
    title: "Local-First Browser Processing",
    items: [
      "Continuous webcam video frames used for framing and landmark checks stay inside your browser memory.",
      "PDF resumes are parsed locally on your device. Your original PDF file never leaves your browser.",
      "Spoken microphone audio is transcribed locally via in-browser speech-to-text before interview turns are evaluated.",
      "Voice replies are synthesized without storing raw voiceprints.",
    ],
  },
  {
    code: "02",
    title: "Account & Session Records",
    items: [
      "Account & Identity: User ID, email address, display name, unique username, profile photo URL, bio, and social links you add.",
      "Structured Resume Context: Extracted skills, project titles, target role, and onboarding preferences you confirm.",
      "Interview Records: Question-and-answer transcripts, 6-signal evaluation scores, speaking pace (WPM), pause metrics, and feedback.",
      "Verification Ledger: Cryptographic HMAC-SHA256 verification codes backing exported PDF reports.",
    ],
  },
  {
    code: "03",
    title: "How We Use Your Data",
    items: [
      "Personalize Maya’s spoken follow-up questions to your actual engineering projects and target role.",
      "Display your longitudinal score history, dashboard insights, and transcript coaching.",
      "Render your public student profile at /u/[username] and OpenGraph preview cards when you share your link.",
      "Allow recruiters or institutions to verify signed readiness reports.",
    ],
  },
  {
    code: "04",
    title: "Visibility, Retention & Your Controls",
    items: [
      "We do not sell candidate data, serve third-party ads, or train external public models on your webcam or raw PDFs.",
      "You can edit your username, avatar, bio, and social links at any time from your Profile workspace.",
      "To request full account export or permanent deletion of your account records, contact manika.founder@makersneedmore.com.",
    ],
  },
];
export default function PrivacyPolicyPage() {
  return (
    <AppShell>
      <div className="space-y-12 pb-6">
        <section className="space-y-4 pt-2 sm:pt-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Privacy", href: "/privacy" },
              { label: "Privacy Policy" },
            ]}
          />
          <Reveal>
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-accent-tint/70 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Legal &amp; Data Governance
            </div>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-ink-primary sm:text-5xl">
              Privacy Policy
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-secondary">
              Last updated: November 2026. This policy explains what domi processes strictly inside your browser, what structured records are stored under your account, and how you control your data.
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
