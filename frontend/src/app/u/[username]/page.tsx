import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { canonicalUrl } from "@/lib/seo";
import type { PublicProfile } from "@/lib/types";
const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000").replace(/\/+$/, "");
async function loadPublicProfile(username: string): Promise<PublicProfile | null> {
  try {
    const res = await fetch(`${API_BASE}/api/profile/public/${encodeURIComponent(username)}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicProfile;
  } catch {
    return null;
  }
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const profile = await loadPublicProfile(username);
  if (!profile) {
    return {
      title: "Profile not found",
      robots: {
        index: false,
        follow: false,
      },
    };
  }
  const title = `${profile.full_name} - Verified Profile`;
  const fallbackSub = [profile.degree, profile.institution].filter(Boolean).join(" at ");
  const description =
    profile.bio || (fallbackSub ? `${fallbackSub} · ${profile.experience_level}` : "Verified candidate profile on domi.");
  const url = canonicalUrl(`/u/${encodeURIComponent(username)}`);
  return {
    title,
    description,
    alternates: {
      canonical: url,
    },
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      title,
      description,
      type: "profile",
      url,
      images: [
        {
          url: `/u/${encodeURIComponent(username)}/opengraph-image`,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`/u/${encodeURIComponent(username)}/opengraph-image`],
    },
  };
}
export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const profile = await loadPublicProfile(username);
  if (!profile) {
    notFound();
  }
  const initials = (profile.full_name || "D")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
  return (
    <div className="min-h-screen bg-canvas text-ink-primary">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-ink-primary">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-white p-1 shadow-sm">
              <Image
                src="/domi-mark.webp"
                alt="domi brand mark"
                width={24}
                height={24}
                className="h-5 w-5 object-contain select-none"
              />
            </span>
            <span>domi</span>
          </Link>
          <Link
            href="/auth"
            className="fy-primary inline-flex h-9 items-center justify-center rounded-full px-4 text-xs font-medium"
          >
            Join domi
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-12">
          <section className="fy-card p-6 sm:p-8 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-5">
              <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-accent-tint text-xl font-semibold text-accent">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </div>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
                  {profile.full_name}
                </h1>
                <p className="mt-0.5 font-mono text-xs text-ink-muted">@{profile.username}</p>
                {(profile.degree || profile.institution) && (
                  <p className="mt-1.5 text-sm text-ink-secondary">
                    {[profile.degree, profile.institution].filter(Boolean).join(" · ")}
                    {profile.graduation_year ? ` (${profile.graduation_year})` : ""}
                  </p>
                )}
              </div>
            </div>
            {profile.bio && (
              <div className="mt-6 border-t border-line pt-5">
                <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">About</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-primary">{profile.bio}</p>
              </div>
            )}
            {profile.preferred_roles.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Target Roles</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {profile.preferred_roles.map((role) => (
                    <span
                      key={role}
                      className="rounded-full border border-accent/25 bg-accent-tint px-3 py-1 text-xs font-medium text-accent"
                    >
                      {role}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {profile.social_links.length > 0 && (
              <div className="mt-6 border-t border-line pt-5">
                <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Links</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {profile.social_links.map((item, idx) => (
                    <a
                      key={`${item.label}-${idx}`}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="fy-ghost inline-flex h-9 items-center justify-center rounded-full px-4 text-xs font-medium transition-colors"
                    >
                      {item.label} ↗
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>
          <div className="space-y-4 lg:col-span-4">
            <section className="fy-hero rounded-[20px] p-6">
              <p className="font-mono text-xs uppercase tracking-wider text-[#cdeedb]">
                Interview Readiness
              </p>
              <p className="mt-3 font-mono text-4xl font-semibold text-white">
                {profile.best_score !== null ? profile.best_score.toFixed(1) : "—"}
                {profile.best_score !== null && (
                  <span className="ml-1 text-base font-normal text-[#cdeedb]/80">/10</span>
                )}
              </p>
              <p className="mt-1 text-xs text-[#cdeedb]">
                Best mock score · {profile.completed_interviews_count} completed
              </p>
            </section>
            <section className="fy-swirl rounded-[20px] p-6 shadow-[var(--fy-shadow)]">
              <p className="text-sm font-medium text-[#eef6f1]">Experience Track</p>
              <p className="mt-1 text-lg font-semibold capitalize text-white">
                {profile.experience_level}
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
