"use client";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { AppShell } from "@/components/AppShell";
export default function HomePage() {
  const { user, loading } = useAuth();
  return (
    <AppShell>
      <div className="mx-auto max-w-4xl py-8 sm:py-14">
        <div className="rounded-2xl border border-line bg-surface p-6 sm:p-10">
          <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
            domi · Mock interview workspace
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink-primary sm:text-4xl">
            Practice realistic interviews built around your resume and voice.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-secondary">
            domi parses your resume locally on your device, conducts adaptive role-specific interviews on camera, measures speech pacing and clarity, and delivers structured feedback you can act on immediately.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            {!loading && user ? (
              <Link
                href="/dashboard"
                className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
              >
                Open dashboard
              </Link>
            ) : (
              <Link
                href="/auth"
                className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
              >
                Get started
              </Link>
            )}
            <Link
              href={user ? "/interview/setup" : "/auth"}
              className="rounded-lg border border-line px-5 py-2.5 text-sm font-medium text-ink-primary transition-colors hover:border-line-strong hover:bg-inset"
            >
              Configure a mock interview
            </Link>
          </div>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-line bg-surface p-5">
            <p className="font-mono text-xs text-ink-muted">01 · On-device OCR</p>
            <p className="mt-2 text-sm font-medium text-ink-primary">Private resume extraction</p>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              Your PDF runs through OCRia-nano-1 in your browser to extract projects, skills, and interests before any question is asked.
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <p className="font-mono text-xs text-ink-muted">02 · Live delivery check</p>
            <p className="mt-2 text-sm font-medium text-ink-primary">Confidence and pacing telemetry</p>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              On-device speech transcription tracks pace, pauses, and repetitions while your camera preview stays strictly local.
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <p className="font-mono text-xs text-ink-muted">03 · Holistic rubric</p>
            <p className="mt-2 text-sm font-medium text-ink-primary">Technical, teamwork, and ethics</p>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              Adaptive follow-ups probe depth, collaboration, and ethical judgment with a concrete sample answer after every turn.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
