"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { FormSkeleton } from "@/components/PageSkeleton";
import { checkUsernameAvailable, fetchProfile, normalizeResume, pingHealth, updateProfile } from "@/lib/api";
import { getCachedProfile, setCachedProfile, updateCachedResume } from "@/lib/dataCache";
import { ROLES, type DifficultyLevel, type SocialLink } from "@/lib/types";
async function resizeAvatarToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const minSide = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - minSide) / 2;
  const sy = (bitmap.height - minSide) / 2;
  ctx.drawImage(bitmap, sx, sy, minSide, minSide, 0, 0, size, size);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}
export default function ProfilePage() {
  const router = useRouter();
  const { user, loading, getIdToken } = useAuth();
  const ocrWorkerRef = useRef<Worker | null>(null);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
  const [phone, setPhone] = useState("");
  const [institution, setInstitution] = useState("");
  const [degree, setDegree] = useState("");
  const [graduationYear, setGraduationYear] = useState("");
  const [experienceLevel, setExperienceLevel] = useState<DifficultyLevel>("beginner");
  const [preferredRoles, setPreferredRoles] = useState<string[]>([]);
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [newLabel, setNewLabel] = useState("GitHub");
  const [newUrl, setNewUrl] = useState("");
  const [hasSavedResume, setHasSavedResume] = useState(false);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeNotice, setResumeNotice] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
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
    const hydrate = (u: {
      full_name?: string;
      username?: string;
      phone?: string;
      institution?: string;
      degree?: string;
      graduation_year?: number | null;
      experience_level?: DifficultyLevel;
      preferred_roles?: string[];
      bio?: string;
      avatar_url?: string;
      social_links?: SocialLink[];
    }, hasRes: boolean) => {
      setFullName(u.full_name || user.displayName || "");
      setUsername(u.username || "");
      setPhone(u.phone || "");
      setInstitution(u.institution || "");
      setDegree(u.degree || "");
      setGraduationYear(u.graduation_year ? String(u.graduation_year) : "");
      setExperienceLevel(u.experience_level || "beginner");
      setPreferredRoles(u.preferred_roles || []);
      setBio(u.bio || "");
      setAvatarUrl(u.avatar_url || "");
      setSocialLinks(u.social_links || []);
      setHasSavedResume(hasRes);
    };
    const cached = getCachedProfile(user.uid);
    if (cached) {
      hydrate(cached.user, Boolean(cached.latestResume));
      setFetching(false);
    }
    (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const data = await fetchProfile(token);
        if (!active) return;
        hydrate(data.user, Boolean(data.latest_resume?.parsed_json));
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
        if (active) setUsernameStatus(res.available ? "available" : "taken");
      } catch {
        if (active) setUsernameStatus("idle");
      }
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [username, getIdToken]);
  const toggleRole = (role: string) => {
    setPreferredRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : prev.length < 4 ? [...prev, role] : prev
    );
  };
  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    if (file.size > 5 * 1024 * 1024) {
      setError("Profile photo must be smaller than 5 MB.");
      return;
    }
    try {
      const dataUrl = await resizeAvatarToDataUrl(file);
      setAvatarUrl(dataUrl);
    } catch {
      setError("Could not process that image.");
    }
  };
  const addSocialLink = () => {
    setError("");
    const cleanedLabel = newLabel.trim();
    const cleanedUrl = newUrl.trim();
    if (!cleanedLabel || !cleanedUrl) return;
    if (!(cleanedUrl.startsWith("https://") || cleanedUrl.startsWith("http://"))) {
      setError("Social link URL must start with https:// or http://");
      return;
    }
    if (socialLinks.length >= 8) {
      setError("You can add up to 8 social links.");
      return;
    }
    setSocialLinks((prev) => [...prev, { label: cleanedLabel, url: cleanedUrl }]);
    setNewUrl("");
  };
  const removeSocialLink = (idx: number) => {
    setSocialLinks((prev) => prev.filter((_, i) => i !== idx));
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
        const norm = await normalizeResume(token, txt, "ocria-nano-1");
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
      const res = await updateProfile(token, {
        full_name: fullName.trim(),
        username: username.trim() || undefined,
        phone: phone.trim(),
        institution: institution.trim(),
        degree: degree.trim(),
        graduation_year: graduationYear ? Number(graduationYear) : null,
        preferred_roles: preferredRoles,
        experience_level: experienceLevel,
        bio: bio.trim(),
        avatar_url: avatarUrl,
        social_links: socialLinks,
      });
      if (res.user.username) setUsername(res.user.username);
      if (user) {
        setCachedProfile(user.uid, res.user, getCachedProfile(user.uid)?.latestResume || null);
      }
      setSavedNotice("Profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };
  const publicPath = username ? `/u/${username}` : "";
  const handleCopyShareLink = async () => {
    if (!publicPath || typeof window === "undefined") return;
    await navigator.clipboard.writeText(`${window.location.origin}${publicPath}`);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };
  const initials = (fullName || "D")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
  return (
    <AppShell>
      {fetching ? (
        <FormSkeleton />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink-primary sm:text-[28px]">
                Profile
              </h1>
              <p className="mt-1 text-sm text-ink-secondary">
                Customize your public member card, social links, and saved resume.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {publicPath && (
                <>
                  <Link
                    href={publicPath}
                    target="_blank"
                    className="fy-ghost inline-flex h-10 items-center justify-center rounded-full px-5 text-sm font-medium transition-colors"
                  >
                    View as Member
                  </Link>
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="fy-primary inline-flex h-10 items-center justify-center rounded-full px-5 text-sm font-medium transition-opacity"
                  >
                    {copiedLink ? "Link Copied" : "Share Profile"}
                  </button>
                </>
              )}
            </div>
          </div>
          <form onSubmit={handleSubmit} className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <section className="fy-card p-5 sm:p-6">
                <h2 className="text-[17px] font-medium tracking-tight text-ink-primary">
                  Identity & Photo
                </h2>
                <div className="mt-4 flex flex-wrap items-center gap-4">
                  <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-accent-tint font-semibold text-accent">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt={fullName || "Profile photo"} className="h-full w-full object-cover" />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="fy-ghost cursor-pointer rounded-full px-4 py-2 text-xs font-medium transition-colors">
                      <span>Upload photo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleAvatarUpload}
                        className="sr-only"
                      />
                    </label>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarUrl("")}
                        className="rounded-full border border-line px-3.5 py-2 text-xs font-medium text-ink-secondary hover:bg-inset"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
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
                      className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="prof-username" className="block text-xs font-medium text-ink-secondary">
                      Public handle (unique)
                    </label>
                    <input
                      id="prof-username"
                      type="text"
                      required
                      minLength={3}
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                      placeholder="aarav-sharma"
                      className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 font-mono text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                    />
                    {usernameStatus === "available" && (
                      <p className="mt-1 text-[11px] font-medium text-status-pass">Available</p>
                    )}
                    {usernameStatus === "taken" && (
                      <p className="mt-1 text-[11px] font-medium text-status-fail">Already taken</p>
                    )}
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
                      className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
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
                      className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="prof-degree" className="block text-xs font-medium text-ink-secondary">
                      Degree & major
                    </label>
                    <input
                      id="prof-degree"
                      type="text"
                      value={degree}
                      onChange={(e) => setDegree(e.target.value)}
                      placeholder="B.Tech Computer Science"
                      className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="prof-year" className="block text-xs font-medium text-ink-secondary">
                        Grad year
                      </label>
                      <input
                        id="prof-year"
                        type="number"
                        min={1990}
                        max={2035}
                        value={graduationYear}
                        onChange={(e) => setGraduationYear(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="prof-exp" className="block text-xs font-medium text-ink-secondary">
                        Level
                      </label>
                      <select
                        id="prof-exp"
                        value={experienceLevel}
                        onChange={(e) => setExperienceLevel(e.target.value as DifficultyLevel)}
                        className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset px-2.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                      >
                        <option value="beginner">Beginner</option>
                        <option value="intermediate">Intermediate</option>
                        <option value="advanced">Advanced</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="mt-4">
                  <label htmlFor="prof-bio" className="block text-xs font-medium text-ink-secondary">
                    Intro (shown on your public profile & share preview)
                  </label>
                  <textarea
                    id="prof-bio"
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Final-year CS student building accessible web apps and local AI tools."
                    className="mt-1.5 w-full rounded-xl border border-line bg-inset p-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                  />
                </div>
                <div className="mt-4">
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
              </section>
              <section className="fy-card p-5 sm:p-6">
                <h2 className="text-[17px] font-medium tracking-tight text-ink-primary">
                  Social & Portfolio Links
                </h2>
                {socialLinks.length > 0 && (
                  <ul className="mt-4 space-y-2">
                    {socialLinks.map((item, idx) => (
                      <li
                        key={`${item.label}-${idx}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-line bg-inset px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-ink-primary">{item.label}</span>
                          <span className="ml-2 truncate text-ink-secondary">{item.url}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeSocialLink(idx)}
                          className="shrink-0 font-medium text-status-fail hover:underline"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Label (GitHub, LinkedIn)"
                    className="h-9 w-36 rounded-full border border-line bg-inset px-3.5 text-xs text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                  />
                  <input
                    type="url"
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                    placeholder="https://github.com/username"
                    className="h-9 flex-1 rounded-full border border-line bg-inset px-3.5 text-xs text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addSocialLink}
                    className="fy-ghost rounded-full px-4 text-xs font-medium transition-colors"
                  >
                    Add link
                  </button>
                </div>
              </section>
              <section className="fy-card p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[17px] font-medium tracking-tight text-ink-primary">
                      {hasSavedResume ? "Saved Resume" : "Resume"}
                    </h2>
                    <p className="mt-1 text-xs text-ink-secondary">
                      Uploading a new resume replaces your previous profile data automatically.
                    </p>
                    {resumeNotice && <p className="mt-1 text-xs font-medium text-status-pass">{resumeNotice}</p>}
                  </div>
                  <label className="fy-ghost cursor-pointer rounded-full px-4 py-2 text-xs font-medium transition-colors">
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
              </section>
              {error && <p role="alert" className="text-xs font-medium text-status-fail">{error}</p>}
              {savedNotice && <p role="status" className="text-xs font-medium text-status-pass">{savedNotice}</p>}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving || resumeBusy || usernameStatus === "taken"}
                  className="fy-primary inline-flex h-11 items-center justify-center rounded-full px-7 text-sm font-medium transition-opacity disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </div>
            <div className="space-y-4 lg:col-span-4">
              <section className="fy-hero rounded-[20px] p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs uppercase tracking-wider text-[#cdeedb]">
                    Member Card Preview
                  </span>
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white/15 text-xs font-semibold text-white">
                    d
                  </span>
                </div>
                <div className="mt-5 flex items-center gap-3.5">
                  <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full border border-white/25 bg-white/10 text-base font-semibold text-white">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt={fullName || "Candidate"} className="h-full w-full object-cover" />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-white">
                      {fullName || "Your Name"}
                    </p>
                    <p className="truncate font-mono text-xs text-[#cdeedb]">
                      {username ? `/u/${username}` : "Save to generate URL"}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-xs leading-relaxed text-[#cdeedb]/90">
                  {bio || "Add a short intro to appear when recruiters or peers view your shared profile."}
                </p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {socialLinks.map((l, idx) => (
                    <span
                      key={idx}
                      className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium text-white"
                    >
                      {l.label}
                    </span>
                  ))}
                </div>
              </section>
              {publicPath && (
                <section className="fy-swirl rounded-[20px] p-5 shadow-[var(--fy-shadow)]">
                  <h2 className="text-[16px] font-medium text-[#eef6f1]">Public Profile URL</h2>
                  <p className="mt-2 break-all font-mono text-xs text-[#cdeedb]">{publicPath}</p>
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      className="inline-flex h-9 flex-1 items-center justify-center rounded-full bg-[#f1f8f3] px-3 text-xs font-semibold text-[#131a15] transition-opacity hover:opacity-90"
                    >
                      {copiedLink ? "Copied!" : "Copy link"}
                    </button>
                    <Link
                      href={publicPath}
                      target="_blank"
                      className="inline-flex h-9 items-center justify-center rounded-full border border-white/25 px-3 text-xs font-medium text-white hover:bg-white/10"
                    >
                      Open
                    </Link>
                  </div>
                </section>
              )}
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
