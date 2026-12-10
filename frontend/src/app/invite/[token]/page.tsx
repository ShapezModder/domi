"use client";
import Image from "next/image";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import { CameraMicRecorder } from "@/components/CameraMicRecorder";
import { IntegrityAuditCard } from "@/components/IntegrityAuditCard";
import { DashboardSkeleton } from "@/components/PageSkeleton";
import { PreInterviewGate } from "@/components/PreInterviewGate";
import { PrintableReportSheet } from "@/components/PrintableReportSheet";
import {
  completePublicInviteAttempt,
  fetchPublicInvite,
  sendPublicInviteProctor,
  startPublicInviteAttempt,
  submitPublicInviteTurn,
} from "@/lib/api";
import { sanitizeExecutiveSummary } from "@/lib/integrityDisplay";
import { parseResumeWithOcr } from "@/lib/ocrClient";
import { EMPTY_RESUME, heuristicParseResumeText } from "@/lib/resumeParser";
import { speakMayaTurn, stopMayaSpeaking, stripVoiceTags } from "@/lib/ttsClient";
import type {
  InterviewSession,
  InterviewTurn,
  ProctorEventItem,
  ProctorSnapshot,
  PublicInviteResponse,
  ResumeJSON,
  SpeechMetrics,
} from "@/lib/types";
const PILLAR_LABELS: Record<string, string> = {
  resume: "Resume deep dive",
  domain: "Technical & domain",
  teamwork: "Collaboration & reflection",
  situational_ethics: "Ethical dilemma",
};
const DIMENSION_NAMES: Record<string, string> = {
  technical_correctness: "Technical correctness",
  conceptual_understanding: "Conceptual understanding",
  clarity_of_explanation: "Clarity of explanation",
  completeness: "Completeness",
  smoothness_and_confidence: "Smoothness & confidence",
  ethical_correctness: "Ethical alignment",
};
function isSubstantialResume(resume: ResumeJSON): boolean {
  return Boolean(
    resume.skills.length > 0 ||
      resume.projects.length > 0 ||
      resume.experience.length > 0 ||
      resume.interests_and_hobbies.length > 0 ||
      resume.summary.trim().length >= 20 ||
      resume.education.trim().length >= 10
  );
}
export default function CandidateInvitePage() {
  const params = useParams<{ token: string }>();
  const inviteToken = params.token;
  const [data, setData] = useState<PublicInviteResponse | null>(null);
  const [stage, setStage] = useState<"landing" | "gate" | "room">("landing");
  const [activeInterview, setActiveInterview] = useState<InterviewSession | null>(null);
  const [currentTurn, setCurrentTurn] = useState<InterviewTurn | null>(null);
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [strikeCount, setStrikeCount] = useState(0);
  const [interviewerSpeaking, setInterviewerSpeaking] = useState(false);
  const [interviewerPhase, setInterviewerPhase] = useState<"idle" | "preparing_voice" | "speaking">("idle");
  const [voiceReadout, setVoiceReadout] = useState(true);
  const [finishing, setFinishing] = useState(false);
  const [startingAttempt, setStartingAttempt] = useState(false);
  const [selectedReportIdx, setSelectedReportIdx] = useState(0);
  const [resumeJson, setResumeJson] = useState<ResumeJSON>(EMPTY_RESUME);
  const [resumeFileName, setResumeFileName] = useState("");
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeError, setResumeError] = useState("");
  const [origin, setOrigin] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);
  const reloadInvite = useCallback(async () => {
    if (!inviteToken) return;
    const res = await fetchPublicInvite(inviteToken);
    setData(res);
    if (res.completed_attempts.length > 0) {
      setSelectedReportIdx(res.completed_attempts.length - 1);
    }
  }, [inviteToken]);
  useEffect(() => {
    if (!inviteToken) return;
    let active = true;
    (async () => {
      try {
        const res = await fetchPublicInvite(inviteToken);
        if (!active) return;
        setData(res);
        if (res.completed_attempts.length > 0) {
          setSelectedReportIdx(res.completed_attempts.length - 1);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load interview invitation");
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [inviteToken]);
  useEffect(() => {
    if (stage !== "room" || !voiceReadout || !currentTurn) {
      stopMayaSpeaking();
      setInterviewerPhase("idle");
      setInterviewerSpeaking(false);
      return;
    }
    let cancelled = false;
    speakMayaTurn(
      currentTurn.question_text,
      null,
      () => {
        if (!cancelled) {
          setInterviewerPhase("speaking");
          setInterviewerSpeaking(true);
        }
      },
      () => {
        if (!cancelled) {
          setInterviewerPhase("idle");
          setInterviewerSpeaking(false);
        }
      },
      () => {
        if (!cancelled) {
          setInterviewerPhase("preparing_voice");
          setInterviewerSpeaking(true);
        }
      },
      inviteToken
    );
    return () => {
      cancelled = true;
      stopMayaSpeaking();
      setInterviewerPhase("idle");
      setInterviewerSpeaking(false);
    };
  }, [stage, currentTurn, voiceReadout, inviteToken]);
  const handleResumeUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResumeError("");
    if (file.size > 5 * 1024 * 1024) {
      setResumeError("Resume file must be smaller than 5 MB.");
      return;
    }
    setResumeFileName(file.name);
    setResumeBusy(true);
    try {
      const extractedText =
        file.type === "text/plain" || file.name.toLowerCase().endsWith(".txt")
          ? (await file.text()).trim()
          : await parseResumeWithOcr(await file.arrayBuffer());
      if (extractedText.length < 30) {
        setResumeJson(EMPTY_RESUME);
        setResumeFileName("");
        setResumeError("Could not read enough text from that file. Please upload a valid PDF or TXT resume.");
        return;
      }
      const parsed = heuristicParseResumeText(extractedText);
      if (!isSubstantialResume(parsed)) {
        setResumeJson(EMPTY_RESUME);
        setResumeFileName("");
        setResumeError("That document does not look like a resume. Please upload your complete resume.");
        return;
      }
      setResumeJson(parsed);
      setResumeError("");
    } catch {
      setResumeJson(EMPTY_RESUME);
      setResumeFileName("");
      setResumeError("Could not process this resume file. Try a clear text-based PDF or TXT.");
    } finally {
      setResumeBusy(false);
    }
  };
  const handleGateEntered = async () => {
    setError("");
    setStartingAttempt(true);
    try {
      const started = await startPublicInviteAttempt(inviteToken, resumeJson);
      setActiveInterview(started.interview);
      setTurns(started.turns);
      setCurrentTurn(started.current_turn);
      setStrikeCount(started.interview.proctoring_summary?.strike_count || 0);
      setStage("room");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start interview attempt");
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      setStage("landing");
    } finally {
      setStartingAttempt(false);
    }
  };
  const handleFinalize = async (interviewIdOverride?: string) => {
    const targetId = interviewIdOverride || activeInterview?.id;
    if (!targetId) return;
    setFinishing(true);
    setError("");
    try {
      await completePublicInviteAttempt(inviteToken, targetId);
      stopMayaSpeaking();
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      await reloadInvite();
      setActiveInterview(null);
      setCurrentTurn(null);
      setTurns([]);
      setStage("landing");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate final report");
    } finally {
      setFinishing(false);
    }
  };
  const handleProctorBatch = useCallback(
    async (events: ProctorEventItem[], snapshot: ProctorSnapshot) => {
      if (!activeInterview?.id) return;
      try {
        await sendPublicInviteProctor(inviteToken, activeInterview.id, { events, snapshot });
      } catch {
      }
    },
    [inviteToken, activeInterview?.id]
  );
  const handleAnswerSubmit = async (
    transcript: string,
    metrics: SpeechMetrics,
    proctorSnapshot: ProctorSnapshot
  ) => {
    if (!activeInterview?.id) return;
    const res = await submitPublicInviteTurn(inviteToken, activeInterview.id, {
      answer_transcript: transcript,
      speech_metrics: metrics,
      proctoring_snapshot: proctorSnapshot,
    });
    setTurns(res.turns);
    if (res.completed) {
      setCurrentTurn(null);
      await handleFinalize(activeInterview.id);
      return;
    }
    setCurrentTurn(res.current_turn);
  };
  if (busy) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <DashboardSkeleton />
      </div>
    );
  }
  if (error && !data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-status-fail">
          {error}
        </div>
      </div>
    );
  }
  if (!data) return null;
  const { company, invite, attempts_used, attempts_remaining, org_ready, schedule_locked, can_attempt, in_progress_attempt, completed_attempts } = data;
  const activeReport = completed_attempts[selectedReportIdx] || completed_attempts[0] || null;
  const verifyUrl =
    activeReport?.verified_report && origin
      ? `${origin}/verify/${activeReport.verified_report.verification_code}`
      : "";
  if (stage === "gate") {
    return (
      <div className="min-h-screen bg-canvas px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-4xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-5 py-3">
            <div className="flex items-center gap-3">
              <Image src="/domi-logo.webp" alt="domi AI interview assistant logo" width={96} height={30} className="h-5 w-auto object-contain" />
              <span className="text-xs text-ink-muted">×</span>
              <div className="flex items-center gap-2">
                {company.company_logo_url && (
                  <Image
                    src={company.company_logo_url}
                    alt={company.company_name}
                    width={96}
                    height={32}
                    unoptimized
                    className="h-6 w-auto max-w-[110px] object-contain"
                  />
                )}
                <span className="text-xs font-semibold text-ink-primary">{company.company_name}</span>
              </div>
            </div>
            <span className="font-mono text-xs text-ink-secondary">
              {startingAttempt ? "Initializing session..." : `${invite.candidate_name} · ${invite.role}`}
            </span>
          </div>
          <PreInterviewGate
            role={invite.role}
            difficulty={invite.difficulty}
            totalQuestions={invite.total_questions}
            onEnterRoom={handleGateEntered}
            onLeave={() => setStage("landing")}
            leaveLabel="Back to instructions"
          />
        </div>
      </div>
    );
  }
  if (stage === "room" && activeInterview) {
    const activeQuestionNumber = currentTurn ? currentTurn.turn_index + 1 : turns.length;
    const answeredCount = turns.filter((t) => Boolean(t.evaluation)).length;
    return (
      <div className="min-h-screen bg-canvas px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5">
                <Image src="/domi-logo.webp" alt="domi AI interview assistant logo" width={88} height={28} className="h-4 w-auto object-contain" />
                <span className="text-[11px] text-ink-muted">×</span>
                {company.company_logo_url && (
                  <Image
                    src={company.company_logo_url}
                    alt={company.company_name}
                    width={64}
                    height={24}
                    unoptimized
                    className="h-4 w-auto object-contain"
                  />
                )}
                <span className="text-xs font-semibold text-ink-primary">{company.company_name}</span>
              </div>
              <div>
                <p className="font-mono text-xs text-ink-muted">
                  Turn {activeQuestionNumber} of {invite.total_questions} · {invite.role}
                </p>
                <h1 className="text-lg font-semibold tracking-tight text-ink-primary">
                  {invite.candidate_name} · Live Interview
                </h1>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setVoiceReadout((prev) => !prev)}
                className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink-primary"
              >
                {voiceReadout ? "Interviewer voice: On" : "Interviewer voice: Off"}
              </button>
              <button
                type="button"
                disabled={answeredCount === 0 || finishing}
                onClick={() => handleFinalize()}
                className="rounded-lg border border-accent bg-accent-tint px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                {finishing ? "Generating report..." : `Finish & submit (${answeredCount})`}
              </button>
            </div>
          </div>
          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-status-fail">
              {error}
            </div>
          )}
          {finishing || !currentTurn ? (
            <div className="rounded-xl border border-line bg-surface p-8 text-center">
              <p className="text-base font-medium text-ink-primary">Finalizing your interview report</p>
              <p className="mt-1 text-sm text-ink-secondary">
                Evaluating your responses and preparing your downloadable scorecard. Please wait...
              </p>
              {!finishing && (
                <button
                  type="button"
                  onClick={() => handleFinalize()}
                  className="mt-4 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white hover:bg-accent-hover"
                >
                  Generate &amp; view report
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <section className="rounded-xl border border-line bg-surface p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-accent-tint px-2.5 py-1 text-xs font-medium text-accent">
                      {PILLAR_LABELS[currentTurn.pillar] || currentTurn.pillar}
                    </span>
                    <span className="text-xs text-ink-muted">{currentTurn.focus_topic}</span>
                  </div>
                  <p className="mt-4 text-lg font-medium leading-relaxed text-ink-primary">
                    {stripVoiceTags(currentTurn.question_text)}
                  </p>
                </section>
                <div className="rounded-xl border border-line bg-inset/60 p-4 text-xs leading-relaxed text-ink-secondary">
                  Look calmly into the screen while answering. After you finish speaking, transcription and AI evaluation run silently in the background. Wait for the status banner before speaking again.
                </div>
              </div>
              <div className="lg:col-span-7">
                <CameraMicRecorder
                  disabled={!currentTurn || finishing}
                  proctorPaused={finishing}
                  initialStrikes={strikeCount}
                  interviewerSpeaking={interviewerSpeaking}
                  interviewerPhase={interviewerPhase}
                  turnKey={currentTurn.id}
                  turnIndex={currentTurn.turn_index}
                  onProctorBatch={handleProctorBatch}
                  onViolationState={(st) => setStrikeCount(st.strikeCount)}
                  onSubmitAnswer={handleAnswerSubmit}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
  return (
    <>
      {activeReport?.final_report && activeReport?.verified_report && (
        <PrintableReportSheet
          candidateName={invite.candidate_name}
          role={invite.role}
          difficulty={invite.difficulty}
          questionsAnswered={activeReport.questions_answered}
          issuedAt={activeReport.verified_report.issued_at}
          verificationCode={activeReport.verified_report.verification_code}
          signature={activeReport.verified_report.signature}
          verifyUrl={verifyUrl}
          report={activeReport.final_report}
          turns={activeReport.turns}
          companyName={company.company_name}
          companyLogoUrl={company.company_logo_url}
        />
      )}
      <div className="min-h-screen bg-canvas px-4 py-8 sm:px-6 print:hidden">
        <div className="mx-auto max-w-5xl space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-3.5">
              <Image
                src="/domi-logo.webp"
                alt="domi AI interview assistant logo"
                width={110}
                height={36}
                priority
                className="h-6 w-auto object-contain"
              />
              <span className="text-sm font-semibold text-ink-muted">×</span>
              <div className="flex items-center gap-2.5">
                {company.company_logo_url ? (
                  <Image
                    src={company.company_logo_url}
                    alt={company.company_name}
                    width={140}
                    height={40}
                    unoptimized
                    className="h-8 w-auto max-w-[140px] object-contain"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-tint font-mono text-xs font-bold text-accent">
                    {company.company_name.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div>
                  <p className="text-sm font-semibold text-ink-primary">{company.company_name}</p>
                  {company.company_industry && (
                    <p className="text-[11px] text-ink-muted">{company.company_industry}</p>
                  )}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-line bg-inset px-3 py-1 font-mono text-[11px] font-medium text-ink-secondary">
                No sign-in required
              </span>
              <span
                className={`rounded-full px-3 py-1 font-mono text-[11px] font-semibold ${
                  attempts_remaining > 0
                    ? "border border-emerald-200 bg-emerald-50 text-status-pass"
                    : "border border-line bg-inset text-ink-primary"
                }`}
              >
                {attempts_remaining > 0
                  ? `${attempts_remaining} of ${invite.max_attempts} attempt${invite.max_attempts > 1 ? "s" : ""} remaining`
                  : `All ${invite.max_attempts} attempt${invite.max_attempts > 1 ? "s" : ""} completed`}
              </span>
            </div>
          </header>
          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-status-fail">
              {error}
            </div>
          )}
          {attempts_remaining === 0 && !in_progress_attempt ? (
            <section className="rounded-2xl border border-line bg-surface p-6">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-status-pass">
                Interview Completed
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">
                Thank you, {invite.candidate_name}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                You have used all {invite.max_attempts} allowed attempt{invite.max_attempts > 1 ? "s" : ""} for this {invite.role} assessment invited by {company.company_name}. New attempts cannot be started from this link. Review and download your report{completed_attempts.length > 1 ? "s" : ""} below.
              </p>
            </section>
          ) : (
            <section className="fy-card p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
                <div>
                  <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
                    Invited Assessment · {invite.role}
                  </p>
                  <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
                    Hello {invite.candidate_name}, read carefully before starting
                  </h1>
                  <p className="mt-1 text-sm text-ink-secondary">
                    <span className="capitalize">{invite.difficulty}</span> level · {invite.total_questions} questions · Scheduled: {invite.scheduled_at_ist_label}
                  </p>
                  {invite.notes && (
                    <p className="mt-2 rounded-xl border border-line bg-inset/60 px-3.5 py-2 text-xs text-ink-primary">
                      Hiring Team Note: {invite.notes}
                    </p>
                  )}
                </div>
                <div className="rounded-2xl border border-line bg-accent-tint px-5 py-3 text-center">
                  <p className="text-[11px] font-medium text-ink-secondary">Attempts Allowed</p>
                  <p className="mt-0.5 font-mono text-2xl font-semibold text-accent">
                    {in_progress_attempt
                      ? `Resume #${attempts_used + 1}`
                      : `${attempts_remaining} of ${invite.max_attempts} left`}
                  </p>
                </div>
              </div>
              {attempts_used === 1 && invite.max_attempts === 2 && !in_progress_attempt && (
                <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/75 p-4 text-xs leading-relaxed text-amber-950">
                  Your first attempt report is shown below. You still have <strong>1 remaining attempt</strong> if you choose to retake this interview.
                </div>
              )}
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-line bg-inset/50 p-4">
                  <p className="font-mono text-xs font-semibold text-accent">01 · Look into the screen calmly</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                    Keep your face centered on camera and stay on this fullscreen tab without external phones, notes, or overlays. Vision landmarks remain visible without interrupting you with on-screen warnings.
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-inset/50 p-4">
                  <p className="font-mono text-xs font-semibold text-accent">02 · Allow processing time after speaking</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                    After each spoken answer, it takes a few seconds to transcribe your speech, send it to the AI interviewer, and generate the next question voice. Watch the status indicator before speaking again.
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-inset/50 p-4">
                  <p className="font-mono text-xs font-semibold text-accent">03 · Hardware check runs first</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                    Clicking Attempt opens an instant camera, facial landmark, microphone, and display check with zero account sign-in needed.
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-inset/50 p-4">
                  <p className="font-mono text-xs font-semibold text-accent">04 · Attempt &amp; report rules</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                    You have {invite.max_attempts} total attempt{invite.max_attempts > 1 ? "s" : ""} on this link. Once finished, your complete report is immediately available to download as PDF and shared with {company.company_name}.
                  </p>
                </div>
              </div>
              {!in_progress_attempt && (
                <div
                  className={`mt-5 rounded-xl border p-4 ${
                    isSubstantialResume(resumeJson)
                      ? "border-emerald-200 bg-emerald-50/45"
                      : invite.has_custom_context || invite.evaluate_candidate === false
                        ? "border-line bg-inset/40"
                        : "border-dashed border-amber-300 bg-amber-50/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold text-ink-primary">
                          {invite.has_custom_context || invite.evaluate_candidate === false
                            ? "Upload your resume (optional)"
                            : "Upload your resume *"}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                            isSubstantialResume(resumeJson)
                              ? "bg-emerald-100 text-status-pass"
                              : invite.has_custom_context || invite.evaluate_candidate === false
                                ? "bg-inset text-ink-secondary"
                                : "bg-amber-100 text-status-warn"
                          }`}
                        >
                          {isSubstantialResume(resumeJson)
                            ? "Uploaded"
                            : invite.has_custom_context || invite.evaluate_candidate === false
                              ? "Optional"
                              : "Mandatory"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-ink-secondary">
                        {resumeBusy
                          ? `Scanning ${resumeFileName} in your browser. Please wait...`
                          : resumeFileName && isSubstantialResume(resumeJson)
                            ? `Ready: ${resumeFileName} (parsed in browser)`
                            : "PDF or TXT required before starting. Parsed locally in your browser."}
                      </p>
                    </div>
                    <label className="cursor-pointer rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:border-accent hover:text-accent">
                      <span>
                        {resumeBusy
                          ? "Scanning..."
                          : isSubstantialResume(resumeJson)
                            ? "Replace Resume"
                            : "Upload Resume (PDF/TXT)"}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.txt,application/pdf,text/plain"
                        onChange={handleResumeUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  {resumeError && (
                    <p role="alert" className="mt-2 text-xs font-medium text-status-fail">
                      {resumeError}
                    </p>
                  )}
                </div>
              )}
              {!org_ready && (
                <p role="alert" className="mt-4 text-xs font-medium text-status-fail">
                  This organization has not enabled its AI evaluation key yet. Please contact {company.company_name}.
                </p>
              )}
              {schedule_locked && (
                <p role="status" className="mt-4 text-xs font-medium text-status-warn">
                  This scheduled interview opens around {invite.scheduled_at_ist_label}. Please revisit at your scheduled slot.
                </p>
              )}
              <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-5">
                <button
                  type="button"
                  disabled={
                    !can_attempt ||
                    resumeBusy ||
                    (!in_progress_attempt &&
                      !invite.has_custom_context &&
                      invite.evaluate_candidate !== false &&
                      !isSubstantialResume(resumeJson))
                  }
                  onClick={() => setStage("gate")}
                  className="fy-primary inline-flex h-11 items-center justify-center rounded-full px-7 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {in_progress_attempt
                    ? "Run Check & Resume Attempt"
                    : !invite.has_custom_context &&
                        invite.evaluate_candidate !== false &&
                        !isSubstantialResume(resumeJson)
                      ? "Upload Resume Above to Continue"
                      : attempts_used > 0
                        ? `Run Environment Check & Start Attempt #${attempts_used + 1}`
                        : "Start Environment Check & Attempt"}
                </button>
              </div>
            </section>
          )}
          {completed_attempts.length > 0 && activeReport?.final_report && (
            <section className="space-y-6 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-5">
                <div>
                  <h2 className="text-lg font-semibold text-ink-primary">
                    Your Completed Assessment Report{completed_attempts.length > 1 ? "s" : ""}
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-ink-muted">
                    Attempt #{activeReport.attempt_number} · Completed {activeReport.completed_at_ist}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {completed_attempts.length > 1 &&
                    completed_attempts.map((att, idx) => (
                      <button
                        key={att.interview_id}
                        type="button"
                        onClick={() => setSelectedReportIdx(idx)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                          idx === selectedReportIdx
                            ? "bg-accent text-white"
                            : "border border-line bg-inset text-ink-secondary hover:text-ink-primary"
                        }`}
                      >
                        Attempt #{att.attempt_number}{" "}
                        {att.overall_score !== null && att.overall_score !== undefined
                          ? `(${att.overall_score.toFixed(1)}/10)`
                          : "(No Eval)"}
                      </button>
                    ))}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-full bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
                  >
                    Download / Print Report PDF
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-6">
                <div className="max-w-2xl">
                  <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                    Attempt #{activeReport.attempt_number} ·{" "}
                    {activeReport.final_report.evaluation_enabled === false
                      ? "Session overview (No Evaluation)"
                      : "Overall readiness score"}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {sanitizeExecutiveSummary(activeReport.final_report.executive_summary)}
                  </p>
                </div>
                {activeReport.final_report.evaluation_enabled !== false &&
                  activeReport.final_report.overall_score !== null && (
                    <div className="rounded-xl border border-line bg-accent-tint px-6 py-4 text-center">
                      <div className="font-mono text-3xl font-semibold tabular-nums text-accent">
                        {activeReport.final_report.overall_score.toFixed(1)}
                      </div>
                      <div className="text-xs font-medium text-ink-secondary">out of 10</div>
                    </div>
                  )}
              </div>
              {activeReport.final_report.evaluation_enabled !== false && (
                <>
                  <section className="rounded-xl border border-line bg-surface p-6">
                    <h3 className="text-base font-semibold text-ink-primary">Dimension breakdown</h3>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {Object.entries(activeReport.final_report.dimension_averages).map(([key, val]) => (
                        <div key={key} className="rounded-lg border border-line bg-canvas p-4">
                          <div className="flex items-center justify-between text-xs text-ink-secondary">
                            <span>{DIMENSION_NAMES[key] || key}</span>
                            <span className="font-mono font-semibold text-ink-primary">
                              {Number(val).toFixed(1)} / 10
                            </span>
                          </div>
                          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-inset">
                            <div
                              className="h-full rounded-full bg-accent"
                              style={{ width: `${Math.min(100, Math.max(0, Number(val) * 10))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                  <div className="grid gap-4 md:grid-cols-2">
                    <section className="rounded-xl border border-line bg-surface p-6">
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-status-pass">Top strengths</h3>
                      <ul className="mt-3 space-y-2 text-sm text-ink-primary">
                        {activeReport.final_report.top_strengths.map((item, idx) => (
                          <li key={idx}>• {item}</li>
                        ))}
                      </ul>
                    </section>
                    <section className="rounded-xl border border-line bg-surface p-6">
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-status-warn">Priority gaps</h3>
                      <ul className="mt-3 space-y-2 text-sm text-ink-primary">
                        {activeReport.final_report.priority_gaps.map((item, idx) => (
                          <li key={idx}>• {item}</li>
                        ))}
                      </ul>
                    </section>
                  </div>
                </>
              )}
              {activeReport.final_report.evaluation_enabled === false && activeReport.turns.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-base font-semibold text-ink-primary">
                    Questions, Your Answers &amp; Suggested Answers
                  </h3>
                  {activeReport.turns
                    .filter((t) => Boolean(t.answer_transcript))
                    .map((t) => (
                      <article key={t.id} className="rounded-xl border border-line bg-surface p-5 space-y-2.5">
                        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                          Question {t.turn_index + 1} · {t.focus_topic}
                        </p>
                        <p className="text-sm font-medium text-ink-primary">{t.question_text}</p>
                        <div className="rounded-lg border border-line bg-canvas p-3 text-xs text-ink-secondary">
                          <span className="font-semibold text-ink-primary">Your answer: </span>
                          {t.answer_transcript}
                        </div>
                        {t.evaluation?.improved_sample_answer && (
                          <div className="rounded-lg border border-line bg-accent-tint/50 p-3 text-xs text-ink-primary">
                            <span className="font-semibold text-accent">Answer you could have given: </span>
                            {t.evaluation.improved_sample_answer}
                          </div>
                        )}
                      </article>
                    ))}
                </section>
              )}
              <IntegrityAuditCard integrity={activeReport.final_report.integrity} />
              {activeReport.verified_report && verifyUrl && (
                <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface p-6">
                  <div className="space-y-1">
                    <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
                      Signed verification credential
                    </p>
                    <p className="text-sm font-medium text-ink-primary">
                      Code: <span className="font-mono">{activeReport.verified_report.verification_code}</span>
                    </p>
                    <p className="text-xs text-ink-secondary">
                      Issued for {invite.candidate_name} via {company.company_name}.
                    </p>
                  </div>
                  <div className="rounded-lg border border-line bg-white p-2">
                    <QRCodeSVG value={verifyUrl} size={84} />
                  </div>
                </section>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}
