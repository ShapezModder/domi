"use client";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { normalizeResume, updateProfile } from "@/lib/api";
import { ROLES, type DifficultyLevel, type UserProfile } from "@/lib/types";
interface OnboardingWizardProps {
  profile: UserProfile;
  getIdToken: () => Promise<string | null>;
  onCompleted: (updated: UserProfile) => void;
}
export function OnboardingWizard({ profile, getIdToken, onCompleted }: OnboardingWizardProps) {
  const ocrWorkerRef = useRef<Worker | null>(null);
  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState(profile.full_name || "");
  const [phone, setPhone] = useState(profile.phone || "");
  const [institution, setInstitution] = useState(profile.institution || "");
  const [degree, setDegree] = useState(profile.degree || "");
  const [graduationYear, setGraduationYear] = useState(
    profile.graduation_year ? String(profile.graduation_year) : "2027"
  );
  const [experienceLevel, setExperienceLevel] = useState<DifficultyLevel>(
    profile.experience_level || "beginner"
  );
  const [preferredRoles, setPreferredRoles] = useState<string[]>(
    profile.preferred_roles?.length ? profile.preferred_roles : [ROLES[0]]
  );
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeSaved, setResumeSaved] = useState(false);
  const [resumeFileName, setResumeFileName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const worker = new Worker(new URL("../workers/ocr.worker.ts", import.meta.url));
    ocrWorkerRef.current = worker;
    worker.onmessage = async (event: MessageEvent) => {
      const data = event.data as { type: string; text?: string; error?: string };
      if (data.type === "result") {
        const extracted = (data.text || "").trim();
        if (extracted.length < 30) {
          setResumeBusy(false);
          setError("Could not read enough text from that file. Please upload a clearer resume.");
          return;
        }
        try {
          const token = await getIdToken();
          if (!token) throw new Error("Session expired. Please sign in again.");
          await normalizeResume(token, extracted, "ocria-nano-1");
          setResumeSaved(true);
          setError("");
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not process resume.");
        } finally {
          setResumeBusy(false);
        }
        return;
      }
      if (data.type === "error") {
        setResumeBusy(false);
        setError(data.error || "Could not scan resume.");
      }
    };
    return () => {
      worker.terminate();
    };
  }, [getIdToken]);
  const handleResumeUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    if (file.size > 5 * 1024 * 1024) {
      setError("Please choose a file smaller than 5 MB.");
      return;
    }
    setResumeFileName(file.name);
    setResumeBusy(true);
    if (file.type === "text/plain" || file.name.toLowerCase().endsWith(".txt")) {
      try {
        const txt = await file.text();
        const token = await getIdToken();
        if (!token) throw new Error("Session expired");
        await normalizeResume(token, txt, "ocria-nano-1");
        setResumeSaved(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not process resume.");
      } finally {
        setResumeBusy(false);
      }
      return;
    }
    if (!ocrWorkerRef.current) return;
    const buffer = await file.arrayBuffer();
    ocrWorkerRef.current.postMessage({ type: "parse", bytes: buffer }, [buffer]);
  };
  const toggleRole = (role: string) => {
    setPreferredRoles((prev) =>
      prev.includes(role)
        ? prev.length > 1
          ? prev.filter((r) => r !== role)
          : prev
        : prev.length < 4
        ? [...prev, role]
        : prev
    );
  };
  const handleNext = () => {
    setError("");
    if (step === 1) {
      if (fullName.trim().length < 2) {
        setError("Please enter your full name.");
        return;
      }
      if (phone.replace(/\D/g, "").length < 7) {
        setError("Please enter a valid mobile number.");
        return;
      }
    }
    if (step === 2) {
      if (!institution.trim() || !degree.trim()) {
        setError("Please enter both your college and degree.");
        return;
      }
      const yr = Number(graduationYear);
      if (!yr || yr < 1990 || yr > 2035) {
        setError("Please enter a valid graduation year.");
        return;
      }
    }
    if (step === 3 && preferredRoles.length === 0) {
      setError("Please select at least one target role.");
      return;
    }
    setStep((s) => s + 1);
  };
  const handleFinish = async () => {
    if (!resumeSaved) {
      setError("Please upload your resume to finish onboarding.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired");
      const res = await updateProfile(token, {
        full_name: fullName.trim(),
        phone: phone.trim(),
        institution: institution.trim(),
        degree: degree.trim(),
        graduation_year: Number(graduationYear),
        preferred_roles: preferredRoles,
        experience_level: experienceLevel,
        bio: profile.bio || "",
        onboarding_completed: true,
      });
      onCompleted(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save onboarding details");
      setSaving(false);
    }
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/40 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-lg transition-all duration-200 sm:p-7">
        <div className="mb-4 flex items-center justify-between">
          <span className="font-mono text-xs font-medium text-accent">
            Step {step + 1} of 5
          </span>
          <div className="flex gap-1.5">
            {[0, 1, 2, 3, 4].map((idx) => (
              <span
                key={idx}
                className={`h-1.5 w-5 rounded-full transition-colors ${
                  idx <= step ? "bg-accent" : "bg-inset"
                }`}
              />
            ))}
          </div>
        </div>
        {step === 0 && (
          <div className="space-y-3">
            <h2 id="onboarding-title" className="text-xl font-semibold tracking-tight text-ink-primary">
              Hi{fullName ? `, ${fullName.split(" ")[0]}` : ""}! Welcome to domi
            </h2>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Before your first mock interview, let&apos;s quickly set up your contact info, academic details, and resume so every session is personalized from the start.
            </p>
          </div>
        )}
        {step === 1 && (
          <div className="space-y-4">
            <h2 id="onboarding-title" className="text-lg font-semibold text-ink-primary">
              Your contact details
            </h2>
            <div>
              <label htmlFor="ob-name" className="block text-xs font-medium text-ink-secondary">
                Full name
              </label>
              <input
                id="ob-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="ob-phone" className="block text-xs font-medium text-ink-secondary">
                Mobile number
              </label>
              <input
                id="ob-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary">Email</label>
              <p className="mt-1 text-sm text-ink-muted">{profile.email}</p>
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="space-y-4">
            <h2 id="onboarding-title" className="text-lg font-semibold text-ink-primary">
              Academic background
            </h2>
            <div>
              <label htmlFor="ob-inst" className="block text-xs font-medium text-ink-secondary">
                College or university
              </label>
              <input
                id="ob-inst"
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="State Institute of Technology"
                className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ob-deg" className="block text-xs font-medium text-ink-secondary">
                  Degree & major
                </label>
                <input
                  id="ob-deg"
                  type="text"
                  value={degree}
                  onChange={(e) => setDegree(e.target.value)}
                  placeholder="B.Tech CSE"
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ob-year" className="block text-xs font-medium text-ink-secondary">
                  Graduation year
                </label>
                <input
                  id="ob-year"
                  type="number"
                  min={1990}
                  max={2035}
                  value={graduationYear}
                  onChange={(e) => setGraduationYear(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
        {step === 3 && (
          <div className="space-y-4">
            <h2 id="onboarding-title" className="text-lg font-semibold text-ink-primary">
              Target roles & level
            </h2>
            <div>
              <label htmlFor="ob-level" className="block text-xs font-medium text-ink-secondary">
                Experience level
              </label>
              <select
                id="ob-level"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as DifficultyLevel)}
                className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
              >
                <option value="beginner">Beginner (Campus / First internship)</option>
                <option value="intermediate">Intermediate (1–2 internships / New grad)</option>
                <option value="advanced">Advanced (Strong systems experience)</option>
              </select>
            </div>
            <div>
              <span className="block text-xs font-medium text-ink-secondary">
                Preferred roles
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {ROLES.map((role) => {
                  const selected = preferredRoles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => toggleRole(role)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? "border-accent bg-accent-tint text-accent"
                          : "border-line bg-canvas text-ink-secondary"
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        {step === 4 && (
          <div className="space-y-4">
            <h2 id="onboarding-title" className="text-lg font-semibold text-ink-primary">
              Upload your resume
            </h2>
            <p className="text-sm text-ink-secondary">
              domi prepares your interview context securely in the background so you can jump straight into mock interviews anytime.
            </p>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-canvas px-4 py-6 text-center transition-colors hover:bg-inset/50">
              <span className="text-sm font-medium text-ink-primary">
                {resumeBusy
                  ? "Processing your resume..."
                  : resumeSaved
                  ? `Uploaded: ${resumeFileName}`
                  : "Choose PDF, image, or TXT resume"}
              </span>
              <span className="mt-1 text-xs text-ink-muted">
                {resumeSaved ? "Saved securely to your profile" : "Max file size 5 MB"}
              </span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.txt,application/pdf,image/png,image/jpeg,text/plain"
                onChange={handleResumeUpload}
                disabled={resumeBusy}
                className="sr-only"
              />
            </label>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 text-xs font-medium text-status-fail">
            {error}
          </p>
        )}
        <div className="mt-6 flex items-center justify-between gap-3">
          {step > 0 ? (
            <button
              type="button"
              disabled={saving || resumeBusy}
              onClick={() => {
                setError("");
                setStep((s) => s - 1);
              }}
              className="rounded-lg border border-line px-4 py-2 text-xs font-medium text-ink-secondary hover:bg-inset disabled:opacity-50"
            >
              Back
            </button>
          ) : (
            <span />
          )}
          {step < 4 ? (
            <button
              type="button"
              onClick={handleNext}
              className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              {step === 0 ? "Let's get started" : "Continue"}
            </button>
          ) : (
            <button
              type="button"
              disabled={!resumeSaved || resumeBusy || saving}
              onClick={handleFinish}
              className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Finishing..." : "Finish setup"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
