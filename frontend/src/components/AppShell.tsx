"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { warmupStt } from "@/lib/sttClient";
import { useAuth } from "./AuthProvider";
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
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas text-ink-primary print:block print:h-auto print:overflow-visible">
      <header className="z-40 shrink-0 border-b border-line bg-surface print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <Link
              href={user ? "/dashboard" : "/"}
              prefetch
              className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-ink-primary"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-xs font-semibold text-white">
                d
              </span>
              <span>domi</span>
            </Link>
            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              {(user ? AUTH_NAV_LINKS : PUBLIC_NAV_LINKS).map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                      active
                        ? "bg-accent-tint text-accent"
                        : "text-ink-secondary hover:bg-inset hover:text-ink-primary"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <span className="hidden rounded-full border border-line bg-canvas px-3 py-1 text-xs font-medium text-ink-secondary sm:inline-flex">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={handleLogout}
                  className="hidden rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary disabled:opacity-50 md:inline-flex"
                >
                  {signingOut ? "Signing out..." : "Sign out"}
                </button>
              </>
            ) : (
              <div className="hidden items-center gap-2 md:flex">
                <Link
                  href="/auth"
                  prefetch
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-ink-secondary transition-colors hover:text-ink-primary"
                >
                  Sign in
                </Link>
                <Link
                  href="/auth"
                  prefetch
                  className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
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
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-sm font-medium text-ink-primary md:hidden"
            >
              {menuOpen ? "✕" : "☰"}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="border-t border-line bg-surface px-4 py-3 md:hidden">
            <nav aria-label="Mobile" className="flex flex-col gap-1">
              {(user ? AUTH_NAV_LINKS : PUBLIC_NAV_LINKS).map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    onClick={() => setMenuOpen(false)}
                    className={`rounded-lg px-3 py-2 text-sm font-medium ${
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
                  className="mt-2 rounded-lg border border-line px-3 py-2 text-left text-sm font-medium text-ink-secondary disabled:opacity-50"
                >
                  {signingOut ? "Signing out..." : "Sign out"}
                </button>
              ) : (
                <Link
                  href="/auth"
                  prefetch
                  onClick={() => setMenuOpen(false)}
                  className="mt-2 rounded-lg bg-accent px-3 py-2 text-center text-sm font-medium text-white"
                >
                  Sign in / Get started
                </Link>
              )}
            </nav>
          </div>
        )}
      </header>
      <div className="fy-scroll-stage flex-1 overflow-y-auto overflow-x-hidden print:overflow-visible">
        <main
          key={pathname}
          className={
            fullBleed
              ? "fy-page-in w-full"
              : "fy-page-in mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8"
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
}
