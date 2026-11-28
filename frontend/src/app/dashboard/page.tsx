"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { OnboardingWizard } from "@/components/OnboardingWizard";
import { DashboardSkeleton } from "@/components/PageSkeleton";
import { fetchProfile, listInterviews, pingHealth } from "@/lib/api";
import { getCachedInterviews, getCachedProfile, setCachedInterviews, setCachedProfile } from "@/lib/dataCache";
import type { InterviewSession, UserProfile } from "@/lib/types";
export default function DashboardPage() {
  const router = useRouter();
  const { user, loading, getIdToken } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [interviews, setInterviews] = useState<InterviewSession[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    pingHealth();
  }, []);
  useEffect(() => {
    if (!loading && !user) {
      router.replace("/auth");
      return;
    }
    if (!user) return;
    let active = true;
    const cachedProf = getCachedProfile(user.uid);
    const cachedList = getCachedInterviews(user.uid);
    if (cachedProf) {
      setProfile(cachedProf.user);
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
  }, [loading, user, getIdToken, router]);
  const completed = interviews.filter((i) => i.status === "completed" && i.overall_score !== null);
  const avgScore =
    completed.length > 0
      ? (completed.reduce((sum, item) => sum + Number(item.overall_score || 0), 0) / completed.length).toFixed(1)
      : "—";
  const needsOnboarding = Boolean(profile && !profile.onboarding_completed);
  return (
    <AppShell>
      {needsOnboarding && profile && (
        <OnboardingWizard
          profile={profile}
          getIdToken={getIdToken}
          onCompleted={(updated) => {
            setProfile(updated);
            if (user) {
              setCachedProfile(user.uid, updated, getCachedProfile(user.uid)?.latestResume || null);
            }
          }}
        />
      )}
      {busy && !profile ? (
        <DashboardSkeleton />
      ) : (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
              {profile?.full_name ? `Welcome back, ${profile.full_name.split(" ")[0]}` : "Interview overview"}
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Track your mock interview scores and start a tailored practice session.
            </p>
          </div>
          <Link
            href="/interview/setup"
            className="rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            Start mock interview
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-line bg-surface p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Completed sessions</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink-primary">
              {completed.length}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Average score</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink-primary">
              {avgScore}
              {avgScore !== "—" && <span className="text-sm font-normal text-ink-muted"> / 10</span>}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Primary level</p>
            <p className="mt-2 text-lg font-semibold capitalize text-ink-primary">
              {profile?.experience_level || "beginner"}
            </p>
          </div>
        </div>
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-status-fail">
            {error}
          </div>
        )}
        <section className="rounded-xl border border-line bg-surface">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-base font-semibold text-ink-primary">Recent interviews</h2>
          </div>
          {busy ? (
            <div className="p-6 text-sm text-ink-secondary">Loading interview history...</div>
          ) : interviews.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-ink-primary">No mock interviews yet</p>
              <p className="mt-1 text-sm text-ink-secondary">
                Upload your resume, pick a role, and complete your first guided session.
              </p>
              <Link
                href="/interview/setup"
                className="mt-4 inline-flex rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
              >
                Start your first interview
              </Link>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-line text-xs font-medium uppercase tracking-wider text-ink-muted">
                      <th className="px-5 py-3">Role</th>
                      <th className="px-5 py-3">Difficulty</th>
                      <th className="px-5 py-3">Questions</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Score</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line text-sm">
                    {interviews.map((item) => (
                      <tr key={item.id} className="hover:bg-inset/40">
                        <td className="px-5 py-3.5 font-medium text-ink-primary">{item.role}</td>
                        <td className="px-5 py-3.5 capitalize text-ink-secondary">{item.difficulty}</td>
                        <td className="px-5 py-3.5 font-mono tabular-nums text-ink-secondary">{item.total_questions}</td>
                        <td className="px-5 py-3.5">
                          <span className="rounded-md border border-line bg-canvas px-2 py-0.5 text-xs font-medium capitalize text-ink-secondary">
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
                            className="text-xs font-medium text-accent hover:underline"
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
                {interviews.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 p-4">
                    <div>
                      <p className="text-sm font-medium text-ink-primary">{item.role}</p>
                      <p className="mt-0.5 text-xs capitalize text-ink-secondary">
                        {item.difficulty} · {item.total_questions} questions · {item.status.replace("_", " ")}
                      </p>
                    </div>
                    <Link
                      href={
                        item.status === "completed"
                          ? `/interview/${item.id}/report`
                          : `/interview/${item.id}`
                      }
                      className="shrink-0 rounded-md border border-line px-3 py-1.5 text-xs font-medium text-accent"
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
      </div>
      )}
    </AppShell>
  );
}
