"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { FormSkeleton } from "@/components/PageSkeleton";
import { fetchProfile, normalizeResume, pingHealth, updateProfile } from "@/lib/api";
import { getCachedProfile, setCachedProfile, updateCachedResume } from "@/lib/dataCache";
import { ROLES, type DifficultyLevel } from "@/lib/types";
export default function ProfilePage() {
  const router = useRouter();
  const { user, loading, getIdToken } = useAuth();
  const ocrWorkerRef = useRef<Worker | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [institution, setInstitution] = useState("");
  const [degree, setDegree] = useState("");
  const [graduationYear, setGraduationYear] = useState("");
  const [experienceLevel, setExperienceLevel] = useState<DifficultyLevel>("beginner");
  const [preferredRoles, setPreferredRoles] = useState<string[]>([]);
  const [bio, setBio] = useState("");
  const [hasSavedResume, setHasSavedResume] = useState(false);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeNotice, setResumeNotice] = useState("");
  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    pingHealth();
  }, []);
  useEffect(() => {
    const worker = new Worker(new URL("../../workers/ocr.worker.ts", import.meta.url));
    ocrWorkerRef.current = worker;
    worker.onmessage = async (event: MessageEvent) => {
      const data = event.data as { type: string; text?: string; error?: string };
      if (data.type === "result") {
        const extracted = (data.text || "").trim();
        if (extracted.length < 30) {
          setResumeBusy(false);
          setError("Could not read enough text from that file.");
          return;
        }
        try {
          const token = await getIdToken();
          if (!token) throw new Error("Session expired");
          const norm = await normalizeResume(token, extracted, "ocria-nano-1");
          if (user) updateCachedResume(user.uid, norm.parsed_json);
          setHasSavedResume(true);
          setResumeNotice("Resume replaced and saved.");
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not update resume");
        } finally {
          setResumeBusy(false);
        }
        return;
      }
      if (data.type === "error") {
        setResumeBusy(false);
        setError(data.error || "Could not scan resume");
      }
    };
    return () => {
      worker.terminate();
    };
  }, [getIdToken, user]);
  useEffect(() => {
    if (!loading && !user) {
      router.replace("/auth");
      return;
    }
    if (!user) return;
    let active = true;
    const cached = getCachedProfile(user.uid);
    if (cached) {
      setFullName(cached.user.full_name || user.displayName || "");
      setPhone(cached.user.phone || "");
      setInstitution(cached.user.institution || "");
      setDegree(cached.user.degree || "");
      setGraduationYear(cached.user.graduation_year ? String(cached.user.graduation_year) : "");
      setExperienceLevel(cached.user.experience_level || "beginner");
      setPreferredRoles(cached.user.preferred_roles || []);
      setBio(cached.user.bio || "");
      setHasSavedResume(Boolean(cached.latestResume));
      setFetching(false);
    }
    (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const data = await fetchProfile(token);
        if (!active) return;
        setFullName(data.user.full_name || user.displayName || "");
        setPhone(data.user.phone || "");
        setInstitution(data.user.institution || "");
        setDegree(data.user.degree || "");
        setGraduationYear(data.user.graduation_year ? String(data.user.graduation_year) : "");
        setExperienceLevel(data.user.experience_level || "beginner");
        setPreferredRoles(data.user.preferred_roles || []);
        setBio(data.user.bio || "");
        setHasSavedResume(Boolean(data.latest_resume?.parsed_json));
        setCachedProfile(user.uid, data.user, data.latest_resume?.parsed_json || null);
      } catch (err) {
        if (active && !cached) setError(err instanceof Error ? err.message : "Could not load profile");
      } finally {
        if (active) setFetching(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loading, user, getIdToken, router]);
  const toggleRole = (role: string) => {
    setPreferredRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : prev.length < 4 ? [...prev, role] : prev
    );
  };
  const handleReplaceResume = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setResumeNotice("");
    if (file.size > 5 * 1024 * 1024) {
      setError("Please select a file smaller than 5 MB.");
      return;
    }
    setResumeBusy(true);
    if (file.type === "text/plain" || file.name.toLowerCase().endsWith(".txt")) {
      try {
        const txt = await file.text();
        const token = await getIdToken();
        if (!token) throw new Error("Session expired");
        await normalizeResume(token, txt, "ocria-nano-1");
        setHasSavedResume(true);
        setResumeNotice("Resume replaced and saved.");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not update resume");
      } finally {
        setResumeBusy(false);
      }
      return;
    }
    if (!ocrWorkerRef.current) return;
    const buffer = await file.arrayBuffer();
    ocrWorkerRef.current.postMessage({ type: "parse", bytes: buffer }, [buffer]);
  };
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSavedNotice("");
    setSaving(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired. Please sign in again.");
      await updateProfile(token, {
        full_name: fullName.trim(),
        phone: phone.trim(),
        institution: institution.trim(),
        degree: degree.trim(),
        graduation_year: graduationYear ? Number(graduationYear) : null,
        preferred_roles: preferredRoles,
        experience_level: experienceLevel,
        bio: bio.trim(),
      });
      setSavedNotice("Profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };
  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">Student profile</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage your contact information, academic background, and saved resume.
          </p>
        </div>
        {fetching ? (
          <FormSkeleton />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-line bg-surface p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-name" className="block text-xs font-medium text-ink-secondary">
                  Full name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prof-phone" className="block text-xs font-medium text-ink-secondary">
                  Mobile number
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prof-institution" className="block text-xs font-medium text-ink-secondary">
                  College or university
                </label>
                <input
                  id="prof-institution"
                  type="text"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="State Institute of Technology"
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prof-degree" className="block text-xs font-medium text-ink-secondary">
                  Degree and major
                </label>
                <input
                  id="prof-degree"
                  type="text"
                  value={degree}
                  onChange={(e) => setDegree(e.target.value)}
                  placeholder="B.Tech Computer Science"
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prof-year" className="block text-xs font-medium text-ink-secondary">
                  Graduation year
                </label>
                <input
                  id="prof-year"
                  type="number"
                  min={1990}
                  max={2035}
                  value={graduationYear}
                  onChange={(e) => setGraduationYear(e.target.value)}
                  placeholder="2027"
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prof-exp" className="block text-xs font-medium text-ink-secondary">
                  Experience level
                </label>
                <select
                  id="prof-exp"
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value as DifficultyLevel)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                >
                  <option value="beginner">Beginner (Campus / First internship)</option>
                  <option value="intermediate">Intermediate (1–2 internships / New grad)</option>
                  <option value="advanced">Advanced (Strong systems experience)</option>
                </select>
              </div>
            </div>
            <div>
              <span className="block text-xs font-medium text-ink-secondary">
                Target roles (choose up to 4)
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {ROLES.map((role) => {
                  const selected = preferredRoles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => toggleRole(role)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? "border-accent bg-accent-tint text-accent"
                          : "border-line bg-canvas text-ink-secondary hover:border-line-strong"
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label htmlFor="prof-bio" className="block text-xs font-medium text-ink-secondary">
                Short background note
              </label>
              <textarea
                id="prof-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Mention your main stack, upcoming placement goals, or areas you want to strengthen."
                className="mt-1.5 w-full rounded-lg border border-line bg-inset/50 p-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-canvas p-4">
              <div>
                <p className="text-xs font-medium text-ink-primary">
                  {hasSavedResume ? "Resume on file" : "No resume uploaded yet"}
                </p>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Uploading a new resume replaces your previous profile data automatically.
                </p>
                {resumeNotice && <p className="mt-1 text-xs font-medium text-status-pass">{resumeNotice}</p>}
              </div>
              <label className="cursor-pointer rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink-primary hover:bg-inset">
                <span>{resumeBusy ? "Updating..." : hasSavedResume ? "Replace resume" : "Upload resume"}</span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.txt,application/pdf,image/png,image/jpeg,text/plain"
                  onChange={handleReplaceResume}
                  disabled={resumeBusy}
                  className="sr-only"
                />
              </label>
            </div>
            {error && <p role="alert" className="text-xs font-medium text-status-fail">{error}</p>}
            {savedNotice && <p role="status" className="text-xs font-medium text-status-pass">{savedNotice}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="submit"
                disabled={saving || resumeBusy}
                className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save profile"}
              </button>
              <button
                type="button"
                onClick={() => router.push("/interview/setup")}
                className="rounded-lg border border-line px-4 py-2.5 text-sm font-medium text-ink-primary transition-colors hover:border-line-strong hover:bg-inset"
              >
                Go to interview setup
              </button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
