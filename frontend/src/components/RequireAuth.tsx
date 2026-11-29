"use client";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "./AuthProvider";
export function RequireAuth({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, loading } = useAuth();
  useEffect(() => {
    if (!loading && !user) {
      router.replace("/auth");
    }
  }, [loading, user, router]);
  if (loading || !user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-2.5 rounded-full border border-line bg-surface px-4 py-2 text-xs font-medium text-ink-secondary shadow-sm">
          <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
          <span>Verifying session</span>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
