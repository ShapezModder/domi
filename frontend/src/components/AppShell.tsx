"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { warmupStt } from "@/lib/sttClient";
import { useAuth } from "./AuthProvider";
const NAV_LINKS = [
  { href: "/dashboard", label: "Overview" },
  { href: "/interview/setup", label: "New interview" },
  { href: "/profile", label: "Profile" },
];
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (user) {
      warmupStt();
    }
  }, [user]);
  const handleLogout = async () => {
    await logout();
    router.push("/");
  };
  return (
    <div className="min-h-screen bg-canvas text-ink-primary">
      <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur-sm print:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <Link href={user ? "/dashboard" : "/"} className="flex items-center gap-2 text-base font-semibold tracking-tight text-ink-primary">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-accent text-xs font-semibold text-white">
                d
              </span>
              <span>domi</span>
            </Link>
            {user && (
              <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
                {NAV_LINKS.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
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
            )}
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <span className="hidden text-xs text-ink-muted sm:inline">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="hidden rounded-md border border-line px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary md:inline-flex"
                >
                  Sign out
                </button>
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-expanded={menuOpen}
                  aria-label="Toggle navigation menu"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line text-sm font-medium text-ink-primary md:hidden"
                >
                  {menuOpen ? "✕" : "☰"}
                </button>
              </>
            ) : (
              <Link
                href="/auth"
                className="rounded-md bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
        {user && menuOpen && (
          <div className="border-t border-line bg-surface px-4 py-3 md:hidden">
            <nav aria-label="Mobile" className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={`rounded-md px-3 py-2 text-sm font-medium ${
                      active ? "bg-accent-tint text-accent" : "text-ink-secondary hover:bg-inset"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={handleLogout}
                className="mt-2 rounded-md border border-line px-3 py-2 text-left text-sm font-medium text-ink-secondary"
              >
                Sign out
              </button>
            </nav>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
