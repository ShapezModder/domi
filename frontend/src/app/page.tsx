"use client";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { AppShell } from "@/components/AppShell";
export default function HomePage() {
  const { user, loading } = useAuth();
  return (
    <AppShell>
      <div className="space-y-16 py-6 sm:py-12">
        <section className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <span className="inline-flex items-center rounded-full border border-line bg-surface px-3 py-1 font-mono text-xs font-medium text-accent">
              AI-powered mock interviews for students
            </span>
            <h1 className="text-3xl font-semibold tracking-tight text-ink-primary sm:text-5xl sm:leading-[1.12]">
              Practice real 1-on-1 interviews built around your resume and voice.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-ink-secondary">
              domi reads your resume locally in your browser, conducts a natural spoken interview with Maya, measures clarity and pacing, and issues a signed assessment report you can share or print.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {!loading && user ? (
                <Link
                  href="/dashboard"
                  className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
                >
                  Open workspace
                </Link>
              ) : (
                <Link
                  href="/auth"
                  className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
                >
                  Start practicing free
                </Link>
              )}
              <Link
                href={user ? "/interview/setup" : "/auth"}
                className="rounded-lg border border-line bg-surface px-5 py-2.5 text-sm font-medium text-ink-primary transition-colors hover:border-line-strong hover:bg-inset"
              >
                Configure mock interview
              </Link>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <span className="font-mono text-xs font-medium text-ink-muted">Live session preview</span>
                <span className="rounded-md bg-accent-tint px-2 py-0.5 font-mono text-xs font-medium text-accent">
                  8.4 / 10
                </span>
              </div>
              <div className="mt-4 space-y-3">
                <div className="rounded-xl border border-line bg-canvas p-3.5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">Maya · Follow-up</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-primary">
                    &ldquo;You mentioned building an AI model earlier, and just now you highlighted frontend as your core strength. How did you connect those two in your project?&rdquo;
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-line bg-canvas p-2.5">
                    <div className="font-mono text-sm font-semibold tabular-nums text-ink-primary">8.5</div>
                    <div className="text-[11px] text-ink-muted">Accuracy</div>
                  </div>
                  <div className="rounded-lg border border-line bg-canvas p-2.5">
                    <div className="font-mono text-sm font-semibold tabular-nums text-ink-primary">136</div>
                    <div className="text-[11px] text-ink-muted">WPM pace</div>
                  </div>
                  <div className="rounded-lg border border-line bg-canvas p-2.5">
                    <div className="font-mono text-sm font-semibold tabular-nums text-ink-primary">9.0</div>
                    <div className="text-[11px] text-ink-muted">Ethics</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section id="workflow" className="space-y-6 border-t border-line pt-12">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">How it works</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary">
              Three steps from onboarding to a verified report
            </h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-line bg-surface p-6">
              <p className="font-mono text-xs text-ink-muted">01 · Onboard once</p>
              <h3 className="mt-2 text-base font-semibold text-ink-primary">Silent local resume parsing</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                Upload your resume once. OCRia-nano-1 extracts your projects, skills, and interests directly on your device and saves them for every future session.
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface p-6">
              <p className="font-mono text-xs text-ink-muted">02 · Speak naturally</p>
              <h3 className="mt-2 text-base font-semibold text-ink-primary">Hands-free 1-on-1 conversation</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                Maya starts with your background and hobbies, cross-questions your claims against your expertise, and tests pressure and ethical judgment.
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface p-6">
              <p className="font-mono text-xs text-ink-muted">03 · Verify & share</p>
              <h3 className="mt-2 text-base font-semibold text-ink-primary">Printable QR-signed report</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                Export a clean white-page assessment PDF stamped with an HMAC-SHA256 signature and scannable QR verification link.
              </p>
            </div>
          </div>
        </section>
        <section id="rubric" className="grid gap-6 rounded-2xl border border-line bg-surface p-6 sm:p-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">Evaluation rubric</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary">
              Scored across technical depth and human delivery
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Every response is evaluated against six concrete signals rather than generic keyword matching.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
            {[
              ["Technical correctness", "Accuracy of concepts, APIs, and engineering trade-offs."],
              ["Conceptual depth", "Understanding why systems behave the way they do."],
              ["Clarity & structure", "Concise, logical storytelling without rambling."],
              ["Smoothness & confidence", "Speaking pace, long pauses, fillers, and repetitions."],
              ["Completeness", "Handling constraints, edge cases, and follow-through."],
              ["Ethical judgment", "Integrity, data safety, ownership, and pressure composure."],
            ].map(([title, desc]) => (
              <div key={title} className="rounded-xl border border-line bg-canvas p-4">
                <p className="text-sm font-medium text-ink-primary">{title}</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{desc}</p>
              </div>
            ))}
          </div>
        </section>
        <section id="privacy" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-accent-tint/50 p-6 sm:p-8">
          <div className="max-w-2xl">
            <h2 className="text-lg font-semibold text-ink-primary">
              Camera video, speech transcription, and PDF OCR stay on your device.
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Your webcam stream is never uploaded, and your resume file never leaves your browser.
            </p>
          </div>
          <Link
            href={user ? "/interview/setup" : "/auth"}
            className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            {user ? "Start an interview" : "Create free account"}
          </Link>
        </section>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-xs text-ink-muted">
          <span>domi — AI Powered Interview Assistant</span>
          <span>Built for students and early-career engineers</span>
        </footer>
      </div>
    </AppShell>
  );
}
