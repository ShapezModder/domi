import type {
  AccountType,
  DifficultyLevel,
  EnterpriseInviteDetailResponse,
  EnterpriseInviteSummary,
  EnterpriseTemplate,
  EvaluationResult,
  FinalReport,
  GroqQuotaInfo,
  InterviewDetailResponse,
  InterviewMode,
  InterviewSession,
  InterviewTurn,
  ProctorEventItem,
  ProctorSnapshot,
  PublicInviteResponse,
  PublicProfile,
  PublicVerifiedReportResponse,
  ResumeJSON,
  SessionContextJSON,
  SocialLink,
  SpeechMetrics,
  UserProfile,
  VerifiedReportMeta,
} from "./types";
import { apiUrl } from "./apiBase";
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
async function requestJson<T>(
  path: string,
  token: string | null,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const method = (init.method || "GET").toUpperCase();
  const maxAttempts = method === "GET" ? 2 : 1;
  let response: Response | null = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      response = await fetch(apiUrl(path), {
        ...init,
        headers,
      });
      if (response.status >= 502 && response.status <= 504 && attempt + 1 < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1400));
        continue;
      }
      break;
    } catch (err) {
      if (attempt + 1 < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1400));
        continue;
      }
      if (err instanceof TypeError) {
        throw new ApiError("Could not reach the API server. Please wait a moment and try again.", 503);
      }
      throw err;
    }
  }
  if (!response) {
    throw new ApiError("Network error while reaching API", 503);
  }
  const text = await response.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { detail: text };
    }
  }
  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    if (typeof data.detail === "string") {
      detail = data.detail;
    } else if (Array.isArray(data.detail) && data.detail.length > 0) {
      detail = data.detail
        .map((item) => {
          if (item && typeof item === "object") {
            const rec = item as { loc?: unknown[]; msg?: string };
            const field = Array.isArray(rec.loc) ? rec.loc.filter((p) => p !== "body").join(".") : "";
            return field ? `${field}: ${rec.msg || "invalid"}` : rec.msg || "Validation error";
          }
          return String(item);
        })
        .join("; ");
    }
    throw new ApiError(detail, response.status);
  }
  return data as T;
}
let lastHealthPingAt = 0;
export async function pingHealth(): Promise<boolean> {
  const now = Date.now();
  if (now - lastHealthPingAt < 60000) {
    return true;
  }
  lastHealthPingAt = now;
  try {
    const res = await fetch(apiUrl("/api/health"), {
      method: "GET",
      cache: "no-store",
      keepalive: true,
    });
    return res.ok;
  } catch {
    lastHealthPingAt = 0;
    return false;
  }
}
export async function fetchProfile(token: string): Promise<{ user: UserProfile; latest_resume: { parsed_json: ResumeJSON } | null }> {
  return requestJson("/api/profile", token, { method: "GET" });
}
export async function fetchPublicProfile(username: string): Promise<PublicProfile> {
  return requestJson(`/api/profile/public/${encodeURIComponent(username)}`, null, {
    method: "GET",
  });
}
export async function checkUsernameAvailable(
  token: string,
  username: string
): Promise<{ username: string; available: boolean; reason?: string }> {
  return requestJson(`/api/profile/username-available?username=${encodeURIComponent(username)}`, token, {
    method: "GET",
  });
}
export async function updateProfile(
  token: string,
  payload: {
    full_name: string;
    username?: string;
    phone: string;
    institution: string;
    degree: string;
    graduation_year: number | null;
    preferred_roles: string[];
    experience_level: DifficultyLevel;
    bio: string;
    avatar_url?: string;
    social_links?: SocialLink[];
    onboarding_completed?: boolean;
  }
): Promise<{ user: UserProfile }> {
  return requestJson("/api/profile", token, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}
export async function saveGroqKey(
  token: string,
  apiKey: string
): Promise<{ user: UserProfile }> {
  return requestJson("/api/profile/groq-key", token, {
    method: "PUT",
    body: JSON.stringify({ api_key: apiKey }),
  });
}
export async function revealGroqKey(
  token: string
): Promise<{ api_key: string; preview: string; groq_quota: GroqQuotaInfo }> {
  return requestJson("/api/profile/groq-key/reveal", token, {
    method: "GET",
  });
}
export async function refreshGroqQuota(
  token: string
): Promise<{ user: UserProfile }> {
  return requestJson("/api/profile/groq-key/refresh-quota", token, {
    method: "POST",
  });
}
export async function deleteGroqKey(
  token: string
): Promise<{ user: UserProfile }> {
  return requestJson("/api/profile/groq-key", token, {
    method: "DELETE",
  });
}
export async function normalizeResume(
  token: string,
  rawText: string,
  ocrEngine = "ocria-nano-1"
): Promise<{ resume_profile_id: string; parsed_json: ResumeJSON }> {
  return requestJson("/api/resume/normalize", token, {
    method: "POST",
    body: JSON.stringify({ raw_text: rawText, ocr_engine: ocrEngine }),
  });
}
export async function listInterviews(token: string): Promise<{ interviews: InterviewSession[] }> {
  return requestJson("/api/interviews", token, { method: "GET" });
}
export async function createInterview(
  token: string,
  payload: {
    role: string;
    difficulty: DifficultyLevel;
    interests: string[];
    mode: InterviewMode;
    total_questions: number;
    resume_json: ResumeJSON;
  }
): Promise<InterviewDetailResponse> {
  return requestJson("/api/interviews", token, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function getInterview(token: string, interviewId: string): Promise<InterviewDetailResponse> {
  return requestJson(`/api/interviews/${interviewId}`, token, { method: "GET" });
}
export async function submitTurn(
  token: string,
  interviewId: string,
  payload: {
    answer_transcript: string;
    speech_metrics: SpeechMetrics;
    proctoring_snapshot?: ProctorSnapshot;
  }
): Promise<{
  completed: boolean;
  evaluated_turn: InterviewTurn;
  evaluation: EvaluationResult;
  current_turn: InterviewTurn | null;
  turns: InterviewTurn[];
}> {
  return requestJson(`/api/interviews/${interviewId}/turns`, token, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function sendProctorTelemetry(
  token: string,
  interviewId: string,
  payload: {
    events: ProctorEventItem[];
    snapshot: ProctorSnapshot;
  }
): Promise<{ saved_events: number; proctoring_summary: ProctorSnapshot }> {
  return requestJson(`/api/interviews/${interviewId}/proctor`, token, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function completeInterview(
  token: string,
  interviewId: string
): Promise<{
  interview: InterviewSession;
  final_report: FinalReport;
  verified_report?: VerifiedReportMeta | null;
  turns: InterviewTurn[];
}> {
  return requestJson(`/api/interviews/${interviewId}/complete`, token, {
    method: "POST",
  });
}
export async function verifyPublicReport(code: string): Promise<PublicVerifiedReportResponse> {
  return requestJson(`/api/reports/verify/${encodeURIComponent(code)}`, null, {
    method: "GET",
  });
}
export async function synthesizeSpeech(token: string, text: string): Promise<Blob> {
  const response = await fetch(apiUrl("/api/tts"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ text }),
  });
  if (!response.ok) {
    throw new ApiError(`TTS failed (${response.status})`, response.status);
  }
  return response.blob();
}
export async function setAccountType(
  token: string,
  accountType: AccountType
): Promise<{ user: UserProfile }> {
  return requestJson("/api/profile/account-type", token, {
    method: "PUT",
    body: JSON.stringify({ account_type: accountType }),
  });
}
export async function updateEnterpriseProfile(
  token: string,
  payload: {
    full_name?: string;
    phone?: string;
    company_name: string;
    company_logo_url: string;
    company_website: string;
    company_industry: string;
    company_size: string;
    company_description: string;
    enterprise_onboarding_completed?: boolean;
  }
): Promise<{ user: UserProfile }> {
  return requestJson("/api/enterprise/profile", token, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}
export async function listEnterpriseTemplates(
  token: string
): Promise<{ templates: EnterpriseTemplate[] }> {
  return requestJson("/api/enterprise/templates", token, { method: "GET" });
}
export interface EnterpriseTemplatePayload {
  name: string;
  domain: string;
  role: string;
  difficulty: DifficultyLevel;
  interests: string[];
  total_questions: number;
  max_attempts: number;
  session_prompt: string;
  context_json: SessionContextJSON | null;
  context_file_names: string[];
  evaluate_candidate: boolean;
  notes: string;
}
export async function createEnterpriseTemplate(
  token: string,
  payload: EnterpriseTemplatePayload
): Promise<{ template: EnterpriseTemplate }> {
  return requestJson("/api/enterprise/templates", token, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function updateEnterpriseTemplate(
  token: string,
  templateId: string,
  payload: EnterpriseTemplatePayload
): Promise<{ template: EnterpriseTemplate }> {
  return requestJson(`/api/enterprise/templates/${encodeURIComponent(templateId)}`, token, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}
export async function deleteEnterpriseTemplate(
  token: string,
  templateId: string
): Promise<{ deleted: boolean }> {
  return requestJson(`/api/enterprise/templates/${encodeURIComponent(templateId)}`, token, {
    method: "DELETE",
  });
}
export async function listEnterpriseInvites(
  token: string
): Promise<{ invites: EnterpriseInviteSummary[] }> {
  return requestJson("/api/enterprise/invites", token, { method: "GET" });
}
export async function createEnterpriseInvite(
  token: string,
  payload: {
    candidate_name: string;
    candidate_email: string;
    role: string;
    domain?: string;
    template_id?: string | null;
    difficulty: DifficultyLevel;
    interests: string[];
    total_questions: number;
    scheduled_at_ist: string;
    enforce_schedule: boolean;
    max_attempts: number;
    session_prompt?: string;
    context_json?: SessionContextJSON | null;
    context_file_names?: string[];
    evaluate_candidate?: boolean;
    notes: string;
  }
): Promise<{ invite: EnterpriseInviteSummary }> {
  return requestJson("/api/enterprise/invites", token, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function createEnterpriseInvitesBatch(
  token: string,
  payload: {
    template_id: string;
    candidates: Array<{ candidate_name: string; candidate_email: string }>;
    scheduled_at_ist: string;
    enforce_schedule: boolean;
    notes: string;
  }
): Promise<{ invites: EnterpriseInviteSummary[] }> {
  return requestJson("/api/enterprise/invites/batch", token, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function getEnterpriseInviteDetail(
  token: string,
  inviteId: string
): Promise<EnterpriseInviteDetailResponse> {
  return requestJson(`/api/enterprise/invites/${encodeURIComponent(inviteId)}`, token, {
    method: "GET",
  });
}
export async function fetchPublicInvite(inviteToken: string): Promise<PublicInviteResponse> {
  return requestJson(`/api/public/invites/${encodeURIComponent(inviteToken)}`, null, {
    method: "GET",
  });
}
export async function startPublicInviteAttempt(
  inviteToken: string,
  resumeJson?: ResumeJSON
): Promise<InterviewDetailResponse> {
  return requestJson(`/api/public/invites/${encodeURIComponent(inviteToken)}/start`, null, {
    method: "POST",
    body: JSON.stringify({ resume_json: resumeJson || {} }),
  });
}
export async function submitPublicInviteTurn(
  inviteToken: string,
  interviewId: string,
  payload: {
    answer_transcript: string;
    speech_metrics: SpeechMetrics;
    proctoring_snapshot?: ProctorSnapshot;
  }
): Promise<{
  completed: boolean;
  evaluated_turn: InterviewTurn;
  evaluation: EvaluationResult;
  current_turn: InterviewTurn | null;
  turns: InterviewTurn[];
}> {
  return requestJson(
    `/api/public/invites/${encodeURIComponent(inviteToken)}/attempts/${encodeURIComponent(interviewId)}/turns`,
    null,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}
export async function sendPublicInviteProctor(
  inviteToken: string,
  interviewId: string,
  payload: {
    events: ProctorEventItem[];
    snapshot: ProctorSnapshot;
  }
): Promise<{ saved_events: number; proctoring_summary: ProctorSnapshot }> {
  return requestJson(
    `/api/public/invites/${encodeURIComponent(inviteToken)}/attempts/${encodeURIComponent(interviewId)}/proctor`,
    null,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}
export async function completePublicInviteAttempt(
  inviteToken: string,
  interviewId: string
): Promise<{
  interview: InterviewSession;
  final_report: FinalReport;
  verified_report?: VerifiedReportMeta | null;
  turns: InterviewTurn[];
}> {
  return requestJson(
    `/api/public/invites/${encodeURIComponent(inviteToken)}/attempts/${encodeURIComponent(interviewId)}/complete`,
    null,
    {
      method: "POST",
    }
  );
}
export async function synthesizePublicInviteSpeech(inviteToken: string, text: string): Promise<Blob> {
  const response = await fetch(
    apiUrl(`/api/public/invites/${encodeURIComponent(inviteToken)}/tts`),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text }),
    }
  );
  if (!response.ok) {
    throw new ApiError(`TTS failed (${response.status})`, response.status);
  }
  return response.blob();
}
