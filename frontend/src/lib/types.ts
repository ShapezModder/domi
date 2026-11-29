export type DifficultyLevel = "beginner" | "intermediate" | "advanced";
export type InterviewMode = "coaching" | "exam";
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
export interface SocialLink {
  label: string;
  url: string;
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
export interface EvaluationScores {
  technical_correctness: number;
  conceptual_understanding: number;
  clarity_of_explanation: number;
  completeness: number;
  smoothness_and_confidence: number;
  ethical_correctness: number | null;
  overall_score: number;
}
export interface EvaluationResult {
  scores: EvaluationScores;
  strengths: string[];
  areas_of_improvement: string[];
  delivery_feedback: string;
  ethical_assessment: string | null;
  improved_sample_answer: string;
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
  score: number | null;
  created_at: string;
}
export interface FinalReport {
  overall_score: number;
  dimension_averages: Record<string, number>;
  executive_summary: string;
  top_strengths: string[];
  priority_gaps: string[];
  communication_and_confidence_summary: string;
  ethical_readiness_summary: string;
  preparation_recommendations: string[];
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
