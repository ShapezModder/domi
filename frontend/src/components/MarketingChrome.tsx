"use client";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { useAuth } from "@/components/AuthProvider";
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
  const { user, loading } = useAuth();
  const workspaceHref = (target: string) => (!loading && user ? target : "/auth");
  return (
    <footer className="mt-20 border-t border-line pt-12 pb-12">
      <div className="grid items-center gap-10 md:grid-cols-12">
        <div className="md:col-span-4">
          <Link href="/" prefetch className="inline-block" aria-label="domi">
            <Image
              src="/domi-footer.webp"
              alt="domi — AI Powered Interview Assistant"
              width={420}
              height={160}
              unoptimized
              className="h-auto w-full max-w-[260px] object-contain select-none"
            />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-8">
          <div className="space-y-3">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-primary">
              Platform
            </p>
            <ul className="space-y-2.5 text-sm text-ink-secondary">
              <li>
                <Link href="/" prefetch className="transition-colors hover:text-accent">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/how-it-works" prefetch className="transition-colors hover:text-accent">
                  How it works
                </Link>
              </li>
              <li>
                <Link href="/for-enterprise" prefetch className="transition-colors hover:text-accent">
                  For Enterprise
                </Link>
              </li>
              <li>
                <Link href="/evaluation" prefetch className="transition-colors hover:text-accent">
                  Evaluation
                </Link>
              </li>
              <li>
                <Link href="/privacy" prefetch className="transition-colors hover:text-accent">
                  Privacy
                </Link>
              </li>
            </ul>
          </div>
          <div className="space-y-3">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-primary">
              Workspace
            </p>
            <ul className="space-y-2.5 text-sm text-ink-secondary">
              <li>
                <Link href="/auth" prefetch className="transition-colors hover:text-accent">
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/auth?portal=enterprise" prefetch className="transition-colors hover:text-accent">
                  Enterprise Portal
                </Link>
              </li>
              <li>
                <Link href={workspaceHref("/dashboard")} prefetch className="transition-colors hover:text-accent">
                  Overview
                </Link>
              </li>
              <li>
                <Link href={workspaceHref("/interview/setup")} prefetch className="transition-colors hover:text-accent">
                  New interview
                </Link>
              </li>
              <li>
                <Link href={workspaceHref("/profile")} prefetch className="transition-colors hover:text-accent">
                  Profile
                </Link>
              </li>
            </ul>
          </div>
          <div className="col-span-2 space-y-3 sm:col-span-1">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-primary">
              Legal & Contact
            </p>
            <ul className="space-y-2.5 text-sm text-ink-secondary">
              <li>
                <Link href="/privacy-policy" prefetch className="transition-colors hover:text-accent">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <a
                  href="https://mail.google.com/mail/?view=cm&fs=1&to=manika.founder@makersneedmore.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-accent"
                >
                  Contact via Gmail
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
