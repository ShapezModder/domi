"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { fetchProfile, pingHealth, setAccountType } from "@/lib/api";
import { setCachedProfile } from "@/lib/dataCache";
import type { AccountType } from "@/lib/types";
function AuthContent() {
  const router = useRouter();
  const { user, loading, configured, getIdToken, signInWithGoogle, signInWithEmail, registerWithEmail } = useAuth();
  const [portal, setPortal] = useState<AccountType>("candidate");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const manualAuthInFlight = useRef(false);
  useEffect(() => {
    pingHealth();
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search).get("portal");
      if (p === "enterprise") {
        setPortal("enterprise");
      }
    }
  }, []);
  const routeAuthenticatedUser = useCallback(
    async (explicitPortal?: AccountType, isSignupAction = false) => {
      const token = await getIdToken();
      if (!token) {
        router.replace(explicitPortal === "enterprise" ? "/enterprise" : "/dashboard");
        return;
      }
      if (explicitPortal === "enterprise" || isSignupAction) {
        const res = await setAccountType(token, explicitPortal || "candidate");
        setCachedProfile(res.user.firebase_uid, res.user, null);
        if (res.user.account_type === "enterprise") {
          router.replace("/enterprise");
        } else {
          router.replace(isSignupAction ? "/profile" : "/dashboard");
        }
        return;
      }
      const prof = await fetchProfile(token);
      setCachedProfile(prof.user.firebase_uid, prof.user, prof.latest_resume?.parsed_json || null);
      if (prof.user.account_type === "enterprise") {
        router.replace("/enterprise");
      } else {
        router.replace("/dashboard");
      }
    },
    [getIdToken, router]
  );
  useEffect(() => {
    if (!loading && user && !manualAuthInFlight.current) {
      routeAuthenticatedUser(undefined, false).catch(() => {
        router.replace(portal === "enterprise" ? "/enterprise" : "/dashboard");
      });
    }
  }, [loading, user, portal, routeAuthenticatedUser, router]);
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    manualAuthInFlight.current = true;
    try {
      if (mode === "signin") {
        await signInWithEmail(email.trim(), password);
      } else {
        if (!fullName.trim()) {
          setError(portal === "enterprise" ? "Please enter your name or recruiter name." : "Please enter your full name.");
          setSubmitting(false);
          manualAuthInFlight.current = false;
          return;
        }
        await registerWithEmail(fullName, email.trim(), password);
      }
      await routeAuthenticatedUser(
        portal === "enterprise" ? "enterprise" : mode === "signup" ? "candidate" : undefined,
        mode === "signup"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
      manualAuthInFlight.current = false;
    }
  };
  const handleGoogle = async () => {
    setError("");
    setSubmitting(true);
    manualAuthInFlight.current = true;
    try {
      await signInWithGoogle();
      await routeAuthenticatedUser(portal === "enterprise" ? "enterprise" : undefined, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed");
    } finally {
      setSubmitting(false);
      manualAuthInFlight.current = false;
    }
  };
  return (
    <AppShell fullBleed>
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-6 sm:px-6">
        <div className="grid w-full max-w-4xl overflow-hidden rounded-[24px] border border-line bg-surface shadow-[0_24px_60px_-28px_rgba(19,26,21,0.2)] md:min-h-[560px] md:grid-cols-12">
          <div className="flex flex-col items-center justify-center border-b border-line bg-white p-6 text-center sm:p-8 md:col-span-6 md:border-b-0 md:border-r">
            <Image
              src="/domi.webp"
              alt="domi AI interview assistant walkthrough animation"
              width={640}
              height={360}
              unoptimized
              priority
              className="h-auto w-full max-w-[260px] object-contain select-none sm:max-w-[320px]"
            />
            <div className="mt-5 max-w-xs rounded-2xl border border-line bg-inset/60 px-4 py-3 text-left text-xs leading-relaxed text-ink-secondary">
              <p className="font-semibold text-ink-primary">
                {portal === "enterprise" ? "Enterprise Hiring Workspace" : "Candidate Prep Workspace"}
              </p>
              <p className="mt-1">
                {portal === "enterprise"
                  ? "Configure your company brand, add your Groq key, schedule IST interviews, and review reports & captures in one console."
                  : "Practice resume-calibrated spoken mock interviews with instant metrics and verifiable readiness reports."}
              </p>
            </div>
          </div>
          <div className="flex flex-col justify-start p-6 sm:p-7 md:col-span-6">
            <div className="grid grid-cols-2 rounded-xl border border-line bg-inset p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setPortal("candidate");
                  setError("");
                }}
                className={`rounded-lg px-3 py-2 transition-colors ${
                  portal === "candidate"
                    ? "bg-surface text-accent shadow-sm"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                Candidate
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortal("enterprise");
                  setError("");
                }}
                className={`rounded-lg px-3 py-2 transition-colors ${
                  portal === "enterprise"
                    ? "bg-surface text-[#1d4ed8] shadow-sm"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                Enterprise
              </button>
            </div>
            <div className="mt-3 inline-flex w-fit rounded-full border border-line bg-inset p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError("");
                }}
                className={`rounded-full px-3.5 py-1 transition-colors ${
                  mode === "signin" ? "bg-surface text-ink-primary shadow-sm" : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError("");
                }}
                className={`rounded-full px-3.5 py-1 transition-colors ${
                  mode === "signup" ? "bg-surface text-ink-primary shadow-sm" : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                Create account
              </button>
            </div>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight text-ink-primary">
              {portal === "enterprise"
                ? mode === "signin"
                  ? "Enterprise Console Sign in"
                  : "Register Organization"
                : mode === "signin"
                  ? "Welcome back"
                  : "Create your account"}
            </h1>
            <p className="mt-1 min-h-[36px] text-sm text-ink-secondary">
              {portal === "enterprise"
                ? "Sign in with Google or work email to create scheduled candidate interview links."
                : mode === "signin"
                  ? "Continue your interview preparation and review past reports."
                  : "Set up your profile once and tailor mock interviews to your resume."}
            </p>
            {!configured && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs leading-relaxed text-status-warn">
                Firebase client keys are not configured yet. Add `NEXT_PUBLIC_FIREBASE_*` values in `.env.local` to enable sign-in.
              </div>
            )}
            <button
              type="button"
              disabled={!configured || submitting}
              onClick={handleGoogle}
              className="mt-4 flex h-10 w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-ink-primary transition-colors hover:border-line-strong hover:bg-inset disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>
            <div className="my-3.5 flex items-center gap-3">
              <span className="h-px flex-1 bg-line" />
              <span className="text-xs text-ink-muted">or with email</span>
              <span className="h-px flex-1 bg-line" />
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div
                className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out ${
                  mode === "signup"
                    ? "grid-rows-[1fr] opacity-100"
                    : "pointer-events-none !mt-0 grid-rows-[0fr] opacity-0"
                }`}
                aria-hidden={mode !== "signup"}
              >
                <div className="overflow-hidden">
                  <label htmlFor="auth-name" className="block text-xs font-medium text-ink-secondary">
                    {portal === "enterprise" ? "Recruiter / Admin Name" : "Full name"}
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required={mode === "signup"}
                    tabIndex={mode === "signup" ? 0 : -1}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={portal === "enterprise" ? "Rhea Kapoor" : "Aarav Sharma"}
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-ink-secondary">
                  {portal === "enterprise" ? "Work email address" : "Email address"}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={portal === "enterprise" ? "talent@acme.com" : "you@university.edu"}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-ink-secondary">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-inset/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
              {error && (
                <p role="alert" className="text-xs font-medium text-status-fail">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={!configured || submitting}
                className="fy-primary h-10 w-full rounded-xl px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting
                  ? "Please wait..."
                  : mode === "signin"
                    ? portal === "enterprise"
                      ? "Sign in to Enterprise"
                      : "Sign in"
                    : portal === "enterprise"
                      ? "Create Enterprise Account"
                      : "Create account"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
export default function AuthPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <AuthContent />
    </Suspense>
  );
}
