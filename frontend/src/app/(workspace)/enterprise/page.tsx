"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import { EnterpriseOnboarding } from "@/components/EnterpriseOnboarding";
import { GroqKeyModal } from "@/components/GroqKeyModal";
import { DashboardSkeleton } from "@/components/PageSkeleton";
import { SelectField } from "@/components/SelectField";
import {
  createEnterpriseInvite,
  createEnterpriseInvitesBatch,
  createEnterpriseTemplate,
  deleteEnterpriseTemplate,
  fetchProfile,
  listEnterpriseInvites,
  listEnterpriseTemplates,
} from "@/lib/api";
import { mergeContextDocuments, parseContextFileLocally } from "@/lib/contextDocumentParser";
import { getCachedProfile, setCachedProfile } from "@/lib/dataCache";
import { getNowIstInputValue } from "@/lib/ist";
import {
  ENTERPRISE_DOMAINS,
  ROLES,
  SUGGESTED_INTERESTS,
  type DifficultyLevel,
  type EnterpriseInviteSummary,
  type EnterpriseTemplate,
  type SessionContextJSON,
  type UserProfile,
} from "@/lib/types";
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
const PROMPT_PRESETS: Array<{ label: string; prompt: string }> = [
  {
    label: "Knowledge Check & Feedback",
    prompt:
      "Take this session as a knowledge check and feedback gathering conversation, not a formal job interview. Gather the participant's ideas and ask about the technical details, trade-offs, and reasoning behind them based strictly on the provided context.",
  },
  {
    label: "Product / Idea Gathering",
    prompt:
      "Conduct a collaborative discovery session to gather ideas and feedback on the concepts in the provided context. Ask clarifying follow-ups on technical feasibility, implementation details, and edge cases.",
  },
  {
    label: "Context-Grounded Assessment",
    prompt:
      "Assess the candidate's understanding strictly based on the provided context document. Ask targeted technical and practical questions directly tied to the concepts in the context.",
  },
];
export default function EnterpriseDashboardPage() {
  const router = useRouter();
  const { user, getIdToken } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [invites, setInvites] = useState<EnterpriseInviteSummary[]>([]);
  const [templates, setTemplates] = useState<EnterpriseTemplate[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [groqModalOpen, setGroqModalOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateStatus, setTemplateStatus] = useState("");
  const [batchMode, setBatchMode] = useState(false);
  const [batchCandidatesText, setBatchCandidatesText] = useState("");
  const [candidateName, setCandidateName] = useState("");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [domain, setDomain] = useState<string>(ENTERPRISE_DOMAINS[0]);
  const [customDomain, setCustomDomain] = useState("");
  const [role, setRole] = useState<string>(ROLES[0]);
  const [customRole, setCustomRole] = useState("");
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("intermediate");
  const [totalQuestions, setTotalQuestions] = useState<number>(6);
  const [scheduledIst, setScheduledIst] = useState<string>(() => getNowIstInputValue());
  const [enforceSchedule, setEnforceSchedule] = useState(false);
  const [maxAttempts, setMaxAttempts] = useState<1 | 2>(1);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [sessionPrompt, setSessionPrompt] = useState("");
  const [contextJson, setContextJson] = useState<SessionContextJSON | null>(null);
  const [contextFileNames, setContextFileNames] = useState<string[]>([]);
  const [contextBusy, setContextBusy] = useState(false);
  const [contextError, setContextError] = useState("");
  const [showContextPreview, setShowContextPreview] = useState(false);
  const [evaluateCandidate, setEvaluateCandidate] = useState(true);
  const [notes, setNotes] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [newlyCreatedLink, setNewlyCreatedLink] = useState("");
  const [newlyCreatedBatchCount, setNewlyCreatedBatchCount] = useState(0);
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
        const [invRes, tplRes] = await Promise.all([
          listEnterpriseInvites(token),
          listEnterpriseTemplates(token),
        ]);
        if (!active) return;
        setInvites(invRes.invites);
        setTemplates(tplRes.templates);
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
  const resolveFinalDomain = () => (domain === "__other__" ? customDomain.trim() : domain);
  const resolveFinalRole = () => (role === "__custom__" ? customRole.trim() : role);
  const applyTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    setTemplateStatus("");
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    setTemplateName(tpl.name);
    if (tpl.domain) {
      if ((ENTERPRISE_DOMAINS as readonly string[]).includes(tpl.domain)) {
        setDomain(tpl.domain);
        setCustomDomain("");
      } else {
        setDomain("__other__");
        setCustomDomain(tpl.domain);
      }
    }
    if (tpl.role) {
      if ((ROLES as readonly string[]).includes(tpl.role)) {
        setRole(tpl.role);
        setCustomRole("");
      } else {
        setRole("__custom__");
        setCustomRole(tpl.role);
      }
    }
    setDifficulty(tpl.difficulty);
    setTotalQuestions(tpl.total_questions);
    setMaxAttempts(tpl.max_attempts === 2 ? 2 : 1);
    setSelectedInterests(tpl.interests || []);
    setSessionPrompt(tpl.session_prompt || "");
    const ctx = tpl.context_json && "sections" in tpl.context_json ? (tpl.context_json as SessionContextJSON) : null;
    setContextJson(ctx);
    setContextFileNames(tpl.context_file_names || []);
    setEvaluateCandidate(tpl.evaluate_candidate !== false);
    setNotes(tpl.notes || "");
  };
  const handleContextFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    setContextError("");
    setContextBusy(true);
    try {
      let merged = contextJson;
      const names = [...contextFileNames];
      for (const file of files) {
        const parsed = await parseContextFileLocally(file);
        merged = mergeContextDocuments(merged, parsed);
        if (!names.includes(file.name)) names.push(file.name);
      }
      setContextJson(merged);
      setContextFileNames(names);
    } catch (err) {
      setContextError(err instanceof Error ? err.message : "Failed to convert file locally on device.");
    } finally {
      setContextBusy(false);
    }
  };
  const handleSaveTemplate = async () => {
    const cleanName = templateName.trim();
    if (cleanName.length < 2) {
      setTemplateStatus("Enter a template name (min 2 chars) to save.");
      return;
    }
    setSavingTemplate(true);
    setTemplateStatus("");
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired.");
      const res = await createEnterpriseTemplate(token, {
        name: cleanName,
        domain: resolveFinalDomain(),
        role: resolveFinalRole() || resolveFinalDomain() || cleanName,
        difficulty,
        interests: selectedInterests,
        total_questions: totalQuestions,
        max_attempts: maxAttempts,
        session_prompt: sessionPrompt.trim(),
        context_json: contextJson,
        context_file_names: contextFileNames,
        evaluate_candidate: evaluateCandidate,
        notes: notes.trim(),
      });
      setTemplates((prev) => [res.template, ...prev]);
      setSelectedTemplateId(res.template.id);
      setTemplateStatus("Template saved! You can reuse it for any number of candidates.");
    } catch (err) {
      setTemplateStatus(err instanceof Error ? err.message : "Could not save template.");
    } finally {
      setSavingTemplate(false);
    }
  };
  const handleDeleteTemplate = async (tplId: string) => {
    try {
      const token = await getIdToken();
      if (!token) return;
      await deleteEnterpriseTemplate(token, tplId);
      setTemplates((prev) => prev.filter((t) => t.id !== tplId));
      if (selectedTemplateId === tplId) {
        setSelectedTemplateId("");
      }
    } catch {
      // ignore
    }
  };
  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile?.has_groq_key) {
      setGroqModalOpen(true);
      return;
    }
    const finalDomain = resolveFinalDomain();
    const finalRole = resolveFinalRole() || finalDomain || "Custom Session";
    setCreateError("");
    setNewlyCreatedBatchCount(0);
    if (batchMode) {
      if (!selectedTemplateId) {
        setCreateError("Save or select a template first to generate batch candidate links.");
        return;
      }
      const parsedCandidates = batchCandidatesText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [namePart, emailPart] = line.split(",").map((s) => s.trim());
          return { candidate_name: namePart || "", candidate_email: emailPart || "" };
        })
        .filter((c) => c.candidate_name.length >= 2);
      if (parsedCandidates.length === 0) {
        setCreateError("Enter at least one candidate (e.g. 'Priya Nair, priya@example.com' per line).");
        return;
      }
      setCreating(true);
      try {
        const token = await getIdToken();
        if (!token) throw new Error("Session expired. Please sign in again.");
        const res = await createEnterpriseInvitesBatch(token, {
          template_id: selectedTemplateId,
          candidates: parsedCandidates,
          scheduled_at_ist: scheduledIst || getNowIstInputValue(),
          enforce_schedule: enforceSchedule,
          notes: notes.trim(),
        });
        setInvites((prev) => [...res.invites, ...prev]);
        setNewlyCreatedBatchCount(res.invites.length);
        setNewlyCreatedLink(res.invites[0] ? buildInviteUrl(res.invites[0].invite_token) : "");
        setBatchCandidatesText("");
      } catch (err) {
        setCreateError(err instanceof Error ? err.message : "Could not create batch links");
      } finally {
        setCreating(false);
      }
      return;
    }
    if (!candidateName.trim() || finalRole.length < 2) {
      setCreateError("Candidate name and role/domain are required.");
      return;
    }
    setCreating(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired. Please sign in again.");
      const res = await createEnterpriseInvite(token, {
        candidate_name: candidateName.trim(),
        candidate_email: candidateEmail.trim(),
        role: finalRole,
        domain: finalDomain,
        template_id: selectedTemplateId || null,
        difficulty,
        interests: selectedInterests,
        total_questions: totalQuestions,
        scheduled_at_ist: scheduledIst || getNowIstInputValue(),
        enforce_schedule: enforceSchedule,
        max_attempts: maxAttempts,
        session_prompt: sessionPrompt.trim(),
        context_json: contextJson,
        context_file_names: contextFileNames,
        evaluate_candidate: evaluateCandidate,
        notes: notes.trim(),
      });
      setInvites((prev) => [res.invite, ...prev]);
      setNewlyCreatedLink(buildInviteUrl(res.invite.invite_token));
      setCandidateName("");
      setCandidateEmail("");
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
            <div className="rounded-xl border border-line bg-inset/40 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-primary">Session Template</span>
                {selectedTemplateId && (
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(selectedTemplateId)}
                    className="text-[11px] font-medium text-status-fail hover:underline"
                  >
                    Delete Selected
                  </button>
                )}
              </div>
              <SelectField
                id="inv-template"
                value={selectedTemplateId}
                options={[
                  { value: "", label: "— Create from scratch or pick a saved template —" },
                  ...templates.map((t) => ({
                    value: t.id,
                    label: `${t.name} (${t.evaluate_candidate === false ? "No Eval" : "Eval"} · ${t.total_questions} Qs)`,
                  })),
                ]}
                onChange={applyTemplate}
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  disabled={!unlocked}
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="Template name (e.g. Q4 Feedback & Tech Check)"
                  className="h-8 flex-1 rounded-lg border border-line bg-surface px-3 text-xs text-ink-primary focus:border-accent focus:outline-none disabled:cursor-not-allowed"
                />
                <button
                  type="button"
                  disabled={!unlocked || savingTemplate}
                  onClick={handleSaveTemplate}
                  className="h-8 shrink-0 rounded-lg border border-accent bg-accent-tint px-3 text-xs font-semibold text-accent hover:bg-accent hover:text-white disabled:opacity-50"
                >
                  {savingTemplate ? "Saving..." : "Save Template"}
                </button>
              </div>
              {templateStatus && <p className="text-[11px] text-accent">{templateStatus}</p>}
            </div>

            <div className="grid grid-cols-2 rounded-xl border border-line bg-inset p-1 text-xs font-semibold">
              <button
                type="button"
                disabled={!unlocked}
                onClick={() => setBatchMode(false)}
                className={`rounded-lg py-1.5 transition-colors ${!batchMode ? "bg-surface text-accent shadow-sm" : "text-ink-secondary"}`}
              >
                Single Candidate
              </button>
              <button
                type="button"
                disabled={!unlocked}
                onClick={() => setBatchMode(true)}
                className={`rounded-lg py-1.5 transition-colors ${batchMode ? "bg-surface text-accent shadow-sm" : "text-ink-secondary"}`}
              >
                Many Links (Template)
              </button>
            </div>

            {batchMode ? (
              <div>
                <label htmlFor="inv-batch-cands" className="block text-xs font-medium text-ink-secondary">
                  Candidates (one per line: Name, Email optional) *
                </label>
                <textarea
                  id="inv-batch-cands"
                  rows={3}
                  disabled={!unlocked}
                  value={batchCandidatesText}
                  onChange={(e) => setBatchCandidatesText(e.target.value)}
                  placeholder={"Priya Nair, priya@example.com\nRohan Verma, rohan@example.com"}
                  className="mt-1 w-full rounded-xl border border-line bg-inset/50 p-3 text-xs text-ink-primary focus:border-accent focus:bg-surface focus:outline-none disabled:cursor-not-allowed"
                />
              </div>
            ) : (
              <>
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
              </>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="inv-domain" className="block text-xs font-medium text-ink-secondary">
                  Domain *
                </label>
                <div className="mt-1">
                  <SelectField
                    id="inv-domain"
                    value={domain}
                    options={[
                      ...ENTERPRISE_DOMAINS.map((d) => ({ value: d, label: d })),
                      { value: "__other__", label: "Other (Custom Domain)..." },
                    ]}
                    onChange={(val) => setDomain(val)}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="inv-role" className="block text-xs font-medium text-ink-secondary">
                  Role / Session Title *
                </label>
                <div className="mt-1">
                  <SelectField
                    id="inv-role"
                    value={role}
                    options={[
                      ...ROLES.map((r) => ({ value: r, label: r })),
                      { value: "__custom__", label: "Custom role / session title..." },
                    ]}
                    onChange={(val) => setRole(val)}
                  />
                </div>
              </div>
            </div>

            {domain === "__other__" && (
              <div>
                <label htmlFor="inv-custom-domain" className="block text-xs font-medium text-ink-secondary">
                  Custom Domain *
                </label>
                <input
                  id="inv-custom-domain"
                  type="text"
                  required
                  disabled={!unlocked}
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  placeholder="e.g. Embedded Robotics, Retail Ops, Customer Research"
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none disabled:cursor-not-allowed"
                />
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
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
              <div>
                <label className="block text-xs font-medium text-ink-secondary">
                  Evaluate Candidate?
                </label>
                <button
                  type="button"
                  disabled={!unlocked}
                  onClick={() => setEvaluateCandidate((prev) => !prev)}
                  className={`mt-1 flex h-9 w-full items-center justify-between rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    evaluateCandidate
                      ? "border-emerald-300 bg-emerald-50 text-status-pass"
                      : "border-amber-300 bg-amber-50 text-status-warn"
                  }`}
                >
                  <span>{evaluateCandidate ? "Evaluation ON (Scored)" : "No Evaluation (Q&A + Ideal Answers)"}</span>
                  <span className="font-mono text-[10px] uppercase">{evaluateCandidate ? "ON" : "OFF"}</span>
                </button>
              </div>
            </div>
            {!evaluateCandidate && (
              <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-status-warn">
                No-Evaluation Mode: Report will only include questions asked, participant answers, suggested answers they could have given, and proctoring/cheating detection (remains ON).
              </p>
            )}

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="inv-prompt" className="block text-xs font-medium text-ink-secondary">
                  Session Instruction / AI Agent Prompt
                </label>
                <span className="text-[10px] text-ink-muted">Guides what &amp; how Maya asks</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {PROMPT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => setSessionPrompt(preset.prompt)}
                    className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[10px] font-medium text-ink-secondary hover:border-accent hover:text-accent"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
              <textarea
                id="inv-prompt"
                rows={3}
                disabled={!unlocked}
                value={sessionPrompt}
                onChange={(e) => setSessionPrompt(e.target.value)}
                placeholder="e.g. Take this session as a knowledge check and feedback session—do not interview them formally, just gather their ideas and ask about the technical details based strictly on the context."
                className="mt-1.5 w-full rounded-xl border border-line bg-inset/50 p-3 text-xs text-ink-primary focus:border-accent focus:bg-surface focus:outline-none disabled:cursor-not-allowed"
              />
            </div>

            <div className="rounded-xl border border-line bg-inset/40 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-primary">Context Document (Word, PPT, Doc, MD, PDF)</span>
                <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-status-pass">
                  Converted on Device · JSON Only
                </span>
              </div>
              <p className="text-[11px] text-ink-secondary">
                Files are converted to structured JSON locally in your browser—zero file uploads. Everything asked stays strictly grounded in this context.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary hover:border-accent hover:text-accent">
                  <input
                    type="file"
                    multiple
                    disabled={!unlocked || contextBusy}
                    accept=".docx,.doc,.pptx,.ppt,.md,.markdown,.txt,.pdf"
                    onChange={handleContextFilesSelected}
                    className="hidden"
                  />
                  <span>{contextBusy ? "Converting locally..." : "Select Context File(s)"}</span>
                </label>
                {contextJson && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowContextPreview((v) => !v)}
                      className="rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] font-medium text-ink-secondary hover:text-ink-primary"
                    >
                      {showContextPreview ? "Hide JSON" : "Preview JSON"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContextJson(null);
                        setContextFileNames([]);
                        setShowContextPreview(false);
                      }}
                      className="text-[11px] font-medium text-status-fail hover:underline"
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>
              {contextError && <p className="text-[11px] text-status-fail">{contextError}</p>}
              {contextFileNames.length > 0 && (
                <p className="font-mono text-[11px] text-ink-secondary">
                  Loaded: {contextFileNames.join(", ")} ({contextJson?.sections.length || 0} sections)
                </p>
              )}
              {showContextPreview && contextJson && (
                <pre className="max-h-40 overflow-auto rounded-lg border border-line bg-surface p-2.5 font-mono text-[10px] text-ink-secondary">
                  {JSON.stringify(contextJson, null, 2)}
                </pre>
              )}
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
              <p className="font-semibold text-status-pass">
                {newlyCreatedBatchCount > 1
                  ? `${newlyCreatedBatchCount} candidate links generated from template`
                  : "Candidate link generated"}
              </p>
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
                          {inv.role}
                          {inv.domain ? ` (${inv.domain})` : ""} · <span className="capitalize">{inv.difficulty}</span> · {inv.total_questions} Qs
                          {inv.evaluate_candidate === false ? " · No Eval" : ""}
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
                        {inv.evaluate_candidate === false ? (
                          <>
                            <p className="font-mono text-sm font-semibold text-status-warn">No Eval</p>
                            <p className="text-[11px] text-ink-muted">Q&amp;A + Integrity</p>
                          </>
                        ) : (
                          <>
                            <p className="font-mono text-xl font-semibold text-accent">
                              {inv.latest_score !== null && inv.latest_score !== undefined
                                ? inv.latest_score.toFixed(1)
                                : "—"}
                            </p>
                            <p className="text-[11px] text-ink-muted">Score / 10</p>
                          </>
                        )}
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
