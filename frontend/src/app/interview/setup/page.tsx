"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { createInterview, fetchProfile, normalizeResume, pingHealth } from "@/lib/api";
import { EMPTY_RESUME, heuristicParseResumeText } from "@/lib/resumeParser";
import { ROLES, SUGGESTED_INTERESTS, type DifficultyLevel, type InterviewMode, type ResumeJSON } from "@/lib/types";
export default function InterviewSetupPage() {
  const router = useRouter();
  const { user, loading, getIdToken } = useAuth();
  const ocrWorkerRef = useRef<Worker | null>(null);
  const [role, setRole] = useState<string>(ROLES[0]);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("intermediate");
  const [mode, setMode] = useState<InterviewMode>("coaching");
  const [totalQuestions, setTotalQuestions] = useState<number>(6);
  const [interests, setInterests] = useState<string[]>(["Web Performance", "System Design"]);
  const [customInterest, setCustomInterest] = useState("");
  const [resumeJson, setResumeJson] = useState<ResumeJSON>(EMPTY_RESUME);
  const [skillsText, setSkillsText] = useState("");
  const [hobbiesText, setHobbiesText] = useState("");
  const [ocrStatus, setOcrStatus] = useState<"idle" | "running" | "done" | "error">("idle");
  const [ocrDetail, setOcrDetail] = useState("");
  const [backendAwake, setBackendAwake] = useState<boolean | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    pingHealth().then((ok) => setBackendAwake(ok));
  }, []);
  useEffect(() => {
    if (!loading && !user) {
      router.replace("/auth");
      return;
    }
    if (!user) return;
    let active = true;
    (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const prof = await fetchProfile(token);
        if (!active) return;
        if (prof.user.preferred_roles?.length && ROLES.includes(prof.user.preferred_roles[0] as (typeof ROLES)[number])) {
          setRole(prof.user.preferred_roles[0]);
        }
        if (prof.user.experience_level) {
          setDifficulty(prof.user.experience_level);
        }
        if (prof.latest_resume?.parsed_json) {
          const prev = prof.latest_resume.parsed_json;
          setResumeJson(prev);
          setSkillsText((prev.skills || []).join(", "));
          setHobbiesText((prev.interests_and_hobbies || []).join(", "));
          setOcrDetail("Loaded your last parsed resume. Upload a new file anytime to replace it.");
        }
      } catch {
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
      if (data.type === "progress") {
        setOcrDetail(data.status || "Running OCRia-nano-1 on device...");
        return;
      }
      if (data.type === "result") {
        const extractedText = (data.text || "").trim();
        if (!extractedText) {
          setOcrStatus("error");
          setOcrDetail("No readable text found in this document.");
          return;
        }
        const heuristic = heuristicParseResumeText(extractedText);
        setResumeJson(heuristic);
        setSkillsText(heuristic.skills.join(", "));
        setHobbiesText(heuristic.interests_and_hobbies.join(", "));
        setOcrDetail("Structuring extracted sections...");
        try {
          const token = await getIdToken();
          if (token) {
            const normalized = await normalizeResume(token, extractedText, "ocria-nano-1");
            setResumeJson(normalized.parsed_json);
            setSkillsText((normalized.parsed_json.skills || []).join(", "));
            setHobbiesText((normalized.parsed_json.interests_and_hobbies || []).join(", "));
          }
          setOcrStatus("done");
          setOcrDetail("Resume parsed locally via OCRia-nano-1 and ready for review.");
        } catch {
          setOcrStatus("done");
          setOcrDetail("Resume parsed locally on your device. Review and edit fields below.");
        }
        return;
      }
      if (data.type === "error") {
        setOcrStatus("error");
        setOcrDetail(data.error || "Edge OCR failed on this file.");
      }
    };
    return () => {
      worker.terminate();
    };
  }, [getIdToken]);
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
      const txt = await file.text();
      const parsed = heuristicParseResumeText(txt);
      setResumeJson(parsed);
      setSkillsText(parsed.skills.join(", "));
      setHobbiesText(parsed.interests_and_hobbies.join(", "));
      setOcrStatus("done");
      setOcrDetail("Text resume loaded locally.");
      return;
    }
    if (!ocrWorkerRef.current) return;
    setOcrStatus("running");
    setOcrDetail("Initializing OCRia-nano-1 on your device...");
    const buffer = await file.arrayBuffer();
    ocrWorkerRef.current.postMessage(
      {
        type: "parse",
        fileName: file.name,
        mimeType: file.type,
        bytes: buffer,
      },
      [buffer]
    );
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
      const preparedResume: ResumeJSON = {
        ...resumeJson,
        skills: skillsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 30),
        interests_and_hobbies: hobbiesText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 15),
      };
      const created = await createInterview(token, {
        role,
        difficulty,
        interests,
        mode,
        total_questions: totalQuestions,
        resume_json: preparedResume,
      });
      router.push(`/interview/${created.interview.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start interview");
      setStarting(false);
    }
  };
  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
              Configure your interview
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Customize your target role, interests, and resume details before entering the interview room.
            </p>
          </div>
          {backendAwake === false && (
            <span className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink-secondary">
              Waking interview engine...
            </span>
          )}
        </div>
        <form onSubmit={handleStart} className="space-y-6">
          <section className="rounded-xl border border-line bg-surface p-6">
            <h2 className="text-base font-semibold text-ink-primary">Interview settings</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="setup-role" className="block text-xs font-medium text-ink-secondary">
                  Target job role
                </label>
                <select
                  id="setup-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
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
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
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
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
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
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                >
                  <option value="coaching">Coaching mode (Feedback after every answer)</option>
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
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? "border-accent bg-accent-tint text-accent"
                          : "border-line bg-canvas text-ink-secondary hover:border-line-strong"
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
                  className="h-9 flex-1 rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomInterest}
                  className="rounded-lg border border-line px-3.5 text-xs font-medium text-ink-primary hover:bg-inset"
                >
                  Add
                </button>
              </div>
            </div>
          </section>
          <section className="rounded-xl border border-line bg-surface p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink-primary">Resume extraction (on-device)</h2>
                <p className="mt-1 text-sm text-ink-secondary">
                  Upload your PDF or text resume. OCRia-nano-1 extracts your projects, skills, and hobbies locally in your browser.
                </p>
              </div>
              <label className="cursor-pointer rounded-lg border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink-primary transition-colors hover:border-line-strong hover:bg-inset">
                <span>{ocrStatus === "running" ? "Scanning..." : "Upload resume"}</span>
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
                className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                  ocrStatus === "error"
                    ? "border-red-200 bg-red-50 text-status-fail"
                    : "border-line bg-inset/50 text-ink-secondary"
                }`}
              >
                {ocrDetail}
              </p>
            )}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="res-summary" className="block text-xs font-medium text-ink-secondary">
                  Candidate summary
                </label>
                <textarea
                  id="res-summary"
                  rows={2}
                  value={resumeJson.summary}
                  onChange={(e) => setResumeJson({ ...resumeJson, summary: e.target.value })}
                  placeholder="Brief background extracted from your resume"
                  className="mt-1.5 w-full rounded-lg border border-line bg-inset/50 p-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="res-skills" className="block text-xs font-medium text-ink-secondary">
                  Skills (comma-separated)
                </label>
                <input
                  id="res-skills"
                  type="text"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="React, TypeScript, FastAPI, PostgreSQL"
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="res-hobbies" className="block text-xs font-medium text-ink-secondary">
                  Hobbies & extracurriculars (comma-separated)
                </label>
                <input
                  id="res-hobbies"
                  type="text"
                  value={hobbiesText}
                  onChange={(e) => setHobbiesText(e.target.value)}
                  placeholder="Open source, Chess, Robotics club"
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="res-education" className="block text-xs font-medium text-ink-secondary">
                  Education
                </label>
                <input
                  id="res-education"
                  type="text"
                  value={resumeJson.education}
                  onChange={(e) => setResumeJson({ ...resumeJson, education: e.target.value })}
                  placeholder="B.Tech CSE, 2027"
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
            </div>
            {resumeJson.projects.length > 0 && (
              <div className="mt-4 rounded-lg border border-line bg-canvas p-3.5">
                <p className="text-xs font-medium text-ink-secondary">Extracted projects ({resumeJson.projects.length})</p>
                <ul className="mt-2 space-y-1.5 text-xs text-ink-primary">
                  {resumeJson.projects.map((proj, idx) => (
                    <li key={idx}>
                      <span className="font-semibold">{proj.name}</span>
                      {proj.highlights ? ` — ${proj.highlights}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          {error && (
            <p role="alert" className="text-sm font-medium text-status-fail">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={starting || ocrStatus === "running"}
              className="rounded-lg bg-accent px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {starting ? "Preparing interview..." : "Enter interview room"}
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
