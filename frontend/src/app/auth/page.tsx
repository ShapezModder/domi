"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
export default function AuthPage() {
  const router = useRouter();
  const { user, loading, configured, signInWithGoogle, signInWithEmail, registerWithEmail } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!loading && user) {
      router.replace("/dashboard");
    }
  }, [loading, user, router]);
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "signin") {
        await signInWithEmail(email.trim(), password);
      } else {
        if (!fullName.trim()) {
          setError("Please enter your full name.");
          setSubmitting(false);
          return;
        }
        await registerWithEmail(fullName, email.trim(), password);
      }
      router.push("/profile");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };
  const handleGoogle = async () => {
    setError("");
    setSubmitting(true);
    try {
      await signInWithGoogle();
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed");
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <AppShell>
      <div className="mx-auto max-w-md py-8 sm:py-14">
        <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
            {mode === "signin" ? "Sign in to domi" : "Create your student account"}
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            {mode === "signin"
              ? "Continue your interview preparation and review past reports."
              : "Set up your profile once and tailor mock interviews to your resume."}
          </p>
          {!configured && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-status-warn">
              Firebase client keys are not configured yet. Add `NEXT_PUBLIC_FIREBASE_*` values in `.env.local` to enable sign-in.
            </div>
          )}
          <button
            type="button"
            disabled={!configured || submitting}
            onClick={handleGoogle}
            className="mt-5 flex w-full items-center justify-center rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink-primary transition-colors hover:border-line-strong hover:bg-inset disabled:cursor-not-allowed disabled:opacity-50"
          >
            Continue with Google
          </button>
          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <span className="text-xs text-ink-muted">or</span>
            <span className="h-px flex-1 bg-line" />
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-ink-secondary">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>
            )}
            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-ink-secondary">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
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
                className="mt-1.5 h-10 w-full rounded-lg border border-line bg-inset/50 px-3 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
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
              className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Please wait..." : mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>
          <p className="mt-5 text-center text-xs text-ink-secondary">
            {mode === "signin" ? "New to domi? " : "Already have an account? "}
            <button
              type="button"
              onClick={() => {
                setMode(mode === "signin" ? "signup" : "signin");
                setError("");
              }}
              className="font-medium text-accent hover:underline"
            >
              {mode === "signin" ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
