"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { GroqKeyModal } from "@/components/GroqKeyModal";
import { OnboardingWizard } from "@/components/OnboardingWizard";
import { DashboardSkeleton } from "@/components/PageSkeleton";
import { fetchProfile, listInterviews, pingHealth } from "@/lib/api";
import { getCachedInterviews, getCachedProfile, setCachedInterviews, setCachedProfile } from "@/lib/dataCache";
import type { InterviewSession, UserProfile } from "@/lib/types";
type StatusFilter = "all" | "completed" | "in_progress";
const DAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];
const UNLOCK_TAGLINES = ["100% Free", "No Credit Card", "Free Forever"];
export default function DashboardPage() {
  const router = useRouter();
  const { user, getIdToken } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [hasSavedResume, setHasSavedResume] = useState(false);
  const [interviews, setInterviews] = useState<InterviewSession[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [groqModalOpen, setGroqModalOpen] = useState(false);
  const [promoIndex, setPromoIndex] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    pingHealth();
  }, []);
  useEffect(() => {
    if (profile?.has_groq_key) return;
    const timer = window.setInterval(() => {
      setPromoIndex((prev) => (prev + 1) % UNLOCK_TAGLINES.length);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [profile?.has_groq_key]);
  useEffect(() => {
    if (!user) return;
    let active = true;
    const cachedProf = getCachedProfile(user.uid);
    const cachedList = getCachedInterviews(user.uid);
    if (cachedProf) {
      setProfile(cachedProf.user);
      setHasSavedResume(Boolean(cachedProf.latestResume));
      setBusy(false);
    }
    if (cachedList) {
      setInterviews(cachedList);
      setBusy(false);
    }
    (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const [profRes, listRes] = await Promise.all([fetchProfile(token), listInterviews(token)]);
        if (!active) return;
        setProfile(profRes.user);
        setHasSavedResume(Boolean(profRes.latest_resume?.parsed_json));
        setInterviews(listRes.interviews);
        setCachedProfile(user.uid, profRes.user, profRes.latest_resume?.parsed_json || null);
        setCachedInterviews(user.uid, listRes.interviews);
      } catch (err) {
        if (active && !cachedProf) setError(err instanceof Error ? err.message : "Failed to load dashboard");
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, getIdToken]);
  const completed = useMemo(
    () => interviews.filter((i) => i.status === "completed" && i.overall_score !== null),
    [interviews]
  );
  const inProgress = useMemo(
    () => interviews.filter((i) => i.status === "in_progress"),
    [interviews]
  );
  const avgScore =
    completed.length > 0
      ? (completed.reduce((sum, item) => sum + Number(item.overall_score || 0), 0) / completed.length).toFixed(1)
      : "—";
  const bestScore =
    completed.length > 0
      ? Math.max(...completed.map((item) => Number(item.overall_score || 0))).toFixed(1)
      : "—";
  const weeklyBars = useMemo(() => {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const item of interviews) {
      const d = new Date(item.started_at);
      if (!Number.isNaN(d.getTime())) {
        counts[d.getDay()] += 1;
      }
    }
    const maxVal = Math.max(1, ...counts);
    return DAY_LABELS.map((label, idx) => ({
      label,
      count: counts[idx],
      pct: counts[idx] > 0 ? Math.max(24, Math.round((counts[idx] / maxVal) * 100)) : 14,
      active: counts[idx] > 0,
    }));
  }, [interviews]);
  const filteredInterviews = useMemo(() => {
    return interviews.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return item.role.toLowerCase().includes(q) || item.difficulty.toLowerCase().includes(q);
      }
      return true;
    });
  }, [interviews, statusFilter, searchQuery]);
  const latestCompleted = completed[0] || null;
  const activeSession = inProgress[0] || null;
  const needsOnboarding = Boolean(profile && !profile.onboarding_completed && profile.account_type !== "enterprise");
  useEffect(() => {
    if (profile?.account_type === "enterprise") {
      router.replace("/enterprise");
    }
  }, [profile?.account_type, router]);
  if (profile?.account_type === "enterprise") {
    return <DashboardSkeleton />;
  }
  return (
    <>
      {busy && !profile ? (
        <DashboardSkeleton />
      ) : needsOnboarding && profile ? (
        <OnboardingWizard
          profile={profile}
          getIdToken={getIdToken}
          onCompleted={(updated) => {
            setProfile(updated);
            setHasSavedResume(true);
            if (user) {
              setCachedProfile(user.uid, updated, getCachedProfile(user.uid)?.latestResume || null);
            }
          }}
        />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink-primary sm:text-[28px]">
                Dashboard
              </h1>
              <p className="mt-1 text-sm text-ink-secondary">
                {profile?.full_name
                  ? `Welcome back, ${profile.full_name.split(" ")[0]}. Your interview readiness in one calm place.`
                  : "Track your mock interview performance and start a tailored session."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {profile?.has_groq_key ? (
                <button
                  type="button"
                  onClick={() => setGroqModalOpen(true)}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-4 text-xs font-semibold text-[#1d4ed8] transition-colors hover:bg-blue-100 sm:text-sm"
                >
                  <span className="h-2 w-2 rounded-full bg-[#2563eb]" />
                  <span>Manage Your Key</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setGroqModalOpen(true)}
                  className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#2563eb] px-4 text-xs font-semibold text-white shadow-[0_10px_24px_-10px_rgba(37,99,235,0.7)] ring-2 ring-[#2563eb]/20 transition-colors hover:bg-[#1d4ed8] sm:text-sm"
                >
                  <span>Unlock Unlimited Interviews</span>
                  <span className="inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold tracking-tight text-white">
                    {UNLOCK_TAGLINES.map((tag) => (
                      <span
                        key={tag}
                        aria-hidden="true"
                        className="invisible col-start-1 row-start-1 select-none"
                      >
                        {tag}
                      </span>
                    ))}
                    <span
                      key={promoIndex}
                      className="fy-step-in col-start-1 row-start-1 text-center"
                    >
                      {UNLOCK_TAGLINES[promoIndex]}
                    </span>
                  </span>
                </button>
              )}
              <Link
                href="/interview/setup"
                className="fy-primary inline-flex h-10 items-center justify-center rounded-full px-5 text-sm font-medium transition-opacity"
              >
                New Interview
              </Link>
              <Link
                href="/profile"
                className="fy-ghost inline-flex h-10 items-center justify-center rounded-full px-5 text-sm font-medium transition-colors"
              >
                Edit Profile
              </Link>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <article className="fy-hero flex min-h-[148px] flex-col justify-between rounded-[20px] p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-medium text-[#f1f8f3]">Total Interviews</h2>
                <Link
                  href="/interview/setup"
                  aria-label="Start new interview"
                  className="grid h-8 w-8 place-items-center rounded-full bg-white/15 text-xs text-white transition-colors hover:bg-white/25"
                >
                  ↗
                </Link>
              </div>
              <p className="font-mono text-3xl font-semibold tracking-tight text-white">
                {interviews.length}
              </p>
              <p className="text-xs text-[#cdeedb]">Across your target roles</p>
            </article>
            <article className="fy-card flex min-h-[148px] flex-col justify-between p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-medium text-ink-primary">Completed</h2>
                <span className="rounded-md bg-accent-tint px-2 py-0.5 font-mono text-[11px] font-medium text-accent">
                  Done
                </span>
              </div>
              <p className="font-mono text-3xl font-semibold tracking-tight text-ink-primary">
                {completed.length}
              </p>
              <p className="text-xs text-ink-secondary">Signed reports ready</p>
            </article>
            <article className="fy-card flex min-h-[148px] flex-col justify-between p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-medium text-ink-primary">Average Score</h2>
                <span className="font-mono text-xs text-ink-muted">/ 10</span>
              </div>
              <p className="font-mono text-3xl font-semibold tracking-tight text-accent">
                {avgScore}
              </p>
              <p className="text-xs text-ink-secondary">Overall readiness average</p>
            </article>
            <article className="fy-card flex min-h-[148px] flex-col justify-between p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-medium text-ink-primary">Best Score</h2>
                <span className="font-mono text-xs text-ink-muted">Peak</span>
              </div>
              <p className="font-mono text-3xl font-semibold tracking-tight text-ink-primary">
                {bestScore}
              </p>
              <p className="text-xs text-ink-secondary">
                {inProgress.length > 0 ? `${inProgress.length} in progress` : "Personal benchmark"}
              </p>
            </article>
          </div>
          <div className="grid gap-4 lg:grid-cols-12">
            <section className="fy-card flex flex-col justify-between p-5 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-medium tracking-tight text-ink-primary">
                  Weekly Practice
                </h2>
                <span className="font-mono text-xs text-ink-muted">Sessions by day</span>
              </div>
              <div className="mt-6 flex h-36 items-end justify-between gap-2.5 px-1">
                {weeklyBars.map((bar, idx) => (
                  <div key={idx} className="flex flex-1 flex-col items-center gap-2">
                    <div className="flex h-28 w-full items-end">
                      <div
                        title={`${bar.count} session(s)`}
                        style={{ height: `${bar.pct}%` }}
                        className={`w-full rounded-t-lg transition-all ${bar.active ? "bg-accent" : "bg-inset"
                          }`}
                      />
                    </div>
                    <span className="font-mono text-xs text-ink-muted">{bar.label}</span>
                  </div>
                ))}
              </div>
            </section>
            <section className="fy-card flex flex-col justify-between p-5 lg:col-span-4">
              <div>
                <h2 className="text-[17px] font-medium tracking-tight text-ink-primary">
                  Next Session
                </h2>
                <p className="mt-4 text-lg font-semibold leading-snug text-accent">
                  {activeSession
                    ? `Resume ${activeSession.role}`
                    : profile?.preferred_roles?.[0] || "Full Stack Developer"}
                </p>
                <p className="mt-1.5 text-xs text-ink-secondary">
                  Level: <span className="capitalize">{profile?.experience_level || "beginner"}</span> ·{" "}
                  {hasSavedResume ? "Saved resume ready" : "Upload resume in setup"}
                </p>
              </div>
              {!profile?.has_groq_key && completed.length >= 1 && !activeSession ? (
                <button
                  type="button"
                  onClick={() => setGroqModalOpen(true)}
                  className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-[#2563eb] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
                >
                  Unlock Unlimited (100% Free)
                </button>
              ) : (
                <Link
                  href={activeSession ? `/interview/${activeSession.id}` : "/interview/setup"}
                  className="fy-primary mt-6 inline-flex h-11 w-full items-center justify-center rounded-full text-sm font-medium transition-opacity"
                >
                  {activeSession ? "Resume Interview with Maya" : "Start Interview with Maya"}
                </Link>
              )}
            </section>
            <section className="fy-swirl flex flex-col justify-between rounded-[20px] p-5 shadow-[var(--fy-shadow)] lg:col-span-3">
              <div>
                <h2 className="text-[17px] font-medium tracking-tight text-[#eef6f1]">
                  Readiness Index
                </h2>
                <p className="mt-1 text-xs text-[#cdeedb]/80">
                  {latestCompleted ? `Latest: ${latestCompleted.role}` : "Complete 1 mock to unlock"}
                </p>
              </div>
              <p className="my-4 font-mono text-4xl font-semibold tracking-tight text-white">
                {avgScore === "—" ? "0.0" : avgScore}
                <span className="ml-1 text-base font-normal text-[#cdeedb]/80">/10</span>
              </p>
              {latestCompleted ? (
                <Link
                  href={`/interview/${latestCompleted.id}/report`}
                  className="inline-flex h-9 items-center justify-center rounded-full bg-[#f1f8f3] px-4 text-xs font-semibold text-[#131a15] transition-opacity hover:opacity-90"
                >
                  Open latest report
                </Link>
              ) : (
                <Link
                  href="/interview/setup"
                  className="inline-flex h-9 items-center justify-center rounded-full bg-[#f1f8f3] px-4 text-xs font-semibold text-[#131a15] transition-opacity hover:opacity-90"
                >
                  Run first mock
                </Link>
              )}
            </section>
          </div>
          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-status-fail">
              {error}
            </div>
          )}
          <section className="fy-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="mr-2 text-[17px] font-medium text-ink-primary">Interview History</h2>
                {(["all", "completed", "in_progress"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${statusFilter === tab
                        ? "bg-accent-tint text-accent"
                        : "text-ink-secondary hover:bg-inset"
                      }`}
                  >
                    {tab === "all" ? "All" : tab === "completed" ? "Completed" : "In Progress"}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search role..."
                className="h-9 w-full rounded-full border border-line bg-inset px-3.5 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none sm:w-56"
              />
            </div>
            {filteredInterviews.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-ink-primary">
                  {interviews.length === 0 ? "No mock interviews yet" : "No matching sessions"}
                </p>
                <p className="mt-1 text-sm text-ink-secondary">
                  {interviews.length === 0
                    ? "Start your first 1-on-1 interview with Maya."
                    : "Try clearing your filter or search query."}
                </p>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-line text-xs font-medium uppercase tracking-wider text-ink-muted">
                        <th className="px-5 py-3">Role</th>
                        <th className="px-5 py-3">Level</th>
                        <th className="px-5 py-3">Questions</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3">Score</th>
                        <th className="px-5 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line text-sm">
                      {filteredInterviews.map((item) => (
                        <tr key={item.id} className="hover:bg-inset/60">
                          <td className="px-5 py-3.5 font-medium text-ink-primary">{item.role}</td>
                          <td className="px-5 py-3.5 capitalize text-ink-secondary">{item.difficulty}</td>
                          <td className="px-5 py-3.5 font-mono tabular-nums text-ink-secondary">
                            {item.total_questions}
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`rounded-md px-2.5 py-0.5 text-xs font-medium capitalize ${item.status === "completed"
                                  ? "bg-accent-tint text-accent"
                                  : "bg-[#fdf3e2] text-[#b06d0a]"
                                }`}
                            >
                              {item.status.replace("_", " ")}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 font-mono tabular-nums text-ink-primary">
                            {item.overall_score !== null ? `${Number(item.overall_score).toFixed(1)} / 10` : "—"}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <Link
                              href={
                                item.status === "completed"
                                  ? `/interview/${item.id}/report`
                                  : `/interview/${item.id}`
                              }
                              className="fy-ghost inline-flex rounded-full px-3.5 py-1 text-xs font-medium transition-colors"
                            >
                              {item.status === "completed" ? "View report" : "Resume"}
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="divide-y divide-line md:hidden">
                  {filteredInterviews.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-ink-primary">{item.role}</p>
                        <p className="mt-0.5 text-xs capitalize text-ink-secondary">
                          {item.difficulty} · {item.total_questions} Qs · {item.status.replace("_", " ")}
                        </p>
                      </div>
                      <Link
                        href={
                          item.status === "completed"
                            ? `/interview/${item.id}/report`
                            : `/interview/${item.id}`
                        }
                        className="fy-ghost shrink-0 rounded-full px-3 py-1.5 text-xs font-medium"
                      >
                        {item.status === "completed"
                          ? item.overall_score !== null
                            ? `${Number(item.overall_score).toFixed(1)}/10`
                            : "Report"
                          : "Resume"}
                      </Link>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
          <GroqKeyModal
            open={groqModalOpen}
            initialMode={profile?.has_groq_key ? "manage" : "setup"}
            profile={profile}
            getIdToken={getIdToken}
            onClose={() => setGroqModalOpen(false)}
            onUserUpdated={(updated) => {
              setProfile(updated);
              if (user) {
                setCachedProfile(user.uid, updated, getCachedProfile(user.uid)?.latestResume || null);
              }
            }}
          />
        </div>
      )}
    </>
  );
}
