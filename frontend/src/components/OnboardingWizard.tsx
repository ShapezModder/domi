"use client";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { checkUsernameAvailable, normalizeResume, updateProfile } from "@/lib/api";
import { ROLES, type DifficultyLevel, type UserProfile } from "@/lib/types";
interface OnboardingWizardProps {
  profile: UserProfile;
  getIdToken: () => Promise<string | null>;
  onCompleted: (updated: UserProfile) => void;
}
function slugifyName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 28);
}
export function OnboardingWizard({ profile, getIdToken, onCompleted }: OnboardingWizardProps) {
  const ocrWorkerRef = useRef<Worker | null>(null);
  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState(profile.full_name || "");
  const [username, setUsername] = useState(profile.username || slugifyName(profile.full_name || ""));
  const [usernameStatus, setUsernameStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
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
          setError("That file looks suspiciously empty. Try a clearer resume.");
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
  useEffect(() => {
    const cleaned = username.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
    if (cleaned.length < 3) {
      setUsernameStatus("idle");
      return;
    }
    let active = true;
    setUsernameStatus("checking");
    const timer = window.setTimeout(async () => {
      try {
        const token = await getIdToken();
        if (!token || !active) return;
        const res = await checkUsernameAvailable(token, cleaned);
        if (!active) return;
        setUsernameStatus(res.available ? "available" : "taken");
      } catch {
        if (active) setUsernameStatus("idle");
      }
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [username, getIdToken]);
  const handleResumeUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    if (file.size > 5 * 1024 * 1024) {
      setError("Keep it under 5 MB—your resume shouldn't be a novel.");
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
  const handleNext = async () => {
    setError("");
    if (step === 1) {
      if (fullName.trim().length < 2) {
        setError("We do need an actual name to call you by.");
        return;
      }
      const cleanedUsername = username.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
      if (cleanedUsername.length < 3) {
        setError("Pick a unique handle (at least 3 characters).");
        return;
      }
      if (usernameStatus === "taken") {
        setError("Someone beat you to that username. Try another.");
        return;
      }
      try {
        const token = await getIdToken();
        if (token) {
          const check = await checkUsernameAvailable(token, cleanedUsername);
          if (!check.available) {
            setUsernameStatus("taken");
            setError("Someone beat you to that username. Try another.");
            return;
          }
          setUsername(check.username);
          setUsernameStatus("available");
        }
      } catch {
      }
      if (phone.replace(/\D/g, "").length < 7) {
        setError("Pop in a valid mobile number so we can finish your card.");
        return;
      }
    }
    if (step === 2) {
      if (!institution.trim() || !degree.trim()) {
        setError("College and degree, please—even if you're still surviving finals.");
        return;
      }
      const yr = Number(graduationYear);
      if (!yr || yr < 1990 || yr > 2035) {
        setError("Enter a realistic graduation year.");
        return;
      }
    }
    if (step === 3 && preferredRoles.length === 0) {
      setError("Pick at least one target role.");
      return;
    }
    setStep((s) => s + 1);
  };
  const handleFinish = async () => {
    if (!resumeSaved) {
      setError("Upload your resume first—no sneaking past the last step.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired");
      const res = await updateProfile(token, {
        full_name: fullName.trim(),
        username: username.trim().toLowerCase(),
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
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center py-6">
      <div
        role="region"
        aria-labelledby="onboarding-title"
        className="fy-card w-full max-w-lg overflow-hidden"
      >
        <div className="fy-hero px-6 py-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-medium text-[#cdeedb]">
              Step {step + 1} of 5
            </span>
            <div className="flex gap-1.5">
              {[0, 1, 2, 3, 4].map((idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx <= step ? "w-6 bg-white" : "w-3 bg-white/30"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
        <div key={step} className="fy-step-in p-6 sm:p-7">
          {step === 0 && (
            <div className="space-y-3">
              <h1 id="onboarding-title" className="text-2xl font-semibold tracking-tight text-ink-primary">
                Hi{fullName ? `, ${fullName.split(" ")[0]}` : ""}! Look who&apos;s finally prepping.
              </h1>
              <p className="text-sm leading-relaxed text-ink-secondary">
                Welcome to domi. Before Maya starts asking tough questions, let&apos;s knock out a quick 45-second setup so your interviews actually match your life.
              </p>
            </div>
          )}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h1 id="onboarding-title" className="text-lg font-semibold text-ink-primary">
                  Who should we credit when you land the offer?
                </h1>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Claim your handle before someone with your exact name does.
                </p>
              </div>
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
                  className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ob-username" className="block text-xs font-medium text-ink-secondary">
                  Unique username
                </label>
                <input
                  id="ob-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                  placeholder="aarav-sharma"
                  className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 font-mono text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
                {usernameStatus === "available" && (
                  <p className="mt-1 text-xs font-medium text-status-pass">All yours — available</p>
                )}
                {usernameStatus === "taken" && (
                  <p className="mt-1 text-xs font-medium text-status-fail">Already taken — try another</p>
                )}
              </div>
              <div>
                <label htmlFor="ob-phone" className="block text-xs font-medium text-ink-secondary">
                  Mobile number (zero spam, promise)
                </label>
                <input
                  id="ob-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
            </div>
          )}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h1 id="onboarding-title" className="text-lg font-semibold text-ink-primary">
                  The academic paper trail
                </h1>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Where you&apos;re surviving classes and your most optimistic graduation year.
                </p>
              </div>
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
                  className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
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
                    className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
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
                    className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h1 id="onboarding-title" className="text-lg font-semibold text-ink-primary">
                  Pick your battles
                </h1>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Tell us your level so we don&apos;t accidentally grill you like a Principal Engineer on day one.
                </p>
              </div>
              <div>
                <label htmlFor="ob-level" className="block text-xs font-medium text-ink-secondary">
                  Experience level
                </label>
                <select
                  id="ob-level"
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value as DifficultyLevel)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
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
                        className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                          selected
                            ? "border-accent bg-accent-tint text-accent"
                            : "border-line bg-inset text-ink-secondary hover:border-line-strong"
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
              <div>
                <h1 id="onboarding-title" className="text-lg font-semibold text-ink-primary">
                  And finally, the resume
                </h1>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  We&apos;ll quietly read the fine print on your device—zero judgment on that one hackathon project from freshman year.
                </p>
              </div>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-inset px-4 py-7 text-center transition-colors hover:bg-accent-tint/50">
                <span className="text-sm font-medium text-ink-primary">
                  {resumeBusy
                    ? "Reading your resume locally..."
                    : resumeSaved
                    ? `Uploaded: ${resumeFileName}`
                    : "Drop or choose PDF, image, or TXT resume"}
                </span>
                <span className="mt-1 text-xs text-ink-muted">
                  {resumeSaved ? "Saved securely — ready for your first interview" : "Max file size 5 MB"}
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
                className="fy-ghost inline-flex h-10 items-center justify-center rounded-full px-5 text-xs font-medium transition-colors disabled:opacity-50"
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
                className="fy-primary inline-flex h-10 items-center justify-center rounded-full px-6 text-sm font-medium transition-opacity"
              >
                {step === 0 ? "Let's do this" : "Continue"}
              </button>
            ) : (
              <button
                type="button"
                disabled={!resumeSaved || resumeBusy || saving}
                onClick={handleFinish}
                className="fy-primary inline-flex h-10 items-center justify-center rounded-full px-6 text-sm font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Opening workspace..." : "Enter domi"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
