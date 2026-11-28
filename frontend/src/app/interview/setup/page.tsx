"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { OnboardingWizard } from "@/components/OnboardingWizard";
import { FormSkeleton } from "@/components/PageSkeleton";
import { createInterview, fetchProfile, normalizeResume, pingHealth } from "@/lib/api";
import { getCachedProfile, setCachedProfile, updateCachedResume } from "@/lib/dataCache";
import { EMPTY_RESUME, heuristicParseResumeText } from "@/lib/resumeParser";
import { ROLES, SUGGESTED_INTERESTS, type DifficultyLevel, type InterviewMode, type ResumeJSON, type UserProfile } from "@/lib/types";
export default function InterviewSetupPage() {
  const router = useRouter();
  const { user, loading, getIdToken } = useAuth();
  const ocrWorkerRef = useRef<Worker | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<string>(ROLES[0]);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("intermediate");
  const [mode, setMode] = useState<InterviewMode>("coaching");
  const [totalQuestions, setTotalQuestions] = useState<number>(6);
  const [interests, setInterests] = useState<string[]>(["Web Performance", "System Design"]);
  const [customInterest, setCustomInterest] = useState("");
  const [resumeJson, setResumeJson] = useState<ResumeJSON>(EMPTY_RESUME);
  const [hasSavedResume, setHasSavedResume] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<"idle" | "running" | "done" | "error">("idle");
  const [ocrDetail, setOcrDetail] = useState("");
  const [initializing, setInitializing] = useState(true);
  const [starting, setStarting] = useState(false);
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
    const cached = getCachedProfile(user.uid);
    if (cached) {
      setProfile(cached.user);
      if (cached.user.preferred_roles?.length && ROLES.includes(cached.user.preferred_roles[0] as (typeof ROLES)[number])) {
        setRole(cached.user.preferred_roles[0]);
      }
      if (cached.user.experience_level) {
        setDifficulty(cached.user.experience_level);
      }
      if (cached.latestResume) {
        setResumeJson(cached.latestResume);
        setHasSavedResume(true);
      }
      setInitializing(false);
    }
    (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const prof = await fetchProfile(token);
        if (!active) return;
        setProfile(prof.user);
        if (prof.user.preferred_roles?.length && ROLES.includes(prof.user.preferred_roles[0] as (typeof ROLES)[number])) {
          setRole(prof.user.preferred_roles[0]);
        }
        if (prof.user.experience_level) {
          setDifficulty(prof.user.experience_level);
        }
        if (prof.latest_resume?.parsed_json) {
          setResumeJson(prof.latest_resume.parsed_json);
          setHasSavedResume(true);
        }
        setCachedProfile(user.uid, prof.user, prof.latest_resume?.parsed_json || null);
      } catch {
      } finally {
        if (active) setInitializing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loading, user, getIdToken, router]);
  useEffect(() => {
    const worker = new Worker(new URL("../../../workers/ocr.worker.ts", import.meta.url));
    ocrWorkerRef.current = worker;
    worker.onmessage = async (event: MessageEvent) => {
      const data = event.data as { type: string; status?: string; text?: string; error?: string };
      if (data.type === "result") {
        const extractedText = (data.text || "").trim();
        if (extractedText.length < 30) {
          setOcrStatus("error");
          setOcrDetail("No readable text found in this document.");
          return;
        }
        try {
          const token = await getIdToken();
          if (token) {
            const normalized = await normalizeResume(token, extractedText, "ocria-nano-1");
            setResumeJson(normalized.parsed_json);
            if (user) updateCachedResume(user.uid, normalized.parsed_json);
          } else {
            setResumeJson(heuristicParseResumeText(extractedText));
          }
          setHasSavedResume(true);
          setOcrStatus("done");
          setOcrDetail("New resume saved and replaced your previous resume.");
        } catch {
          setResumeJson(heuristicParseResumeText(extractedText));
          setHasSavedResume(true);
          setOcrStatus("done");
          setOcrDetail("Resume updated locally for this session.");
        }
        return;
      }
      if (data.type === "error") {
        setOcrStatus("error");
        setOcrDetail(data.error || "Could not process this file.");
      }
    };
    return () => {
      worker.terminate();
    };
  }, [getIdToken, user]);
  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    if (file.size > 5 * 1024 * 1024) {
      setOcrStatus("error");
      setOcrDetail("Please select a file smaller than 5 MB.");
      return;
    }
    if (file.type === "text/plain" || file.name.toLowerCase().endsWith(".txt")) {
      setOcrStatus("running");
      try {
        const txt = await file.text();
        const token = await getIdToken();
        if (token) {
          const normalized = await normalizeResume(token, txt, "ocria-nano-1");
          setResumeJson(normalized.parsed_json);
          if (user) updateCachedResume(user.uid, normalized.parsed_json);
        } else {
          setResumeJson(heuristicParseResumeText(txt));
        }
        setHasSavedResume(true);
        setOcrStatus("done");
        setOcrDetail("New resume saved and replaced your previous resume.");
      } catch {
        setOcrStatus("error");
        setOcrDetail("Could not process text resume.");
      }
      return;
    }
    if (!ocrWorkerRef.current) return;
    setOcrStatus("running");
    setOcrDetail("Updating your saved resume...");
    const buffer = await file.arrayBuffer();
    ocrWorkerRef.current.postMessage({ type: "parse", bytes: buffer }, [buffer]);
  };
  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : prev.length < 8 ? [...prev, item] : prev
    );
  };
  const addCustomInterest = () => {
    const cleaned = customInterest.trim();
    if (!cleaned || interests.includes(cleaned) || interests.length >= 8) return;
    setInterests((prev) => [...prev, cleaned]);
    setCustomInterest("");
  };
  const handleStart = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setStarting(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired. Please sign in again.");
      const created = await createInterview(token, {
        role,
        difficulty,
        interests,
        mode,
        total_questions: totalQuestions,
        resume_json: resumeJson,
      });
      router.push(`/interview/${created.interview.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start interview");
      setStarting(false);
    }
  };
  const needsOnboarding = Boolean(profile && !profile.onboarding_completed);
  return (
    <AppShell>
      {initializing ? (
        <FormSkeleton />
      ) : needsOnboarding && profile ? (
        <OnboardingWizard
          profile={profile}
          getIdToken={getIdToken}
          onCompleted={async (updated) => {
            setProfile(updated);
            try {
              const token = await getIdToken();
              if (!token) return;
              const prof = await fetchProfile(token);
              if (prof.latest_resume?.parsed_json) {
                setResumeJson(prof.latest_resume.parsed_json);
                setHasSavedResume(true);
                if (user) setCachedProfile(user.uid, updated, prof.latest_resume.parsed_json);
              }
            } catch {
            }
          }}
        />
      ) : (
        <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-ink-primary sm:text-[28px]">
                  New Interview
                </h1>
                <p className="mt-1 text-sm text-ink-secondary">
                  Your saved profile and resume are loaded automatically. Pick your role and focus areas.
                </p>
              </div>
              <Link
                href="/dashboard"
                className="fy-ghost inline-flex h-10 items-center justify-center rounded-full px-5 text-sm font-medium transition-colors"
              >
                Back to Dashboard
              </Link>
            </div>
            <form onSubmit={handleStart} className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-8">
                <section className="fy-card p-5 sm:p-6">
                  <h2 className="text-[17px] font-medium tracking-tight text-ink-primary">
                    Interview Settings
                  </h2>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="setup-role" className="block text-xs font-medium text-ink-secondary">
                        Target job role
                      </label>
                      <select
                        id="setup-role"
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                      >
                        {ROLES.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="setup-difficulty" className="block text-xs font-medium text-ink-secondary">
                        Difficulty level
                      </label>
                      <select
                        id="setup-difficulty"
                        value={difficulty}
                        onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                        className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                      >
                        <option value="beginner">Beginner</option>
                        <option value="intermediate">Intermediate</option>
                        <option value="advanced">Advanced</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="setup-count" className="block text-xs font-medium text-ink-secondary">
                        Session length
                      </label>
                      <select
                        id="setup-count"
                        value={totalQuestions}
                        onChange={(e) => setTotalQuestions(Number(e.target.value))}
                        className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                      >
                        <option value={5}>5 questions (Quick practice)</option>
                        <option value={6}>6 questions (Standard)</option>
                        <option value={8}>8 questions (Comprehensive)</option>
                        <option value={10}>10 questions (Full loop)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="setup-mode" className="block text-xs font-medium text-ink-secondary">
                        Feedback timing
                      </label>
                      <select
                        id="setup-mode"
                        value={mode}
                        onChange={(e) => setMode(e.target.value as InterviewMode)}
                        className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                      >
                        <option value="coaching">Coaching mode (Feedback per turn)</option>
                        <option value="exam">Realistic mode (Feedback in final report)</option>
                      </select>
                    </div>
                  </div>
                  <div className="mt-5">
                    <span className="block text-xs font-medium text-ink-secondary">
                      Domain interests
                    </span>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {SUGGESTED_INTERESTS.map((item) => {
                        const selected = interests.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => toggleInterest(item)}
                            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                              selected
                                ? "border-accent bg-accent-tint text-accent"
                                : "border-line bg-inset text-ink-secondary hover:border-line-strong"
                            }`}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-3 flex gap-2">
                      <input
                        type="text"
                        value={customInterest}
                        onChange={(e) => setCustomInterest(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addCustomInterest();
                          }
                        }}
                        placeholder="Add a topic (e.g. GraphQL, FinTech)"
                        className="h-9 flex-1 rounded-full border border-line bg-inset px-4 text-xs text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={addCustomInterest}
                        className="fy-ghost rounded-full px-4 text-xs font-medium transition-colors"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </section>
                <section className="fy-card p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-[17px] font-medium tracking-tight text-ink-primary">
                        {hasSavedResume ? "Saved Resume Ready" : "Upload Resume"}
                      </h2>
                      <p className="mt-1 text-xs text-ink-secondary">
                        {hasSavedResume
                          ? "Your saved resume will be used automatically. Upload a new file only if you want to replace it."
                          : "Upload your resume so Maya can tailor questions to your background."}
                      </p>
                    </div>
                    <label className="fy-ghost cursor-pointer rounded-full px-4 py-2 text-xs font-medium transition-colors">
                      <span>
                        {ocrStatus === "running"
                          ? "Updating..."
                          : hasSavedResume
                          ? "Replace resume"
                          : "Upload resume"}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.txt,application/pdf,image/png,image/jpeg,text/plain"
                        onChange={handleFileChange}
                        disabled={ocrStatus === "running"}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  {ocrDetail && (
                    <p
                      className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                        ocrStatus === "error"
                          ? "border-red-200 bg-red-50 text-status-fail"
                          : "border-line bg-inset text-ink-secondary"
                      }`}
                    >
                      {ocrDetail}
                    </p>
                  )}
                </section>
                {error && (
                  <p role="alert" className="text-sm font-medium text-status-fail">
                    {error}
                  </p>
                )}
              </div>
              <div className="space-y-4 lg:col-span-4">
                <section className="fy-hero flex flex-col justify-between rounded-[20px] p-5 sm:p-6">
                  <div>
                    <p className="font-mono text-xs uppercase tracking-wider text-[#cdeedb]">
                      Session Summary
                    </p>
                    <h2 className="mt-2 text-xl font-semibold text-white">{role}</h2>
                    <dl className="mt-4 space-y-2.5 border-t border-white/15 pt-4 text-xs">
                      <div className="flex items-center justify-between">
                        <dt className="text-[#cdeedb]/80">Difficulty</dt>
                        <dd className="font-medium capitalize text-white">{difficulty}</dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt className="text-[#cdeedb]/80">Questions</dt>
                        <dd className="font-mono font-medium text-white">{totalQuestions}</dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt className="text-[#cdeedb]/80">Mode</dt>
                        <dd className="font-medium capitalize text-white">{mode}</dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt className="text-[#cdeedb]/80">Resume</dt>
                        <dd className="font-medium text-white">
                          {hasSavedResume ? "Loaded" : "Not uploaded"}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <button
                    type="submit"
                    disabled={starting || ocrStatus === "running"}
                    className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-[#f1f8f3] px-5 text-sm font-semibold text-[#131a15] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {starting ? "Preparing interview..." : "Enter Interview Room"}
                  </button>
                </section>
                <section className="fy-swirl rounded-[20px] p-5 shadow-[var(--fy-shadow)]">
                  <h2 className="text-[16px] font-medium text-[#eef6f1]">Conversation Flow</h2>
                  <ol className="mt-3 space-y-2 text-xs text-[#cdeedb]/90">
                    <li>1. Warm intro & hobbies</li>
                    <li>2. Achievements & project deep-dive</li>
                    <li>3. Expertise & cross-questioning</li>
                    <li>4. Situational, pressure & ethics</li>
                  </ol>
                </section>
              </div>
            </form>
        </div>
      )}
    </AppShell>
  );
}
