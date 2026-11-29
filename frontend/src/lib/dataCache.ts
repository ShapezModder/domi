import type { InterviewSession, ResumeJSON, UserProfile } from "./types";
interface SessionCachePayload {
  uid: string;
  profile: UserProfile | null;
  latestResume: ResumeJSON | null;
  interviews: InterviewSession[] | null;
}
let memoryCache: SessionCachePayload = {
  uid: "",
  profile: null,
  latestResume: null,
  interviews: null,
};
export function getCachedProfile(uid: string): { user: UserProfile; latestResume: ResumeJSON | null } | null {
  if (memoryCache.uid !== uid || !memoryCache.profile) return null;
  return { user: memoryCache.profile, latestResume: memoryCache.latestResume };
}
export function setCachedProfile(uid: string, user: UserProfile, latestResume: ResumeJSON | null): void {
  if (memoryCache.uid !== uid) {
    memoryCache = { uid, profile: user, latestResume, interviews: null };
  } else {
    memoryCache.profile = user;
    memoryCache.latestResume = latestResume;
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("domi:profile-updated"));
  }
}
export function updateCachedResume(uid: string, latestResume: ResumeJSON): void {
  if (memoryCache.uid === uid) {
    memoryCache.latestResume = latestResume;
  }
}
export function getCachedInterviews(uid: string): InterviewSession[] | null {
  if (memoryCache.uid !== uid) return null;
  return memoryCache.interviews;
}
export function setCachedInterviews(uid: string, interviews: InterviewSession[]): void {
  if (memoryCache.uid !== uid) {
    memoryCache = { uid, profile: null, latestResume: null, interviews };
  } else {
    memoryCache.interviews = interviews;
  }
}
export function clearSessionCache(): void {
  memoryCache = { uid: "", profile: null, latestResume: null, interviews: null };
}
