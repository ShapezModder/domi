"use client";
import Image from "next/image";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { SelectField } from "@/components/SelectField";
import { updateEnterpriseProfile } from "@/lib/api";
import type { UserProfile } from "@/lib/types";
interface EnterpriseOnboardingProps {
  profile: UserProfile;
  getIdToken: () => Promise<string | null>;
  onSaved: (updated: UserProfile) => void;
  submitLabel?: string;
  heading?: string;
  subheading?: string;
}
const INDUSTRY_OPTIONS = [
  { value: "Software & SaaS", label: "Software & SaaS" },
  { value: "AI & Data Engineering", label: "AI & Data Engineering" },
  { value: "Fintech & Banking", label: "Fintech & Banking" },
  { value: "E-Commerce & Consumer", label: "E-Commerce & Consumer" },
  { value: "Healthcare Tech", label: "Healthcare Tech" },
  { value: "IT Consulting & Services", label: "IT Consulting & Services" },
  { value: "Hardware & DeepTech", label: "Hardware & DeepTech" },
  { value: "Other", label: "Other" },
] as const;
const SIZE_OPTIONS = [
  { value: "1-10", label: "1–10 employees" },
  { value: "11-50", label: "11–50 employees" },
  { value: "51-200", label: "51–200 employees" },
  { value: "201-1000", label: "201–1,000 employees" },
  { value: "1000+", label: "1,000+ employees" },
] as const;
async function compressLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = document.createElement("img");
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        const maxDim = 280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable"));
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const webp = canvas.toDataURL("image/webp", 0.86);
        if (webp.startsWith("data:image/webp") && webp.length < 180000) {
          resolve(webp);
          return;
        }
        const png = canvas.toDataURL("image/png");
        resolve(png);
      };
      img.onerror = () => reject(new Error("Could not read image file"));
      img.src = String(reader.result || "");
    };
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}
export function EnterpriseOnboarding({
  profile,
  getIdToken,
  onSaved,
  submitLabel = "Save Organization & Continue",
  heading = "Set up your Enterprise workspace",
  subheading = "Add your company identity and logo so candidate interview links carry your organization branding alongside domi.",
}: EnterpriseOnboardingProps) {
  const [fullName, setFullName] = useState(profile.full_name || "");
  const [phone, setPhone] = useState(profile.phone || "");
  const [companyName, setCompanyName] = useState(profile.company_name || "");
  const [companyLogoUrl, setCompanyLogoUrl] = useState(profile.company_logo_url || "");
  const [companyWebsite, setCompanyWebsite] = useState(profile.company_website || "");
  const [companyIndustry, setCompanyIndustry] = useState(
    profile.company_industry || INDUSTRY_OPTIONS[0].value
  );
  const [companySize, setCompanySize] = useState(profile.company_size || SIZE_OPTIONS[1].value);
  const [companyDescription, setCompanyDescription] = useState(profile.company_description || "");
  const [logoBusy, setLogoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedToast, setSavedToast] = useState("");
  const handleLogoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setLogoBusy(true);
    try {
      const encoded = await compressLogoFile(file);
      if (encoded.length > 195000) {
        setError("Logo image is too large even after compression. Try a simpler PNG or WebP.");
      } else {
        setCompanyLogoUrl(encoded);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process company logo");
    } finally {
      setLogoBusy(false);
    }
  };
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (companyName.trim().length < 2) {
      setError("Company name must be at least 2 characters.");
      return;
    }
    setError("");
    setSavedToast("");
    setSaving(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired. Please sign in again.");
      const res = await updateEnterpriseProfile(token, {
        full_name: fullName.trim(),
        phone: phone.trim(),
        company_name: companyName.trim(),
        company_logo_url: companyLogoUrl,
        company_website: companyWebsite.trim(),
        company_industry: companyIndustry,
        company_size: companySize,
        company_description: companyDescription.trim(),
        enterprise_onboarding_completed: true,
      });
      setSavedToast("Company profile saved.");
      onSaved(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save organization profile");
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={handleSubmit} className="fy-card mx-auto max-w-4xl p-6 sm:p-8">
      <div className="border-b border-line pb-5">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#1d4ed8]">
          Enterprise Organization Profile
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary">{heading}</h1>
        <p className="mt-1 text-sm text-ink-secondary">{subheading}</p>
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-12">
        <div className="md:col-span-4">
          <label className="block text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            Company Logo
          </label>
          <div className="mt-2 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-inset/60 p-5 text-center">
            {companyLogoUrl ? (
              <div className="relative flex h-24 w-full items-center justify-center rounded-xl border border-line bg-white p-3">
                <Image
                  src={companyLogoUrl}
                  alt={companyName || "Company logo"}
                  width={180}
                  height={80}
                  unoptimized
                  className="max-h-16 w-auto object-contain"
                />
              </div>
            ) : (
              <div className="flex h-24 w-full items-center justify-center rounded-xl border border-line bg-white text-xs font-medium text-ink-muted">
                No logo uploaded
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <label className="cursor-pointer rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:border-accent hover:text-accent">
                <span>{logoBusy ? "Optimizing..." : companyLogoUrl ? "Replace logo" : "Upload logo"}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoChange}
                  className="sr-only"
                />
              </label>
              {companyLogoUrl && (
                <button
                  type="button"
                  onClick={() => setCompanyLogoUrl("")}
                  className="rounded-full border border-line px-3 py-1.5 text-xs font-medium text-ink-secondary hover:border-red-300 hover:text-status-fail"
                >
                  Remove
                </button>
              )}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
              PNG, WebP, or SVG. Displayed cleanly on candidate links and PDF reports.
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 md:col-span-8">
          <div className="sm:col-span-2">
            <label htmlFor="ent-company-name" className="block text-xs font-medium text-ink-secondary">
              Company / Organization Name *
            </label>
            <input
              id="ent-company-name"
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Acme Robotics Pvt. Ltd."
              className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="ent-admin-name" className="block text-xs font-medium text-ink-secondary">
              Recruiter / Admin Name
            </label>
            <input
              id="ent-admin-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Rhea Kapoor"
              className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="ent-phone" className="block text-xs font-medium text-ink-secondary">
              Contact Phone
            </label>
            <input
              id="ent-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98XXXXXXXX"
              className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="ent-industry" className="block text-xs font-medium text-ink-secondary">
              Industry
            </label>
            <div className="mt-1.5">
              <SelectField
                id="ent-industry"
                value={companyIndustry}
                options={INDUSTRY_OPTIONS}
                onChange={setCompanyIndustry}
              />
            </div>
          </div>
          <div>
            <label htmlFor="ent-size" className="block text-xs font-medium text-ink-secondary">
              Team Size
            </label>
            <div className="mt-1.5">
              <SelectField
                id="ent-size"
                value={companySize}
                options={SIZE_OPTIONS}
                onChange={setCompanySize}
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="ent-website" className="block text-xs font-medium text-ink-secondary">
              Company Website
            </label>
            <input
              id="ent-website"
              type="url"
              value={companyWebsite}
              onChange={(e) => setCompanyWebsite(e.target.value)}
              placeholder="https://company.com"
              className="mt-1.5 h-10 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="ent-desc" className="block text-xs font-medium text-ink-secondary">
              About Organization / Candidate Welcome Note
            </label>
            <textarea
              id="ent-desc"
              rows={3}
              value={companyDescription}
              onChange={(e) => setCompanyDescription(e.target.value)}
              placeholder="Brief overview shown to candidates or for internal team reference."
              className="mt-1.5 w-full rounded-xl border border-line bg-inset/50 p-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-4 text-xs font-medium text-status-fail">
          {error}
        </p>
      )}
      {savedToast && !error && (
        <p className="mt-4 text-xs font-medium text-status-pass">{savedToast}</p>
      )}
      <div className="mt-6 flex justify-end border-t border-line pt-5">
        <button
          type="submit"
          disabled={saving || logoBusy}
          className="fy-primary inline-flex h-10 items-center justify-center rounded-full px-6 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving details..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
