import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Reveal, SiteFooter } from "@/components/MarketingChrome";
import { PublicCtaLink } from "@/components/PublicCtaLink";
import { Breadcrumbs, FaqSection, type FaqItem } from "@/components/SeoBlocks";
import { buildPageMetadata } from "@/lib/seo";
export const metadata: Metadata = buildPageMetadata({
  title: "Privacy Architecture - Local Browser Processing",
  description:
    "See how domi runs resume OCR, microphone speech-to-text, and vision landmark checks locally in your browser while storing only signed readiness reports and user-approved data.",
  path: "/privacy",
  keywords: ["AI interview privacy", "on-device speech transcription", "local PDF resume OCR"],
});
const LOCAL_ONLY_ITEMS = [
  {
    title: "Live webcam video stream",
    detail: "Camera framing and gaze landmark checks execute directly in your browser tab. Continuous video recordings are never saved on remote servers.",
  },
  {
    title: "PDF resume file & OCR parsing",
    detail: "Text and project highlights are extracted locally on your machine. Your raw PDF never leaves your browser.",
  },
  {
    title: "Microphone audio & speech-to-text",
    detail: "Local browser transcription converts spoken responses to text client-side before interview turns are evaluated.",
  },
  {
    title: "Speech playback synthesis",
    detail: "Question voice replies play directly without recording or retaining your raw microphone voiceprints.",
  },
];
const ACCOUNT_DATA_ITEMS = [
  {
    title: "Structured profile & skills",
    detail: "Extracted project titles, skills, target role, bio, and optional social links that you explicitly confirm.",
  },
  {
    title: "Session transcripts & 6-signal scores",
    detail: "Turn-by-turn conversation text, rubric scores, WPM/pause metrics, and coaching feedback so you can track progress.",
  },
  {
    title: "Cryptographic verification digests",
    detail: "Signed verification codes backing your exported PDF reports and /verify/[code] checks.",
  },
  {
    title: "Public handle visibility (/u/[username])",
    detail: "You choose your unique username, avatar, and which profile links appear publicly when sharing.",
  },
];
const PRIVACY_PILLARS = [
  {
    code: "01",
    title: "Zero video hoarding by design",
    body: "Students shouldn’t have to worry about full webcam recordings sitting in third-party buckets. Your live video stream stays strictly in local browser memory.",
  },
  {
    code: "02",
    title: "No raw resume hoarding",
    body: "Personal phone numbers, street addresses, or raw PDF binaries stay on your device. Only the structured engineering context you approve powers questions.",
  },
  {
    code: "03",
    title: "Verifiable without over-sharing",
    body: "Recruiters scanning your QR report see verified readiness scores, role calibration, and issue timestamp, never raw audio recordings.",
  },
  {
    code: "04",
    title: "Full profile & handle ownership",
    body: "Reserve a conflict-free username, customize your social links and intro, and update or remove profile details whenever you choose.",
  },
];
const PRIVACY_FAQS: FaqItem[] = [
  {
    question: "Does domi store raw PDF resume files on servers?",
    answer:
      "No. Resumes are parsed locally inside your browser tab so only the structured text summary, skills, and project bullets are used to guide questions.",
  },
  {
    question: "Where can I read the legal terms and deletion instructions?",
    answer:
      "Visit our dedicated Privacy Policy page or email manika.founder@makersneedmore.com for complete data export or account deletion.",
  },
];
export default function PrivacyPage() {
  return (
    <AppShell>
      <div className="space-y-14 pb-6">
        <section className="space-y-4 pt-2 sm:pt-4">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Privacy" }]} />
          <Reveal>
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-accent-tint/70 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Privacy &amp; Local-First Architecture
            </div>
            <h1 className="mt-5 max-w-4xl text-4xl font-semibold tracking-tight text-ink-primary sm:text-5xl">
              Your camera stream, voice audio, and PDF resume never leave your device.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              Most interview tools ship your webcam video and full PDF to remote servers. domi runs document parsing, speech transcription, and presence checks locally in your browser, saving only the structured results you own.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <PublicCtaLink
                authHref="/interview/setup"
                guestHref="/auth"
                authLabel="Start a private session"
                guestLabel="Create free account"
                className="fy-primary inline-flex h-11 items-center justify-center rounded-xl px-6 text-sm font-semibold transition-colors"
              />
              <Link
                href="/privacy-policy"
                prefetch
                className="inline-flex h-11 items-center justify-center rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink-primary transition-colors hover:bg-inset"
              >
                Read full privacy policy
              </Link>
            </div>
          </Reveal>
        </section>
        <section className="grid gap-6 lg:grid-cols-2">
          <Reveal>
            <div className="fy-card h-full border-accent/25 bg-accent-tint/35 p-6 sm:p-8">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-accent px-3 py-1 font-mono text-xs font-semibold text-white">
                  100% On-Device
                </span>
                <span className="font-mono text-xs text-accent">Local browser tab</span>
              </div>
              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-ink-primary">
                Processed locally inside your browser
              </h2>
              <div className="mt-6 space-y-3.5">
                {LOCAL_ONLY_ITEMS.map((item) => (
                  <div key={item.title} className="rounded-2xl border border-line bg-surface p-4">
                    <p className="text-sm font-semibold text-ink-primary">{item.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
          <Reveal delay={0.08}>
            <div className="fy-card h-full p-6 sm:p-8">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full border border-line bg-inset px-3 py-1 font-mono text-xs font-semibold text-ink-primary">
                  Your Account Ledger
                </span>
                <span className="font-mono text-xs text-ink-muted">Structured &amp; user-controlled</span>
              </div>
              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-ink-primary">
                Stored securely for your workspace
              </h2>
              <div className="mt-6 space-y-3.5">
                {ACCOUNT_DATA_ITEMS.map((item) => (
                  <div key={item.title} className="rounded-2xl border border-line bg-inset p-4">
                    <p className="text-sm font-semibold text-ink-primary">{item.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </section>
        <section className="space-y-6">
          <Reveal>
            <div>
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">Security principles</p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
                Built so students and companies can trust every session
              </h2>
            </div>
          </Reveal>
          <div className="grid gap-5 md:grid-cols-2">
            {PRIVACY_PILLARS.map((pillar, idx) => (
              <Reveal key={pillar.code} delay={idx * 0.05}>
                <article className="fy-card h-full p-6 transition-colors duration-200 hover:border-line-strong sm:p-7">
                  <span className="font-mono text-xs font-semibold text-accent">{pillar.code}</span>
                  <h3 className="mt-2.5 text-lg font-semibold text-ink-primary">{pillar.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{pillar.body}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>
        <FaqSection items={PRIVACY_FAQS} />
        <section className="fy-hero rounded-[24px] p-7 sm:p-10">
          <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <p className="font-mono text-xs uppercase tracking-wider text-white/80">Private by default</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Practice without surveillance, share only what you sign.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-white/80">
                Start practicing free with in-browser resume parsing and local speech processing.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <PublicCtaLink
                authHref="/interview/setup"
                guestHref="/auth"
                authLabel="Open interview setup"
                guestLabel="Get started free"
                className="inline-flex h-11 items-center justify-center rounded-xl bg-white px-6 text-sm font-semibold text-ink-primary transition-colors hover:bg-inset"
              />
              <Link
                href="/evaluation"
                prefetch
                className="inline-flex h-11 items-center justify-center rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
              >
                Review evaluation rubric
              </Link>
            </div>
          </div>
        </section>
      </div>
      <SiteFooter />
    </AppShell>
  );
}
