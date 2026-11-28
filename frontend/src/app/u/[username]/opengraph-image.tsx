import { ImageResponse } from "next/og";
import type { PublicProfile } from "@/lib/types";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000").replace(/\/+$/, "");
async function loadPublicProfile(username: string): Promise<PublicProfile | null> {
  try {
    const res = await fetch(`${API_BASE}/api/profile/public/${encodeURIComponent(username)}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicProfile;
  } catch {
    return null;
  }
}
export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const profile = await loadPublicProfile(username);
  const fullName = profile?.full_name || "Candidate";
  const intro =
    profile?.bio ||
    [profile?.degree, profile?.institution].filter(Boolean).join(" · ") ||
    "Practicing technical and behavioral interviews on domi.";
  const avatarUrl = profile?.avatar_url || "";
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#e9ebe9",
          padding: "56px",
          fontFamily: "sans-serif",
          color: "#131a15",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "100%",
            height: "100%",
            backgroundColor: "#fdfdfc",
            borderRadius: "28px",
            border: "2px solid #e3e7e4",
            padding: "52px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "28px" }}>
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={fullName}
                  width={128}
                  height={128}
                  style={{
                    width: "128px",
                    height: "128px",
                    borderRadius: "64px",
                    objectFit: "cover",
                    border: "3px solid #1d7347",
                  }}
                />
              ) : (
                <div
                  style={{
                    width: "128px",
                    height: "128px",
                    borderRadius: "64px",
                    backgroundColor: "#eaf4ee",
                    border: "3px solid #1d7347",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "44px",
                    fontWeight: 700,
                    color: "#1d7347",
                  }}
                >
                  {initials}
                </div>
              )}
              <div style={{ display: "flex", flexDirection: "column", maxWidth: "720px" }}>
                <span style={{ fontSize: "22px", color: "#1d7347", fontWeight: 600 }}>
                  @{profile?.username || username}
                </span>
                <span style={{ fontSize: "44px", fontWeight: 700, lineHeight: 1.15, marginTop: "8px" }}>
                  View {fullName}&apos;s profile on domi
                </span>
              </div>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                backgroundColor: "#1d7347",
                color: "#ffffff",
                padding: "12px 22px",
                borderRadius: "999px",
                fontSize: "24px",
                fontWeight: 700,
              }}
            >
              <span>domi</span>
            </div>
          </div>
          <p
            style={{
              fontSize: "26px",
              lineHeight: 1.45,
              color: "#646d67",
              marginTop: "24px",
              marginBottom: "0px",
            }}
          >
            {intro.slice(0, 170)}
          </p>
        </div>
      </div>
    ),
    { ...size }
  );
}
