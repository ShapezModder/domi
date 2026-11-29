"use client";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
export function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  if (reduced) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.45, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line pt-10 pb-8">
      <div className="flex flex-col justify-between gap-8 md:flex-row md:items-center">
        <div className="space-y-2">
          <Link href="/" prefetch className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-ink-primary">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-xs font-semibold text-white">
              d
            </span>
            <span>domi</span>
          </Link>
          <p className="max-w-sm text-xs leading-relaxed text-ink-muted">
            AI-powered 1-on-1 voice mock interviews, local-first resume intelligence, and cryptographically verifiable readiness reports.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-medium text-ink-secondary">
          <Link href="/how-it-works" prefetch className="transition-colors hover:text-accent">
            How it works
          </Link>
          <Link href="/evaluation" prefetch className="transition-colors hover:text-accent">
            Evaluation
          </Link>
          <Link href="/privacy" prefetch className="transition-colors hover:text-accent">
            Privacy
          </Link>
          <Link href="/auth" prefetch className="transition-colors hover:text-accent">
            Get started
          </Link>
        </nav>
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-6 text-xs text-ink-muted">
        <span>domi — AI Powered Interview Assistant</span>
        <span>Built for students, universities, and early-career engineers</span>
      </div>
    </footer>
  );
}
