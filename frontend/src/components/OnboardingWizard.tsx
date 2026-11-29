"use client";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { GroqKeyModal } from "@/components/GroqKeyModal";
import { SelectField } from "@/components/SelectField";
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
  const [groqModalOpen, setGroqModalOpen] = useState(false);
  const [unlockedProfile, setUnlockedProfile] = useState<UserProfile | null>(null);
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
  const handleFinish = async (latestUserOverride?: UserProfile) => {
    if (!resumeSaved) {
      setError("Upload your resume first—no sneaking past the resume step.");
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
      const finalUser = latestUserOverride
        ? {
            ...res.user,
            has_groq_key: latestUserOverride.has_groq_key ?? res.user.has_groq_key,
            groq_key_preview: latestUserOverride.groq_key_preview ?? res.user.groq_key_preview,
            groq_quota: latestUserOverride.groq_quota ?? res.user.groq_quota,
          }
        : res.user;
      onCompleted(finalUser);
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
        className={`fy-card w-full overflow-hidden transition-[max-width] duration-200 ${
          step === 5 ? "max-w-3xl" : "max-w-lg"
        }`}
      >
        <div className="fy-hero px-6 py-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-medium text-[#cdeedb]">
              Step {step + 1} of 6
            </span>
            <div className="flex gap-1.5">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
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
                <SelectField<DifficultyLevel>
                  id="ob-level"
                  value={experienceLevel}
                  onChange={setExperienceLevel}
                  options={[
                    { value: "beginner", label: "Beginner (Campus / First internship)" },
                    { value: "intermediate", label: "Intermediate (1–2 internships / New grad)" },
                    { value: "advanced", label: "Advanced (Strong systems experience)" },
                  ]}
                />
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
                  Now let&apos;s load your resume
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
                  {resumeSaved ? "Saved securely — ready to continue" : "Max file size 5 MB"}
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
          {step === 5 && (
            <div className="space-y-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#2563eb] px-3 py-1 text-xs font-extrabold tracking-wide text-white">
                    100% FREE
                  </span>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#1d4ed8]">
                    No Credit Card Needed
                  </span>
                </div>
                <h1 id="onboarding-title" className="mt-2.5 text-2xl font-semibold tracking-tight text-ink-primary">
                  Unlock unlimited interviews for free
                </h1>
                <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                  Only your <strong>1st interview is free</strong> on shared AI credits. Once that report is finalized, a free personal Groq API key unlocks unlimited sessions forever.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setError("");
                    setGroqModalOpen(true);
                  }}
                  className="flex flex-col justify-between rounded-[20px] border-2 border-[#2563eb] bg-blue-50/70 p-5 text-left transition-colors hover:bg-blue-50"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#1d4ed8]">
                        Recommended
                      </span>
                      <span className="font-mono text-[11px] font-medium text-[#2563eb]">
                        ~60s setup
                      </span>
                    </div>
                    <p className="mt-3 text-2xl font-extrabold tracking-tight text-[#1e3a8a]">
                      100% FREE
                    </p>
                    <p className="mt-1 text-base font-semibold text-ink-primary">
                      Unlock Unlimited Interviews
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                      Follow an illustrated 8-step visual guide to plug in your personal free Groq key.
                    </p>
                  </div>
                  <span className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-full bg-[#2563eb] px-4 text-xs font-semibold text-white">
                    {unlockedProfile?.has_groq_key ? "Key Saved · Enter Workspace" : "Unlock Unlimited Interviews →"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleFinish()}
                  className="flex flex-col justify-between rounded-[20px] border border-line bg-inset/70 p-5 text-left transition-colors hover:border-line-strong hover:bg-inset disabled:opacity-50"
                >
                  <div>
                    <span className="inline-flex rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-ink-secondary">
                      1 Free Starter Credit
                    </span>
                    <p className="mt-3 text-2xl font-bold tracking-tight text-ink-primary">
                      1 Free Interview
                    </p>
                    <p className="mt-1 text-base font-semibold text-ink-primary">
                      Start with 1 Free Interview
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                      Jump into your first interview right away. You can unlock unlimited anytime from the top of your dashboard.
                    </p>
                  </div>
                  <span className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-full border border-line-strong bg-surface px-4 text-xs font-semibold text-ink-primary">
                    {saving ? "Opening workspace..." : "Continue with 1 Free Interview"}
                  </span>
                </button>
              </div>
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
            ) : step === 4 ? (
              <button
                type="button"
                disabled={!resumeSaved || resumeBusy}
                onClick={() => {
                  if (!resumeSaved) {
                    setError("Upload your resume first—then choose your plan.");
                    return;
                  }
                  setError("");
                  setStep(5);
                }}
                className="fy-primary inline-flex h-10 items-center justify-center rounded-full px-6 text-sm font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
              >
                Continue
              </button>
            ) : (
              <span className="text-xs text-ink-muted">Choose an option above to enter domi</span>
            )}
          </div>
        </div>
      </div>
      <GroqKeyModal
        open={groqModalOpen}
        initialMode="setup"
        profile={unlockedProfile || profile}
        getIdToken={getIdToken}
        onClose={() => setGroqModalOpen(false)}
        onUserUpdated={(updatedUser) => {
          setUnlockedProfile(updatedUser);
          setGroqModalOpen(false);
          handleFinish(updatedUser);
        }}
      />
    </div>
  );
}
