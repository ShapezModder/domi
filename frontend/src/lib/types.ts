export type DifficultyLevel = "beginner" | "intermediate" | "advanced";
export type InterviewMode = "coaching" | "exam";
export type AccountType = "candidate" | "enterprise";
export type QuestionPillar = "resume" | "domain" | "teamwork" | "situational_ethics";
export const ROLES = [
  "Frontend Developer",
  "Backend Developer",
  "Full Stack Developer",
  "Data / ML Engineer",
  "DevOps / Cloud Engineer",
  "Mobile Developer",
  "Software Engineer (General)",
] as const;
export const SUGGESTED_INTERESTS = [
  "Web Performance",
  "Distributed Systems",
  "System Design",
  "Databases & SQL",
  "Cloud & Containers",
  "Applied AI / LLMs",
  "API Security",
  "Accessibility",
] as const;
export const ENTERPRISE_DOMAINS = [
  "Software Engineering",
  "Frontend & UI Engineering",
  "Backend & Distributed Systems",
  "AI & Machine Learning",
  "Data Science & Analytics",
  "Cloud & DevOps",
  "Cybersecurity",
  "Product & System Design",
  "Marketing & Growth",
  "Finance & FinTech",
  "Healthcare & Biotech",
  "Operations & Supply Chain",
] as const;
export interface ContextSection {
  heading: string;
  content: string;
  key_points: string[];
}
export interface SessionContextJSON {
  title: string;
  source_files: string[];
  summary: string;
  sections: ContextSection[];
  key_terms: string[];
  raw_excerpt: string;
}
export interface EnterpriseTemplate {
  id: string;
  enterprise_user_id: string;
  name: string;
  domain: string;
  role: string;
  difficulty: DifficultyLevel;
  interests: string[];
  total_questions: number;
  max_attempts: number;
  session_prompt: string;
  context_json: SessionContextJSON | Record<string, never>;
  context_file_names: string[];
  evaluate_candidate: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}
export interface SocialLink {
  label: string;
  url: string;
}
export interface GroqQuotaInfo {
  total_requests?: number;
  total_prompt_tokens?: number;
  total_completion_tokens?: number;
  total_tokens?: number;
  requests_limit?: number | null;
  requests_remaining?: number | null;
  requests_used?: number | null;
  requests_used_pct?: number | null;
  requests_reset?: string;
  tokens_limit?: number | null;
  tokens_remaining?: number | null;
  tokens_used?: number | null;
  tokens_used_pct?: number | null;
  tokens_reset?: string;
  last_model?: string;
  updated_at?: string;
}
export interface UserProfile {
  id: string;
  firebase_uid: string;
  email: string;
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
  onboarding_completed: boolean;
  has_groq_key?: boolean;
  groq_key_preview?: string;
  groq_key_added_at?: string | null;
  groq_quota?: GroqQuotaInfo;
  completed_interviews_count?: number;
  free_interview_used?: boolean;
  account_type?: AccountType;
  company_name?: string;
  company_logo_url?: string;
  company_website?: string;
  company_industry?: string;
  company_size?: string;
  company_description?: string;
  enterprise_onboarding_completed?: boolean;
}
export interface PublicProfile {
  username: string;
  full_name: string;
  avatar_url: string;
  bio: string;
  institution: string;
  degree: string;
  graduation_year: number | null;
  preferred_roles: string[];
  experience_level: DifficultyLevel;
  social_links: SocialLink[];
  completed_interviews_count: number;
  best_score: number | null;
}
export interface ResumeProject {
  name: string;
  tech: string[];
  highlights: string;
}
export interface ResumeExperience {
  role: string;
  org: string;
  highlights: string;
}
export interface ResumeJSON {
  summary: string;
  skills: string[];
  projects: ResumeProject[];
  experience: ResumeExperience[];
  interests_and_hobbies: string[];
  education: string;
}
export interface SpeechMetrics {
  duration_seconds: number;
  speaking_seconds: number;
  word_count: number;
  words_per_minute: number;
  short_pauses_800ms_to_2000ms: number;
  long_pauses_over_2000ms: number;
  filler_word_count: number;
  filler_words_detected: string[];
  stutter_or_repetition_count: number;
  stutter_examples: string[];
  volume_stability_score: number;
  input_mode: "voice" | "text";
}
export type ProctorEventType =
  | "look_away"
  | "head_turn"
  | "device_detected"
  | "multiple_faces"
  | "no_face"
  | "tab_switch"
  | "clipboard_paste"
  | "fullscreen_exit"
  | "screen_overlay";
export type ProctorSeverity = "low" | "medium" | "high";
export interface OpenFaceFrameMetrics {
  pose_Rx: number;
  pose_Ry: number;
  pose_Rz: number;
  gaze_angle_x: number;
  gaze_angle_y: number;
  confidence: number;
  face_count: number;
  detected_label?: string;
}
export interface ProctorEventItem {
  turn_index: number;
  event_type: ProctorEventType;
  severity: ProctorSeverity;
  confidence: number;
  detail: string;
  metrics: OpenFaceFrameMetrics;
  snapshot_data_url?: string;
  snapshot_url?: string | null;
  occurred_at?: string;
}
export interface ProctorSnapshot {
  frames_analyzed: number;
  on_screen_frames: number;
  look_away_events: number;
  head_turn_events: number;
  device_detections: number;
  multi_face_events: number;
  no_face_events: number;
  tab_switches: number;
  clipboard_pastes: number;
  fullscreen_exits: number;
  overlay_events: number;
  strike_count: number;
  caught_cheating: boolean;
  violation_reason: string;
  max_yaw_deg: number;
  max_pitch_deg: number;
  detected_devices: string[];
}
export interface ResponseAuthenticity {
  human_likelihood: number;
  ai_likelihood: number;
  classification: "human" | "mixed" | "likely_ai";
  plagiarism_score: number;
  matched_source?: string | null;
  flagged_reasons: string[];
}
export interface IntegrityTimelineEvent {
  turn_index: number;
  event_type: string;
  severity: string;
  detail: string;
  occurred_at: string;
  snapshot_url?: string | null;
}
export interface ProctorCaptureItem {
  turn_index: number;
  event_type: string;
  detail: string;
  image_url: string;
  occurred_at: string;
}
export interface IntegrityReportSummary {
  integrity_score: number;
  status: "clean" | "attention_needed" | "flagged";
  tracking_engine: string;
  eye_contact_percent: number;
  look_away_count: number;
  head_turn_count: number;
  device_detections: number;
  detected_devices: string[];
  multiple_faces_count: number;
  no_face_count: number;
  tab_switches: number;
  clipboard_pastes: number;
  fullscreen_exits: number;
  overlay_events: number;
  strike_count: number;
  caught_cheating: boolean;
  termination_banner?: string | null;
  human_authenticity_percent: number;
  ai_response_classification: "human" | "mixed" | "likely_ai";
  plagiarism_score: number;
  flagged_findings: string[];
  timeline_events: IntegrityTimelineEvent[];
  captures?: ProctorCaptureItem[];
}
export interface EvaluationScores {
  technical_correctness?: number | null;
  conceptual_understanding?: number | null;
  clarity_of_explanation?: number | null;
  completeness?: number | null;
  smoothness_and_confidence?: number | null;
  ethical_correctness?: number | null;
  overall_score?: number | null;
}
export interface EvaluationResult {
  evaluation_enabled?: boolean;
  scores?: EvaluationScores | null;
  strengths: string[];
  areas_of_improvement: string[];
  delivery_feedback: string;
  ethical_assessment: string | null;
  improved_sample_answer: string;
  authenticity?: ResponseAuthenticity | null;
}
export interface InterviewTurn {
  id: string;
  interview_id: string;
  turn_index: number;
  pillar: QuestionPillar;
  difficulty: DifficultyLevel;
  focus_topic: string;
  question_text: string;
  answer_transcript: string | null;
  speech_metrics: SpeechMetrics | null;
  evaluation: EvaluationResult | null;
  authenticity?: ResponseAuthenticity | null;
  proctoring_snapshot?: ProctorSnapshot | null;
  score: number | null;
  created_at: string;
}
export interface FinalReport {
  evaluation_enabled?: boolean;
  overall_score: number | null;
  dimension_averages: Record<string, number>;
  executive_summary: string;
  top_strengths: string[];
  priority_gaps: string[];
  communication_and_confidence_summary: string;
  ethical_readiness_summary: string;
  preparation_recommendations: string[];
  integrity?: IntegrityReportSummary | null;
}
export interface InterviewSession {
  id: string;
  role: string;
  difficulty: DifficultyLevel;
  interests: string[];
  mode: InterviewMode;
  total_questions: number;
  status: "in_progress" | "completed" | "abandoned";
  resume_snapshot?: ResumeJSON;
  final_report: FinalReport | null;
  proctoring_summary?: ProctorSnapshot | null;
  overall_score: number | null;
  started_at: string;
  completed_at: string | null;
}
export interface VerifiedReportMeta {
  id: string;
  verification_code: string;
  interview_id: string;
  candidate_name: string;
  role: string;
  difficulty: string;
  questions_answered: number;
  overall_score: number;
  issued_at: string;
  signature: string;
}
export interface PublicVerifiedReportResponse {
  verified: boolean;
  verification_code: string;
  candidate_name: string;
  role: string;
  difficulty: string;
  questions_answered: number;
  overall_score: number;
  issued_at: string;
  signature: string;
  report: FinalReport;
  turns?: InterviewTurn[];
}
export interface InterviewDetailResponse {
  interview: InterviewSession;
  current_turn: InterviewTurn | null;
  turns: InterviewTurn[];
  verified_report?: VerifiedReportMeta | null;
}
export interface EnterpriseCompanyInfo {
  company_name: string;
  company_logo_url: string;
  company_industry: string;
  company_website: string;
}
export interface EnterpriseAttemptDetail {
  attempt_number: number;
  interview_id: string;
  status?: "in_progress" | "completed" | "abandoned";
  started_at: string;
  started_at_ist: string;
  completed_at: string | null;
  completed_at_ist: string;
  overall_score: number | null;
  questions_answered: number;
  final_report: FinalReport | null;
  verified_report: VerifiedReportMeta | null;
  captures?: ProctorCaptureItem[];
  turns: InterviewTurn[];
}
export interface EnterpriseInviteSummary {
  id: string;
  invite_token: string;
  template_id?: string | null;
  candidate_name: string;
  candidate_email: string;
  role: string;
  domain?: string;
  difficulty: DifficultyLevel;
  interests: string[];
  total_questions: number;
  scheduled_at: string;
  scheduled_at_ist_label: string;
  enforce_schedule: boolean;
  max_attempts: number;
  attempts_used: number;
  attempts_remaining: number;
  has_in_progress: boolean;
  latest_score: number | null;
  latest_started_at: string | null;
  latest_completed_at: string | null;
  latest_started_at_ist: string;
  latest_completed_at_ist: string;
  captures_count: number;
  session_prompt?: string;
  context_json?: SessionContextJSON | Record<string, never>;
  context_file_names?: string[];
  evaluate_candidate?: boolean;
  notes: string;
  created_at: string;
  attempts?: EnterpriseAttemptDetail[];
}
export interface EnterpriseInviteDetailResponse {
  invite: EnterpriseInviteSummary;
  company: EnterpriseCompanyInfo;
}
export interface PublicInviteResponse {
  company: EnterpriseCompanyInfo;
  invite: {
    id: string;
    invite_token: string;
    candidate_name: string;
    candidate_email: string;
    role: string;
    domain?: string;
    difficulty: DifficultyLevel;
    interests: string[];
    total_questions: number;
    scheduled_at: string;
    scheduled_at_ist_label: string;
    enforce_schedule: boolean;
    max_attempts: number;
    evaluate_candidate?: boolean;
    has_custom_context?: boolean;
    notes: string;
  };
  attempts_used: number;
  attempts_remaining: number;
  org_ready: boolean;
  schedule_locked: boolean;
  can_attempt: boolean;
  in_progress_attempt: {
    interview: InterviewSession;
    current_turn: InterviewTurn | null;
    turns: InterviewTurn[];
  } | null;
  completed_attempts: EnterpriseAttemptDetail[];
}
