"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { EnterpriseOnboarding } from "@/components/EnterpriseOnboarding";
import { GroqKeyModal } from "@/components/GroqKeyModal";
import { DashboardSkeleton } from "@/components/PageSkeleton";
import { fetchProfile } from "@/lib/api";
import { getCachedProfile, setCachedProfile } from "@/lib/dataCache";
import type { UserProfile } from "@/lib/types";
export default function EnterpriseProfilePage() {
  const router = useRouter();
  const { user, getIdToken } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [groqModalOpen, setGroqModalOpen] = useState(false);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    if (!user) return;
    let active = true;
    const cached = getCachedProfile(user.uid);
    if (cached) {
      setProfile(cached.user);
      if (cached.user.account_type !== "enterprise") {
        router.replace("/profile");
        return;
      }
      setBusy(false);
    }
    (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const res = await fetchProfile(token);
        if (!active) return;
        if (res.user.account_type !== "enterprise") {
          router.replace("/profile");
          return;
        }
        setProfile(res.user);
        setCachedProfile(user.uid, res.user, null);
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, getIdToken, router]);
  if (busy && !profile) {
    return <DashboardSkeleton />;
  }
  if (!profile) return null;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/enterprise"
          className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink-primary"
        >
          ← Back to Enterprise Desk
        </Link>
        <button
          type="button"
          onClick={() => setGroqModalOpen(true)}
          className="rounded-full border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-[#1d4ed8] hover:bg-blue-100"
        >
          {profile.has_groq_key ? "Manage Groq API Key" : "Add Groq API Key"}
        </button>
      </div>
      <EnterpriseOnboarding
        profile={profile}
        getIdToken={getIdToken}
        submitLabel="Update Company Profile"
        heading="Company Identity & Logo"
        subheading="Update your organization details and logo displayed on candidate invite links and PDF reports."
        onSaved={(updated) => {
          setProfile(updated);
          if (user) {
            setCachedProfile(user.uid, updated, null);
          }
        }}
      />
      <GroqKeyModal
        open={groqModalOpen}
        initialMode={profile.has_groq_key ? "manage" : "setup"}
        profile={profile}
        getIdToken={getIdToken}
        onClose={() => setGroqModalOpen(false)}
        onUserUpdated={(updated) => {
          setProfile(updated);
          if (user) {
            setCachedProfile(user.uid, updated, null);
          }
        }}
      />
    </div>
  );
}
