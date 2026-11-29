"use client";
import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { deleteGroqKey, refreshGroqQuota, revealGroqKey, saveGroqKey } from "@/lib/api";
import { useScrollLock } from "@/lib/useScrollLock";
import type { UserProfile } from "@/lib/types";
interface GroqKeyModalProps {
  open: boolean;
  initialMode?: "setup" | "manage";
  profile: UserProfile | null;
  getIdToken: () => Promise<string | null>;
  onClose: () => void;
  onUserUpdated: (updated: UserProfile) => void;
}
interface GuideStep {
  step: number;
  title: string;
  description: string;
  hint: string;
  image?: string;
  imageTone?: "light" | "dark";
}
const GUIDE_STEPS: GuideStep[] = [
  {
    step: 1,
    title: "Go to the Groq website",
    description:
      "Open groq.com in a new tab. Groq gives every account generous free AI limits with zero credit card needed.",
    hint: "Click Open groq.com below, then switch right back here.",
    image: "/1.webp",
    imageTone: "light",
  },
  {
    step: 2,
    title: "Click START BUILDING on the top right",
    description:
      "Look at the top-right navbar on groq.com and click the highlighted orange START BUILDING button.",
    hint: "Positioned next to Contact in the top-right corner.",
    image: "/2.webp",
    imageTone: "light",
  },
  {
    step: 3,
    title: "Sign in using any account",
    description:
      "Log in or create a free GroqCloud account using Google, GitHub, SSO, or email. No billing info required.",
    hint: "Google or GitHub signs you in with one click.",
    image: "/3.webp",
    imageTone: "dark",
  },
  {
    step: 4,
    title: "Click API Keys in the top navbar",
    description:
      "Once your GroqCloud dashboard opens, click API Keys in the top-right navigation bar.",
    hint: "Right beside Playground and Dashboard.",
    image: "/4.webp",
    imageTone: "dark",
  },
  {
    step: 5,
    title: "Click + Create API Key",
    description:
      "On the API Keys page, click the + Create API Key button in the upper right corner.",
    hint: "This opens the key naming dialog.",
    image: "/5.webp",
    imageTone: "dark",
  },
  {
    step: 6,
    title: "Name it \"Domi Key\" & set No expiration",
    description:
      "Set a display name like \"Domi Key\", keep Expiration on \"No expiration\", and click Submit.",
    hint: "Choosing No expiration ensures your key never expires mid-prep.",
    image: "/6.webp",
    imageTone: "dark",
  },
  {
    step: 7,
    title: "Copy your newly created API key",
    description:
      "Click Copy immediately to copy your gsk_... secret key (Groq displays it once), then click Next Step.",
    hint: "Click Done on Groq after copying, then paste it in Step 8.",
    image: "/7.webp",
    imageTone: "dark",
  },
  {
    step: 8,
    title: "Paste your copied Groq key",
    description:
      "Paste your copied gsk_... key on the right. We verify it live with Groq, store it encrypted under your account, and unlock unlimited interviews.",
    hint: "Your personal key runs all interviews, live voice, and reports directly.",
  },
];
function formatNumber(val?: number | null): string {
  if (val === null || val === undefined) return "—";
  return Number(val).toLocaleString();
}
export function GroqKeyModal({
  open,
  initialMode,
  profile,
  getIdToken,
  onClose,
  onUserUpdated,
}: GroqKeyModalProps) {
  const hasSavedKey = Boolean(profile?.has_groq_key);
  const resolvedInitialMode: "setup" | "manage" = initialMode || (hasSavedKey ? "manage" : "setup");
  const [mounted, setMounted] = useState(false);
  const [view, setView] = useState<"setup" | "manage">(resolvedInitialMode);
  const [stepIdx, setStepIdx] = useState(0);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [refreshingQuota, setRefreshingQuota] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [revealedKey, setRevealedKey] = useState("");
  const [showUpdateBox, setShowUpdateBox] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    setMounted(true);
  }, []);
  useScrollLock(open && mounted);
  useEffect(() => {
    if (!open) return;
    setView(initialMode || (profile?.has_groq_key ? "manage" : "setup"));
    setStepIdx(0);
    setApiKeyInput("");
    setShowKeyInput(false);
    setRevealedKey("");
    setShowUpdateBox(false);
    setError("");
    setNotice("");
  }, [open, initialMode, profile?.has_groq_key]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open || !mounted) return null;
  const activeStep = GUIDE_STEPS[stepIdx] || GUIDE_STEPS[0];
  const quota = profile?.groq_quota || {};
  const handlePasteClipboard = async () => {
    setError("");
    try {
      const clip = await navigator.clipboard.readText();
      if (clip && clip.trim()) {
        setApiKeyInput(clip.trim());
      } else {
        setError("Clipboard is empty. Press Ctrl+V / Cmd+V in the field below.");
      }
    } catch {
      setError("Clipboard access blocked by browser. Paste manually with Ctrl+V / Cmd+V.");
    }
  };
  const handleSaveKey = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = apiKeyInput.trim();
    if (!cleaned.startsWith("gsk_") || cleaned.length < 20) {
      setError("Enter a valid Groq API key starting with gsk_.");
      return;
    }
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired. Please sign in again.");
      const res = await saveGroqKey(token, cleaned);
      onUserUpdated(res.user);
      setApiKeyInput("");
      setRevealedKey("");
      setShowUpdateBox(false);
      setNotice("Groq API key verified and saved. Unlimited interviews are now active.");
      if (view === "setup") {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify Groq API key.");
    } finally {
      setSaving(false);
    }
  };
  const handleToggleReveal = async () => {
    if (revealedKey) {
      setRevealedKey("");
      return;
    }
    setError("");
    setRevealing(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired.");
      const res = await revealGroqKey(token);
      setRevealedKey(res.api_key);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reveal saved key.");
    } finally {
      setRevealing(false);
    }
  };
  const handleCopySavedKey = async () => {
    setError("");
    try {
      let secret = revealedKey;
      if (!secret) {
        const token = await getIdToken();
        if (!token) throw new Error("Session expired.");
        const res = await revealGroqKey(token);
        secret = res.api_key;
        setRevealedKey(secret);
      }
      await navigator.clipboard.writeText(secret);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not copy key.");
    }
  };
  const handleRefreshQuota = async () => {
    setError("");
    setNotice("");
    setRefreshingQuota(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired.");
      const res = await refreshGroqQuota(token);
      onUserUpdated(res.user);
      setNotice("Live quota refreshed from Groq.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not fetch live Groq quota.");
    } finally {
      setRefreshingQuota(false);
    }
  };
  const handleDeleteKey = async () => {
    setError("");
    setNotice("");
    setRemoving(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired.");
      const res = await deleteGroqKey(token);
      onUserUpdated(res.user);
      setRevealedKey("");
      setView("setup");
      setStepIdx(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove saved key.");
    } finally {
      setRemoving(false);
    }
  };
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="groq-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/65 p-2 backdrop-blur-xs sm:items-center sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[calc(100dvh-1rem)] w-full flex-col overflow-hidden rounded-[20px] border border-line bg-surface shadow-2xl sm:max-h-[90dvh] sm:rounded-[24px] ${
          view === "setup" ? "max-w-5xl" : "max-w-4xl"
        }`}
      >
        <div
          className={`flex shrink-0 items-start justify-between gap-3 px-4 py-3 text-white sm:items-center sm:px-6 sm:py-3.5 ${
            view === "setup"
              ? "bg-gradient-to-r from-[#1d4ed8] via-[#2563eb] to-[#1e40af]"
              : "fy-hero"
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#1d4ed8] sm:text-[11px]">
                {view === "setup" ? "100% FREE" : "KEY ACTIVE"}
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-medium text-white sm:text-[11px]">
                {view === "setup"
                  ? `No Credit Card · Step ${activeStep.step} of 8`
                  : "Unlimited Interviews Enabled"}
              </span>
            </div>
            <h2 id="groq-modal-title" className="mt-1 text-sm font-semibold tracking-tight sm:text-lg">
              {view === "setup"
                ? "Unlock Unlimited Interviews with Your Free Groq Key"
                : "Manage Your Groq API Key & Quota"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-semibold text-white transition-colors hover:bg-white/25"
          >
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {view === "setup" ? (
          <div className="p-3.5 sm:p-6">
            <div className="flex flex-col gap-2.5 border-b border-line pb-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2 sm:pb-3.5">
              <div className="grid w-full grid-cols-8 gap-1 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-1.5" role="tablist" aria-label="Setup steps">
                {GUIDE_STEPS.map((item, idx) => {
                  const current = idx === stepIdx;
                  const completed = idx < stepIdx;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => {
                        setError("");
                        setStepIdx(idx);
                      }}
                      className={`inline-flex h-7 items-center justify-center rounded-full px-1.5 font-mono text-xs font-semibold transition-colors sm:min-w-7 sm:px-2 ${
                        current
                          ? "bg-[#2563eb] text-white"
                          : completed
                            ? "bg-blue-100 text-[#1d4ed8]"
                            : "bg-inset text-ink-secondary hover:bg-blue-50"
                      }`}
                    >
                      {item.step}
                    </button>
                  );
                })}
              </div>
              {stepIdx < 7 && (
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setStepIdx(7);
                  }}
                  className="self-start text-xs font-semibold text-[#2563eb] hover:underline sm:self-auto"
                >
                  Already have a key? Jump to Step 8 →
                </button>
              )}
            </div>
            <div key={activeStep.step} className="fy-step-in mt-3.5 grid gap-4 sm:mt-4 sm:gap-5 md:grid-cols-12 md:items-stretch">
              <div className="flex flex-col justify-between gap-4 md:col-span-5">
                <div className="rounded-2xl border border-line bg-inset/70 p-4 sm:p-5">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#2563eb]">
                    Step {activeStep.step} of 8
                  </p>
                  <h3 className="mt-1.5 text-lg font-semibold leading-snug text-ink-primary">
                    {activeStep.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-ink-secondary sm:text-sm">
                    {activeStep.description}
                  </p>
                  {activeStep.step === 1 && (
                    <div className="mt-4">
                      <a
                        href="https://groq.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-2 rounded-full bg-[#2563eb] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
                      >
                        <span>Open groq.com</span>
                        <span aria-hidden="true">↗</span>
                      </a>
                    </div>
                  )}
                  <div className="mt-4 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-secondary">
                    <span className="font-semibold text-ink-primary">Tip:</span> {activeStep.hint}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <div className="flex items-center gap-2">
                    {stepIdx > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setError("");
                          setStepIdx((prev) => Math.max(0, prev - 1));
                        }}
                        className="fy-ghost inline-flex h-10 items-center justify-center rounded-full px-5 text-xs font-medium transition-colors"
                      >
                        ← Back
                      </button>
                    )}
                    {hasSavedKey && (
                      <button
                        type="button"
                        onClick={() => {
                          setError("");
                          setView("manage");
                        }}
                        className="text-xs font-medium text-ink-secondary hover:text-ink-primary"
                      >
                        Key manager
                      </button>
                    )}
                  </div>
                  {stepIdx < GUIDE_STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setStepIdx((prev) => Math.min(GUIDE_STEPS.length - 1, prev + 1));
                      }}
                      className="inline-flex h-10 items-center justify-center rounded-full bg-[#2563eb] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
                    >
                      Next Step →
                    </button>
                  ) : (
                    <span className="font-mono text-[11px] font-medium text-ink-muted">
                      Encrypted Under Account
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-col justify-center md:col-span-7">
                {activeStep.image ? (
                  <div
                    className={`flex h-full min-h-[180px] items-center justify-center overflow-hidden rounded-2xl border border-line p-2 sm:min-h-[260px] md:min-h-[330px] ${
                      activeStep.imageTone === "dark" ? "bg-[#0e1015]" : "bg-[#f5f4ef]"
                    }`}
                  >
                    <Image
                      src={activeStep.image}
                      alt={`Step ${activeStep.step}: ${activeStep.title}`}
                      width={960}
                      height={540}
                      priority
                      className="max-h-[210px] w-full rounded-xl object-contain sm:max-h-[280px] md:max-h-[320px]"
                    />
                  </div>
                ) : (
                  <form
                    onSubmit={handleSaveKey}
                    className="flex h-full flex-col justify-center space-y-4 rounded-2xl border border-blue-200 bg-blue-50/45 p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="groq-key-paste" className="text-sm font-semibold text-ink-primary">
                        Paste your copied Groq API key
                      </label>
                      <button
                        type="button"
                        onClick={handlePasteClipboard}
                        className="rounded-full border border-blue-200 bg-white px-3.5 py-1 text-xs font-semibold text-[#1d4ed8] transition-colors hover:bg-blue-50"
                      >
                        Paste from clipboard
                      </button>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="groq-key-paste"
                        type={showKeyInput ? "text" : "password"}
                        value={apiKeyInput}
                        onChange={(e) => setApiKeyInput(e.target.value)}
                        placeholder="gsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                        autoComplete="off"
                        spellCheck={false}
                        className="h-11 flex-1 rounded-xl border border-line bg-surface px-3.5 font-mono text-xs text-ink-primary focus:border-[#2563eb] focus:outline-none sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKeyInput((prev) => !prev)}
                        className="h-11 rounded-xl border border-line bg-surface px-4 text-xs font-medium text-ink-secondary hover:bg-inset"
                      >
                        {showKeyInput ? "Hide" : "Show"}
                      </button>
                    </div>
                    {error && (
                      <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-status-fail">
                        {error}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={saving || !apiKeyInput.trim()}
                      className="inline-flex h-11 w-full items-center justify-center rounded-full bg-[#2563eb] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {saving ? "Verifying key with Groq..." : "Verify & Save Key · Unlock Unlimited"}
                    </button>
                    <p className="text-center text-xs text-ink-secondary">
                      100% Free · Verified directly with Groq before saving
                    </p>
                  </form>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3.5 sm:p-6">
            <div className="grid gap-4 sm:gap-5 md:grid-cols-12">
              <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-line bg-inset/70 p-4 sm:p-5 md:col-span-5">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Saved Groq API Key
                  </p>
                  <p className="mt-1.5 break-all rounded-xl border border-line bg-surface px-3 py-2 font-mono text-xs font-semibold text-ink-primary sm:text-sm">
                    {revealedKey || profile?.groq_key_preview || "gsk_••••••••"}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={revealing}
                      onClick={handleToggleReveal}
                      className="fy-ghost rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50"
                    >
                      {revealing ? "Loading..." : revealedKey ? "Hide key" : "Show key"}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopySavedKey}
                      className="fy-ghost rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors"
                    >
                      {copiedKey ? "Copied!" : "Copy"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setNotice("");
                        setShowUpdateBox((prev) => !prev);
                      }}
                      className="rounded-full bg-[#2563eb] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1d4ed8]"
                    >
                      {showUpdateBox ? "Cancel" : "Update key"}
                    </button>
                  </div>
                  {showUpdateBox && (
                    <form onSubmit={handleSaveKey} className="mt-3.5 space-y-2.5 border-t border-line pt-3.5">
                      <input
                        id="groq-key-update"
                        type="password"
                        value={apiKeyInput}
                        onChange={(e) => setApiKeyInput(e.target.value)}
                        placeholder="Paste replacement gsk_... key"
                        className="h-10 w-full rounded-xl border border-line bg-surface px-3 font-mono text-xs text-ink-primary focus:border-[#2563eb] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={saving || !apiKeyInput.trim()}
                        className="h-9 w-full rounded-full bg-[#2563eb] px-4 text-xs font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-50"
                      >
                        {saving ? "Verifying..." : "Save new key"}
                      </button>
                    </form>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <button
                    type="button"
                    disabled={removing}
                    onClick={handleDeleteKey}
                    className="text-xs font-medium text-status-fail hover:underline disabled:opacity-50"
                  >
                    {removing ? "Removing..." : "Remove key"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError("");
                      setView("setup");
                      setStepIdx(0);
                    }}
                    className="text-xs font-semibold text-[#2563eb] hover:underline"
                  >
                    View 8-step guide →
                  </button>
                </div>
              </div>
              <div className="space-y-3 rounded-2xl border border-line bg-surface p-4 sm:p-5 md:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-ink-primary">
                      Key Quota &amp; Usage Summary
                    </h3>
                    <p className="text-xs text-ink-secondary">
                      Live Groq rate limits and cumulative usage on domi
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={refreshingQuota}
                    onClick={handleRefreshQuota}
                    className="fy-ghost rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50"
                  >
                    {refreshingQuota ? "Checking..." : "Check Live Quota"}
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-line bg-inset/60 p-3.5">
                    <div className="flex items-center justify-between text-xs text-ink-secondary">
                      <span>Daily Request Quota</span>
                      <span className="font-mono font-semibold text-ink-primary">
                        {quota.requests_used_pct !== null && quota.requests_used_pct !== undefined
                          ? `${quota.requests_used_pct.toFixed(1)}%`
                          : "Live"}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-sm font-semibold text-ink-primary">
                      {quota.requests_limit
                        ? `${formatNumber(quota.requests_used ?? 0)} / ${formatNumber(quota.requests_limit)}`
                        : "Check Live Quota"}
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-line">
                      <div
                        className="h-full rounded-full bg-[#2563eb]"
                        style={{ width: `${Math.min(100, Math.max(0, Number(quota.requests_used_pct || 0)))}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-ink-muted">
                      {quota.requests_remaining !== null && quota.requests_remaining !== undefined
                        ? `${formatNumber(quota.requests_remaining)} remaining${quota.requests_reset ? ` · ${quota.requests_reset}` : ""}`
                        : "Groq RPD remaining"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-inset/60 p-3.5">
                    <div className="flex items-center justify-between text-xs text-ink-secondary">
                      <span>Token Rate (TPM)</span>
                      <span className="font-mono font-semibold text-ink-primary">
                        {quota.tokens_used_pct !== null && quota.tokens_used_pct !== undefined
                          ? `${quota.tokens_used_pct.toFixed(1)}%`
                          : "Live"}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-sm font-semibold text-ink-primary">
                      {quota.tokens_limit
                        ? `${formatNumber(quota.tokens_used ?? 0)} / ${formatNumber(quota.tokens_limit)}`
                        : "Check Live Quota"}
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-line">
                      <div
                        className="h-full rounded-full bg-accent"
                        style={{ width: `${Math.min(100, Math.max(0, Number(quota.tokens_used_pct || 0)))}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-ink-muted">
                      {quota.tokens_remaining !== null && quota.tokens_remaining !== undefined
                        ? `${formatNumber(quota.tokens_remaining)} remaining${quota.tokens_reset ? ` · ${quota.tokens_reset}` : ""}`
                        : "Groq TPM remaining"}
                    </p>
                  </div>
                  <div className="min-w-0 rounded-xl border border-line bg-inset/60 p-3.5">
                    <p className="text-xs text-ink-secondary">Total Domi Requests</p>
                    <p className="mt-1 font-mono text-base font-semibold text-ink-primary">
                      {formatNumber(quota.total_requests ?? 0)} calls
                    </p>
                    <p className="mt-0.5 break-all text-[11px] text-ink-muted">
                      {quota.last_model ? quota.last_model : "Ready for interviews"}
                    </p>
                  </div>
                  <div className="min-w-0 rounded-xl border border-line bg-inset/60 p-3.5">
                    <p className="text-xs text-ink-secondary">Domi Tokens Consumed</p>
                    <p className="mt-1 font-mono text-base font-semibold text-ink-primary">
                      {formatNumber(quota.total_tokens ?? 0)} tokens
                    </p>
                    <p className="mt-0.5 break-words text-[11px] text-ink-muted">
                      {formatNumber(quota.total_prompt_tokens ?? 0)} in · {formatNumber(quota.total_completion_tokens ?? 0)} out
                    </p>
                  </div>
                </div>
                {error && (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-status-fail">
                    {error}
                  </p>
                )}
                {notice && (
                  <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-status-pass">
                    {notice}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>,
    document.body
  );
}