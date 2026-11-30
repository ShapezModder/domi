const PRODUCTION_API_BASE = "https://domi-interview-api.onrender.com";
const LOCAL_API_BASE = "http://localhost:8000";
function isLocalUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url);
}
function isFrontendOrigin(url: string): boolean {
  return /^https?:\/\/(www\.)?realdomi\.cv(\/|$)/i.test(url);
}
export function getApiBase(): string {
  const configured = (process.env.NEXT_PUBLIC_API_BASE_URL || "").trim().replace(/\/+$/, "");
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    const onLocalHost = host === "localhost" || host === "127.0.0.1";
    if (!onLocalHost && (!configured || isLocalUrl(configured) || isFrontendOrigin(configured) || configured === window.location.origin)) {
      return PRODUCTION_API_BASE;
    }
    return configured || LOCAL_API_BASE;
  }
  const onVercel = process.env.VERCEL === "1";
  if (configured && !(onVercel && (isLocalUrl(configured) || isFrontendOrigin(configured)))) {
    return configured;
  }
  if (onVercel || process.env.NODE_ENV === "production") {
    return PRODUCTION_API_BASE;
  }
  return LOCAL_API_BASE;
}
export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${getApiBase()}${normalized}`;
}