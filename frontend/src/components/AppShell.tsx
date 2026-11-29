"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { warmupStt } from "@/lib/sttClient";
import { useAuth } from "./AuthProvider";
import { RandomLetterSwap } from "./RandomLetterSwap";
const AUTH_NAV_LINKS = [
  { href: "/dashboard", label: "Overview" },
  { href: "/interview/setup", label: "New interview" },
  { href: "/profile", label: "Profile" },
];
const PUBLIC_NAV_LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/evaluation", label: "Evaluation" },
  { href: "/privacy", label: "Privacy" },
];
export function AppShell({ children, fullBleed = false }: { children: ReactNode; fullBleed?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  useEffect(() => {
    if (user) {
      warmupStt();
    }
  }, [user]);
  const handleLogout = async () => {
    setSigningOut(true);
    setMenuOpen(false);
    try {
      await logout();
      router.replace("/auth");
    } finally {
      setSigningOut(false);
    }
  };
  const navItems = user ? AUTH_NAV_LINKS : PUBLIC_NAV_LINKS;
  return (
    <div className="min-h-screen overflow-x-clip bg-canvas text-ink-primary print:block print:h-auto print:overflow-visible">
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 px-4 pt-3 sm:px-6 print:hidden">
        <div className="fy-nav-pill pointer-events-auto mx-auto flex w-full max-w-5xl items-center justify-between gap-4 rounded-full border px-3 py-2 shadow-[0_12px_32px_-16px_rgba(22,91,56,0.22)] sm:px-4">
          <Link
            href={user ? "/dashboard" : "/"}
            prefetch
            aria-label="domi home"
            className="relative z-10 inline-flex shrink-0 items-center justify-center rounded-full border border-line/80 bg-white px-3.5 py-1.5 shadow-sm"
          >
            <Image
              src="/domi-logo.png"
              alt="domi"
              width={110}
              height={36}
              priority
              className="h-5 w-auto object-contain select-none"
            />
          </Link>
          <nav aria-label="Primary" className="relative z-10 hidden items-center gap-6 md:flex">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch
                  className={`px-1 py-1 text-sm font-medium transition-colors ${
                    active ? "text-accent" : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  <RandomLetterSwap
                    label={item.label}
                    staggerDuration={0.025}
                    transition={{ duration: 0.6, type: "spring" }}
                  />
                </Link>
              );
            })}
          </nav>
          <div className="relative z-10 flex shrink-0 items-center gap-2">
            {user ? (
              <>
                <span className="hidden rounded-full border border-line bg-inset px-3 py-1 text-xs font-medium text-ink-secondary lg:inline-flex">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={handleLogout}
                  className="hidden rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary disabled:opacity-50 md:inline-flex"
                >
                  {signingOut ? "Signing out..." : "Sign out"}
                </button>
              </>
            ) : (
              <div className="hidden items-center gap-3 md:flex">
                <Link
                  href="/auth"
                  prefetch
                  className="px-1.5 py-1 text-sm font-medium text-ink-secondary transition-colors hover:text-ink-primary"
                >
                  <RandomLetterSwap
                    label="Sign in"
                    staggerDuration={0.025}
                    transition={{ duration: 0.6, type: "spring" }}
                  />
                </Link>
                <Link
                  href="/auth"
                  prefetch
                  className="rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
                >
                  Get started
                </Link>
              </div>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-label="Toggle navigation menu"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-sm font-medium text-ink-primary transition-colors hover:bg-inset md:hidden"
            >
              {menuOpen ? "✕" : "☰"}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="pointer-events-auto mx-auto mt-2 max-w-5xl rounded-2xl border border-line bg-surface/95 p-3 shadow-[0_14px_34px_-16px_rgba(19,26,21,0.2)] backdrop-blur-md md:hidden">
            <nav aria-label="Mobile" className="flex flex-col gap-1">
              {navItems.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    onClick={() => setMenuOpen(false)}
                    className={`rounded-full px-4 py-2 text-sm font-medium ${
                      active ? "bg-accent-tint text-accent" : "text-ink-secondary hover:bg-inset"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              {user ? (
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={handleLogout}
                  className="mt-1.5 rounded-full border border-line px-4 py-2 text-left text-sm font-medium text-ink-secondary disabled:opacity-50"
                >
                  {signingOut ? "Signing out..." : "Sign out"}
                </button>
              ) : (
                <Link
                  href="/auth"
                  prefetch
                  onClick={() => setMenuOpen(false)}
                  className="mt-1.5 rounded-full bg-accent px-4 py-2 text-center text-sm font-medium text-white"
                >
                  Sign in / Get started
                </Link>
              )}
            </nav>
          </div>
        )}
      </header>
      <main
        key={pathname}
        className={
          fullBleed
            ? "fy-page-in w-full pt-16"
            : "fy-page-in mx-auto max-w-6xl px-4 pt-24 pb-8 sm:px-6 sm:pt-24 sm:pb-10"
        }
      >
        {children}
      </main>
    </div>
  );
}
