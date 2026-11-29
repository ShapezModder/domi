"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import { EnterpriseOnboarding } from "@/components/EnterpriseOnboarding";
import { GroqKeyModal } from "@/components/GroqKeyModal";
import { DashboardSkeleton } from "@/components/PageSkeleton";
import { SelectField } from "@/components/SelectField";
import { createEnterpriseInvite, fetchProfile, listEnterpriseInvites } from "@/lib/api";
import { getCachedProfile, setCachedProfile } from "@/lib/dataCache";
import { getNowIstInputValue } from "@/lib/ist";
import { ROLES, SUGGESTED_INTERESTS, type DifficultyLevel, type EnterpriseInviteSummary, type UserProfile } from "@/lib/types";
type InviteFilter = "all" | "pending" | "completed";
const DIFFICULTY_OPTIONS: { value: DifficultyLevel; label: string }[] = [
  { value: "beginner", label: "Beginner / Junior" },
  { value: "intermediate", label: "Intermediate / Mid" },
  { value: "advanced", label: "Advanced / Senior" },
];
const QUESTION_OPTIONS = [
  { value: 4, label: "4 questions (~10 min)" },
  { value: 6, label: "6 questions (~15 min)" },
  { value: 8, label: "8 questions (~20 min)" },
  { value: 10, label: "10 questions (~25 min)" },
] as const;
export default function EnterpriseDashboardPage() {
  const router = useRouter();
  const { user, getIdToken } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [invites, setInvites] = useState<EnterpriseInviteSummary[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [groqModalOpen, setGroqModalOpen] = useState(false);
  const [candidateName, setCandidateName] = useState("");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [role, setRole] = useState<string>(ROLES[0]);
  const [customRole, setCustomRole] = useState("");
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("intermediate");
  const [totalQuestions, setTotalQuestions] = useState<number>(6);
  const [scheduledIst, setScheduledIst] = useState<string>(() => getNowIstInputValue());
  const [enforceSchedule, setEnforceSchedule] = useState(false);
  const [maxAttempts, setMaxAttempts] = useState<1 | 2>(1);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [newlyCreatedLink, setNewlyCreatedLink] = useState("");
  const [copiedToken, setCopiedToken] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<InviteFilter>("all");
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);
  useEffect(() => {
    if (!user) return;
    let active = true;
    const cached = getCachedProfile(user.uid);
    if (cached) {
      setProfile(cached.user);
      if (cached.user.account_type !== "enterprise") {
        router.replace("/dashboard");
        return;
      }
    }
    (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const profRes = await fetchProfile(token);
        if (!active) return;
        setProfile(profRes.user);
        setCachedProfile(user.uid, profRes.user, profRes.latest_resume?.parsed_json || null);
        if (profRes.user.account_type !== "enterprise") {
          router.replace("/dashboard");
          return;
        }
        const invRes = await listEnterpriseInvites(token);
        if (!active) return;
        setInvites(invRes.invites);
        if (profRes.user.enterprise_onboarding_completed && !profRes.user.has_groq_key) {
          setGroqModalOpen(true);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load enterprise desk");
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, getIdToken, router]);
  const completedInvites = useMemo(
    () => invites.filter((item) => item.attempts_used > 0),
    [invites]
  );
  const pendingInvites = useMemo(
    () => invites.filter((item) => item.attempts_used === 0),
    [invites]
  );
  const avgScore = useMemo(() => {
    const scored = invites.filter((i) => i.latest_score !== null && i.latest_score !== undefined);
    if (scored.length === 0) return "—";
    const sum = scored.reduce((acc, i) => acc + Number(i.latest_score || 0), 0);
    return (sum / scored.length).toFixed(1);
  }, [invites]);
  const filteredInvites = useMemo(() => {
    return invites.filter((item) => {
      if (filter === "pending" && item.attempts_used > 0) return false;
      if (filter === "completed" && item.attempts_used === 0) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.candidate_name.toLowerCase().includes(q) ||
          item.role.toLowerCase().includes(q) ||
          item.candidate_email.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [invites, filter, searchQuery]);
  const buildInviteUrl = (token: string) => {
    if (origin) return `${origin}/invite/${token}`;
    return `/invite/${token}`;
  };
  const handleCopy = (token: string) => {
    const url = buildInviteUrl(token);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    setCopiedToken(token);
    window.setTimeout(() => {
      setCopiedToken((prev) => (prev === token ? "" : prev));
    }, 2200);
  };
  const toggleInterest = (topic: string) => {
    setSelectedInterests((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : prev.length < 6 ? [...prev, topic] : prev
    );
  };
  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile?.has_groq_key) {
      setGroqModalOpen(true);
      return;
    }
    const finalRole = role === "__custom__" ? customRole.trim() : role;
    if (!candidateName.trim() || finalRole.length < 2) {
      setCreateError("Candidate name and role are required.");
      return;
    }
    setCreateError("");
    setCreating(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired. Please sign in again.");
      const res = await createEnterpriseInvite(token, {
        candidate_name: candidateName.trim(),
        candidate_email: candidateEmail.trim(),
        role: finalRole,
        difficulty,
        interests: selectedInterests,
        total_questions: totalQuestions,
        scheduled_at_ist: scheduledIst || getNowIstInputValue(),
        enforce_schedule: enforceSchedule,
        max_attempts: maxAttempts,
        notes: notes.trim(),
      });
      setInvites((prev) => [res.invite, ...prev]);
      setNewlyCreatedLink(buildInviteUrl(res.invite.invite_token));
      setCandidateName("");
      setCandidateEmail("");
      setNotes("");
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Could not create candidate link");
    } finally {
      setCreating(false);
    }
  };
  if (busy && !profile) {
    return <DashboardSkeleton />;
  }
  if (profile && !profile.enterprise_onboarding_completed) {
    return (
      <div className="space-y-6">
        <EnterpriseOnboarding
          profile={profile}
          getIdToken={getIdToken}
          onSaved={(updated) => {
            setProfile(updated);
            if (user) {
              setCachedProfile(user.uid, updated, null);
            }
            if (!updated.has_groq_key) {
              setGroqModalOpen(true);
            }
          }}
        />
      </div>
    );
  }
  const unlocked = Boolean(profile?.has_groq_key);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex items-center gap-4">
          {profile?.company_logo_url ? (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white p-1.5">
              <Image
                src={profile.company_logo_url}
                alt={profile.company_name || "Organization"}
                width={56}
                height={56}
                unoptimized
                className="max-h-full w-auto object-contain"
              />
            </div>
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-line bg-accent-tint font-mono text-lg font-bold text-accent">
              {(profile?.company_name || "E").slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#2563eb]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#1d4ed8]">
                Enterprise Console
              </span>
              {profile?.company_industry && (
                <span className="text-xs text-ink-muted">{profile.company_industry}</span>
              )}
            </div>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink-primary sm:text-2xl">
              {profile?.company_name || "Enterprise Hiring Desk"}
            </h1>
            <p className="text-xs text-ink-secondary">
              Schedule no-sign-in candidate interviews in IST and review every attempt, score, and captured snapshot.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {unlocked ? (
            <button
              type="button"
              onClick={() => setGroqModalOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-4 text-xs font-semibold text-[#1d4ed8] transition-colors hover:bg-blue-100 sm:text-sm"
            >
              <span className="h-2 w-2 rounded-full bg-[#2563eb]" />
              <span>Manage Groq Key</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setGroqModalOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2563eb] px-5 text-xs font-semibold text-white shadow-[0_10px_24px_-10px_rgba(37,99,235,0.75)] transition-colors hover:bg-[#1d4ed8] sm:text-sm"
            >
              <span>Add Groq Key to Unlock</span>
            </button>
          )}
          <Link
            href="/enterprise/profile"
            className="fy-ghost inline-flex h-10 items-center justify-center rounded-full px-4 text-xs font-medium sm:text-sm"
          >
            Company Settings
          </Link>
        </div>
      </div>
      {!unlocked && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-200 bg-blue-50/75 p-5">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#1d4ed8]">
              Action Required · Workspace Locked
            </p>
            <h2 className="mt-1 text-base font-semibold text-ink-primary">
              Add your organization Groq API key to unlock creating interview links
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Every invited candidate session runs directly on your Groq API key so candidates never need an account or credit card.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setGroqModalOpen(true)}
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-[#2563eb] px-5 text-xs font-semibold text-white hover:bg-[#1d4ed8]"
          >
            Connect Groq Key Now
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-status-fail">
          {error}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="fy-hero flex min-h-[124px] flex-col justify-between rounded-[20px] p-5">
          <p className="text-xs font-medium text-[#d4eee0]">Invite Links Created</p>
          <p className="font-mono text-3xl font-semibold text-white">{invites.length}</p>
          <p className="text-xs text-[#cdeedb]">Unique no-sign-in candidate URLs</p>
        </article>
        <article className="fy-card flex min-h-[124px] flex-col justify-between p-5">
          <p className="text-xs font-medium text-ink-muted">Candidates Attempted</p>
          <p className="font-mono text-3xl font-semibold text-ink-primary">{completedInvites.length}</p>
          <p className="text-xs text-ink-secondary">Reports &amp; webcam photos ready</p>
        </article>
        <article className="fy-card flex min-h-[124px] flex-col justify-between p-5">
          <p className="text-xs font-medium text-ink-muted">Awaiting Attempt</p>
          <p className="font-mono text-3xl font-semibold text-ink-primary">{pendingInvites.length}</p>
          <p className="text-xs text-ink-secondary">Scheduled in IST (UTC+05:30)</p>
        </article>
        <article className="fy-card flex min-h-[124px] flex-col justify-between p-5">
          <p className="text-xs font-medium text-ink-muted">Average Candidate Score</p>
          <p className="font-mono text-3xl font-semibold text-accent">{avgScore}</p>
          <p className="text-xs text-ink-secondary">Out of 10 across latest attempts</p>
        </article>
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="fy-card relative overflow-hidden p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-line pb-4">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">Create Interview Link</h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Schedule candidate in IST and set 1 or 2 attempts.
              </p>
            </div>
            {!unlocked && (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-status-warn">
                Key Required
              </span>
            )}
          </div>
          <form onSubmit={handleCreateInvite} className={`mt-4 space-y-3.5 ${!unlocked ? "opacity-60" : ""}`}>
            <div>
              <label htmlFor="inv-cand-name" className="block text-xs font-medium text-ink-secondary">
                Candidate Full Name *
              </label>
              <input
                id="inv-cand-name"
                type="text"
                required
                disabled={!unlocked}
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="Priya Nair"
                className="mt-1 h-9 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none disabled:cursor-not-allowed"
              />
            </div>
            <div>
              <label htmlFor="inv-cand-email" className="block text-xs font-medium text-ink-secondary">
                Candidate Email (optional)
              </label>
              <input
                id="inv-cand-email"
                type="email"
                disabled={!unlocked}
                value={candidateEmail}
                onChange={(e) => setCandidateEmail(e.target.value)}
                placeholder="priya@example.com"
                className="mt-1 h-9 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none disabled:cursor-not-allowed"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="inv-role" className="block text-xs font-medium text-ink-secondary">
                  Role *
                </label>
                <div className="mt-1">
                  <SelectField
                    id="inv-role"
                    value={role}
                    options={[
                      ...ROLES.map((r) => ({ value: r, label: r })),
                      { value: "__custom__", label: "Custom role title..." },
                    ]}
                    onChange={(val) => setRole(val)}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="inv-diff" className="block text-xs font-medium text-ink-secondary">
                  Difficulty
                </label>
                <div className="mt-1">
                  <SelectField
                    id="inv-diff"
                    value={difficulty}
                    options={DIFFICULTY_OPTIONS}
                    onChange={setDifficulty}
                  />
                </div>
              </div>
            </div>
            {role === "__custom__" && (
              <div>
                <label htmlFor="inv-custom-role" className="block text-xs font-medium text-ink-secondary">
                  Custom Role Title *
                </label>
                <input
                  id="inv-custom-role"
                  type="text"
                  required
                  disabled={!unlocked}
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value)}
                  placeholder="Staff Platform Engineer"
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none disabled:cursor-not-allowed"
                />
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="inv-questions" className="block text-xs font-medium text-ink-secondary">
                  Question Count
                </label>
                <div className="mt-1">
                  <SelectField
                    id="inv-questions"
                    value={totalQuestions}
                    options={QUESTION_OPTIONS}
                    onChange={setTotalQuestions}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary">
                  Allowed Attempts
                </label>
                <div className="mt-1 grid grid-cols-2 rounded-xl border border-line bg-inset p-1 text-xs font-semibold">
                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => setMaxAttempts(1)}
                    className={`rounded-lg py-1.5 transition-colors disabled:cursor-not-allowed ${
                      maxAttempts === 1 ? "bg-surface text-accent shadow-sm" : "text-ink-secondary"
                    }`}
                  >
                    1 Attempt
                  </button>
                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => setMaxAttempts(2)}
                    className={`rounded-lg py-1.5 transition-colors disabled:cursor-not-allowed ${
                      maxAttempts === 2 ? "bg-surface text-accent shadow-sm" : "text-ink-secondary"
                    }`}
                  >
                    2 Attempts
                  </button>
                </div>
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="inv-ist-time" className="block text-xs font-medium text-ink-secondary">
                  Scheduled Date &amp; Time
                </label>
                <span className="rounded bg-accent-tint px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent">
                  IST (UTC+05:30)
                </span>
              </div>
              <input
                id="inv-ist-time"
                type="datetime-local"
                required
                disabled={!unlocked}
                value={scheduledIst}
                onChange={(e) => setScheduledIst(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none disabled:cursor-not-allowed"
              />
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  disabled={!unlocked}
                  checked={enforceSchedule}
                  onChange={(e) => setEnforceSchedule(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-line text-accent focus:ring-accent"
                />
                <span>Lock start button until scheduled IST time</span>
              </label>
            </div>
            <div>
              <span className="block text-xs font-medium text-ink-secondary">Focus Topics (optional)</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {SUGGESTED_INTERESTS.map((topic) => {
                  const active = selectedInterests.includes(topic);
                  return (
                    <button
                      key={topic}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => toggleInterest(topic)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed ${
                        active
                          ? "border-accent bg-accent-tint text-accent"
                          : "border-line bg-canvas text-ink-secondary hover:border-line-strong"
                      }`}
                    >
                      {topic}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label htmlFor="inv-notes" className="block text-xs font-medium text-ink-secondary">
                Note shown on invite page (optional)
              </label>
              <input
                id="inv-notes"
                type="text"
                disabled={!unlocked}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Backend platform hiring round 1"
                className="mt-1 h-9 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none disabled:cursor-not-allowed"
              />
            </div>
            {createError && (
              <p role="alert" className="text-xs font-medium text-status-fail">
                {createError}
              </p>
            )}
            <button
              type="submit"
              disabled={!unlocked || creating}
              className="fy-primary h-10 w-full rounded-full px-5 text-xs font-semibold transition-opacity disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
            >
              {!unlocked
                ? "Locked: Add Groq Key to Generate Link"
                : creating
                  ? "Generating Invite Link..."
                  : "Generate Candidate Interview Link"}
            </button>
          </form>
          {newlyCreatedLink && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs">
              <p className="font-semibold text-status-pass">Candidate link generated</p>
              <p className="mt-1 break-all font-mono text-[11px] text-ink-primary">{newlyCreatedLink}</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const token = newlyCreatedLink.split("/invite/")[1] || "";
                    if (token) handleCopy(token);
                  }}
                  className="rounded-full bg-accent px-3 py-1 text-[11px] font-semibold text-white"
                >
                  Copy Shareable Link
                </button>
                <a
                  href={newlyCreatedLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full border border-line bg-white px-3 py-1 text-[11px] font-medium text-ink-primary hover:border-accent"
                >
                  Open Link ↗
                </a>
              </div>
            </div>
          )}
        </section>
        <section className="fy-card p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">
                Candidate Links, Attempts &amp; Reports
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Inspect attempt timestamps, complete reports, and all captured camera photos.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", "completed", "pending"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors ${
                    filter === tab
                      ? "bg-accent text-white"
                      : "border border-line bg-inset/50 text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search candidate name, email, or role..."
              className="h-9 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>
          {filteredInvites.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-line bg-inset/40 p-8 text-center">
              <p className="text-sm font-medium text-ink-primary">
                {invites.length === 0 ? "No candidate interview links created yet" : "No matching invites"}
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                {unlocked
                  ? "Fill out the candidate scheduler on the left to generate your first no-sign-in interview link."
                  : "Connect your Groq API key above to unlock creating scheduled candidate links."}
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {filteredInvites.map((inv) => {
                const isDone = inv.attempts_used >= inv.max_attempts;
                const isCopied = copiedToken === inv.invite_token;
                return (
                  <li
                    key={inv.id}
                    className="rounded-2xl border border-line bg-canvas p-4 transition-colors hover:border-line-strong"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-ink-primary">{inv.candidate_name}</h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                              isDone
                                ? "bg-emerald-50 text-status-pass"
                                : inv.attempts_used > 0 || inv.has_in_progress
                                  ? "bg-amber-50 text-status-warn"
                                  : "bg-inset text-ink-secondary"
                            }`}
                          >
                            {inv.attempts_used} / {inv.max_attempts} attempt{inv.max_attempts > 1 ? "s" : ""}
                            {inv.has_in_progress ? " · In progress" : isDone ? " · Completed" : ""}
                          </span>
                          {inv.captures_count > 0 && (
                            <span className="rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-secondary">
                              {inv.captures_count} photo{inv.captures_count > 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 break-words text-xs text-ink-secondary">
                          {inv.role} · <span className="capitalize">{inv.difficulty}</span> · {inv.total_questions} Qs
                          {inv.candidate_email ? ` · ${inv.candidate_email}` : ""}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-ink-muted">
                          Scheduled: {inv.scheduled_at_ist_label}
                        </p>
                        {inv.latest_completed_at_ist ? (
                          <p className="mt-0.5 font-mono text-[11px] text-status-pass">
                            Last completed: {inv.latest_completed_at_ist}
                          </p>
                        ) : inv.latest_started_at_ist ? (
                          <p className="mt-0.5 font-mono text-[11px] text-status-warn">
                            Started: {inv.latest_started_at_ist}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-xl font-semibold text-accent">
                          {inv.latest_score !== null && inv.latest_score !== undefined
                            ? inv.latest_score.toFixed(1)
                            : "—"}
                        </p>
                        <p className="text-[11px] text-ink-muted">Score / 10</p>
                      </div>
                    </div>
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopy(inv.invite_token)}
                          className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:border-accent hover:text-accent"
                        >
                          {isCopied ? "Copied link!" : "Copy invite link"}
                        </button>
                        <a
                          href={buildInviteUrl(inv.invite_token)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
                        >
                          Preview page ↗
                        </a>
                      </div>
                      <Link
                        href={`/enterprise/invites/${inv.id}`}
                        className="rounded-full bg-accent-tint px-3.5 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-white"
                      >
                        Inspect Reports &amp; Photos →
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      <GroqKeyModal
        open={groqModalOpen}
        initialMode={unlocked ? "manage" : "setup"}
        profile={profile}
        getIdToken={getIdToken}
        onClose={() => setGroqModalOpen(false)}
        onUserUpdated={(updated) => {
          setProfile(updated);
          if (user) {
            setCachedProfile(user.uid, updated, null);
          }
        }}
      />
    </div>
  );
}
