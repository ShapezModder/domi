"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { fetchProfile } from "@/lib/api";
import { getCachedProfile, setCachedProfile } from "@/lib/dataCache";
import { warmupStt } from "@/lib/sttClient";
import type { UserProfile } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import { RandomLetterSwap } from "./RandomLetterSwap";
const CANDIDATE_NAV_LINKS = [
  { href: "/dashboard", label: "Overview" },
  { href: "/interview/setup", label: "New interview" },
  { href: "/profile", label: "Profile" },
];
const ENTERPRISE_NAV_LINKS = [
  { href: "/enterprise", label: "Enterprise Desk" },
  { href: "/enterprise/profile", label: "Company Profile" },
];
const PUBLIC_NAV_LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/for-enterprise", label: "Enterprise" },
  { href: "/evaluation", label: "Evaluation" },
  { href: "/privacy", label: "Privacy" },
];
export function AppShell({ children, fullBleed = false }: { children: ReactNode; fullBleed?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, getIdToken } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }
    warmupStt();
    const syncFromCache = () => {
      const cached = getCachedProfile(user.uid);
      if (cached) {
        setProfile(cached.user);
      }
    };
    syncFromCache();
    window.addEventListener("domi:profile-updated", syncFromCache);
    let active = true;
    (async () => {
      try {
        const cached = getCachedProfile(user.uid);
        if (cached) return;
        const token = await getIdToken();
        if (!token || !active) return;
        const res = await fetchProfile(token);
        if (!active) return;
        setProfile(res.user);
        setCachedProfile(user.uid, res.user, res.latest_resume?.parsed_json || null);
      } catch {
      }
    })();
    return () => {
      active = false;
      window.removeEventListener("domi:profile-updated", syncFromCache);
    };
  }, [user, getIdToken]);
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
  const isEnterprise = profile?.account_type === "enterprise" || pathname.startsWith("/enterprise");
  const navItems = user ? (isEnterprise ? ENTERPRISE_NAV_LINKS : CANDIDATE_NAV_LINKS) : PUBLIC_NAV_LINKS;
  return (
    <div className="min-h-screen overflow-x-clip bg-canvas text-ink-primary print:block print:h-auto print:overflow-visible">
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 px-4 pt-3 sm:px-6 print:hidden">
        <div className="fy-nav-pill pointer-events-auto mx-auto flex w-full max-w-5xl items-center justify-between gap-4 rounded-full border px-3 py-2 shadow-[0_12px_32px_-16px_rgba(22,91,56,0.22)] sm:px-4">
          <Link
            href={user ? (isEnterprise ? "/enterprise" : "/dashboard") : "/"}
            prefetch
            aria-label="domi home"
            className="relative z-10 inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-line/80 bg-white px-3.5 py-1.5 shadow-sm"
          >
            <Image
              src="/domi-logo.webp"
              alt="domi — AI interview assistant"
              width={110}
              height={36}
              priority
              className="h-5 w-auto object-contain select-none"
            />
            {user && isEnterprise && (
              <span className="rounded-full bg-[#2563eb]/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#1d4ed8]">
                Enterprise
              </span>
            )}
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
                <span className="hidden items-center gap-2 rounded-full border border-line bg-inset px-3 py-1 text-xs font-medium text-ink-secondary lg:inline-flex">
                  {isEnterprise && profile?.company_logo_url && (
                    <Image
                      src={profile.company_logo_url}
                      alt={profile.company_name || "Company"}
                      width={18}
                      height={18}
                      unoptimized
                      className="h-4 w-4 rounded-sm object-contain"
                    />
                  )}
                  <span className="max-w-[160px] truncate">
                    {isEnterprise && profile?.company_name
                      ? profile.company_name
                      : user.displayName || user.email}
                  </span>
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
              <Link
                href="/auth"
                prefetch
                className="hidden rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover md:inline-flex"
              >
                <RandomLetterSwap
                  label="Sign in"
                  staggerDuration={0.025}
                  transition={{ duration: 0.6, type: "spring" }}
                />
              </Link>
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
                  Sign in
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
