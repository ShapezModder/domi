"use client";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { CameraMicRecorder } from "@/components/CameraMicRecorder";
import { EvaluationCard } from "@/components/EvaluationCard";
import { RoomSkeleton } from "@/components/PageSkeleton";
import { PreInterviewGate } from "@/components/PreInterviewGate";
import { completeInterview, getInterview, sendProctorTelemetry, submitTurn } from "@/lib/api";
import { speakMayaTurn, stopMayaSpeaking, stripVoiceTags } from "@/lib/ttsClient";
import type { EvaluationResult, InterviewSession, InterviewTurn, ProctorEventItem, ProctorSnapshot, SpeechMetrics } from "@/lib/types";
const PILLAR_LABELS: Record<string, string> = {
  resume: "Intro & background",
  domain: "Expertise & depth",
  teamwork: "Follow-up & collaboration",
  situational_ethics: "Situational & ethics",
};
export default function LiveInterviewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loading, getIdToken } = useAuth();
  const interviewId = params.id;
  const [interview, setInterview] = useState<InterviewSession | null>(null);
  const [currentTurn, setCurrentTurn] = useState<InterviewTurn | null>(null);
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [lastEvaluation, setLastEvaluation] = useState<EvaluationResult | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [interviewerSpeaking, setInterviewerSpeaking] = useState(false);
  const [interviewerPhase, setInterviewerPhase] = useState<"idle" | "preparing_voice" | "speaking">("idle");
  const [voiceReadout, setVoiceReadout] = useState(true);
  const [busy, setBusy] = useState(true);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState("");
  const [gatePassed, setGatePassed] = useState(false);
  const [strikeCount, setStrikeCount] = useState(0);
  useEffect(() => {
    if (!loading && !user) {
      router.replace("/auth");
      return;
    }
    if (!user || !interviewId) return;
    let active = true;
    (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const data = await getInterview(token, interviewId);
        if (!active) return;
        if (data.interview.status === "completed") {
          router.replace(`/interview/${interviewId}/report`);
          return;
        }
        setInterview(data.interview);
        setTurns(data.turns);
        setCurrentTurn(data.current_turn);
        const existingProctor = data.interview.proctoring_summary;
        if (existingProctor) {
          setStrikeCount(existingProctor.strike_count || 0);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load interview");
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loading, user, interviewId, getIdToken, router]);
  useEffect(() => {
    if (!gatePassed || !voiceReadout || !currentTurn) {
      stopMayaSpeaking();
      setInterviewerSpeaking(false);
      setInterviewerPhase("idle");
      return;
    }
    let cancelled = false;
    (async () => {
      const token = await getIdToken();
      if (cancelled) return;
      await speakMayaTurn(
        currentTurn.question_text,
        token,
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
        }
      );
    })();
    return () => {
      cancelled = true;
      stopMayaSpeaking();
      setInterviewerPhase("idle");
      setInterviewerSpeaking(false);
    };
  }, [gatePassed, currentTurn, voiceReadout, getIdToken]);
  const handleFinalize = async (tokenOverride?: string) => {
    setFinishing(true);
    setError("");
    try {
      const token = tokenOverride || (await getIdToken());
      if (!token) throw new Error("Session expired");
      await completeInterview(token, interviewId);
      router.push(`/interview/${interviewId}/report`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate final report");
      setFinishing(false);
    }
  };
  const handleProctorBatch = useCallback(
    async (events: ProctorEventItem[], snapshot: ProctorSnapshot) => {
      try {
        const token = await getIdToken();
        if (!token || !interviewId) return;
        await sendProctorTelemetry(token, interviewId, { events, snapshot });
      } catch {
      }
    },
    [getIdToken, interviewId]
  );
  const handleAnswerSubmit = async (
    transcript: string,
    metrics: SpeechMetrics,
    proctorSnapshot: ProctorSnapshot
  ) => {
    const token = await getIdToken();
    if (!token) throw new Error("Session expired. Please sign in again.");
    const res = await submitTurn(token, interviewId, {
      answer_transcript: transcript,
      speech_metrics: metrics,
      proctoring_snapshot: proctorSnapshot,
    });
    setTurns(res.turns);
    if (interview?.mode === "coaching") {
      setLastEvaluation(res.evaluation);
    }
    if (res.completed) {
      setCurrentTurn(null);
      await handleFinalize(token);
      return;
    }
    setCurrentTurn(res.current_turn);
  };
  const handleViolationState = useCallback(
    (state: {
      strikeCount: number;
      caughtCheating: boolean;
      latestWarning: string;
      latestGuidance: string;
      latestEventType: string;
      needsAttention: boolean;
      inFullscreen: boolean;
    }) => {
      setStrikeCount(state.strikeCount);
    },
    []
  );
  if (busy) {
    return <RoomSkeleton />;
  }
  if (error && !interview) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-status-fail">
        {error}
      </div>
    );
  }
  const activeQuestionNumber = currentTurn ? currentTurn.turn_index + 1 : turns.length;
  const answeredCount = turns.filter((t) => Boolean(t.evaluation)).length;
  const handleLeaveInterview = () => {
    stopMayaSpeaking();
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    router.push("/dashboard");
  };
  if (interview && !gatePassed) {
    return (
      <PreInterviewGate
        role={interview.role}
        difficulty={interview.difficulty}
        totalQuestions={interview.total_questions}
        onEnterRoom={() => {
          setGatePassed(true);
        }}
        onLeave={handleLeaveInterview}
      />
    );
  }
  return (
    <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="font-mono text-xs text-ink-muted">
              Turn {activeQuestionNumber} of {interview?.total_questions} · {interview?.role}
            </p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink-primary">
              1-on-1 Interview with Maya
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setVoiceReadout((prev) => !prev)}
              className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink-primary"
            >
              {voiceReadout ? "Maya voice: On" : "Maya voice: Off"}
            </button>
            <button
              type="button"
              disabled={answeredCount === 0 || finishing}
              onClick={() => handleFinalize()}
              className="rounded-lg border border-accent bg-accent-tint px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              {finishing ? "Generating..." : `Generate statistics (${answeredCount})`}
            </button>
            <button
              type="button"
              onClick={handleLeaveInterview}
              className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink-primary"
            >
              Leave interview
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
            <p className="text-base font-medium text-ink-primary">Wrapping up your interview</p>
            <p className="mt-1 text-sm text-ink-secondary">
              Generating your performance breakdown and preparation roadmap...
            </p>
            {!finishing && (
              <button
                type="button"
                onClick={() => handleFinalize()}
                className="mt-4 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white hover:bg-accent-hover"
              >
                View final report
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
              {lastEvaluation && interview?.mode === "coaching" && (
                <div className="rounded-xl border border-line bg-surface p-4">
                  <button
                    type="button"
                    onClick={() => setShowFeedback((prev) => !prev)}
                    className="flex w-full items-center justify-between text-left text-xs font-medium text-ink-primary"
                  >
                    <span>
                      Previous turn coaching (
                      {lastEvaluation.scores?.overall_score !== null &&
                      lastEvaluation.scores?.overall_score !== undefined
                        ? `${lastEvaluation.scores.overall_score.toFixed(1)} / 10`
                        : "Feedback"}
                      )
                    </span>
                    <span className="text-accent">{showFeedback ? "Hide" : "Show"}</span>
                  </button>
                  {showFeedback && (
                    <div className="mt-4">
                      <EvaluationCard evaluation={lastEvaluation} />
                    </div>
                  )}
                </div>
              )}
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
                onViolationState={handleViolationState}
                onSubmitAnswer={handleAnswerSubmit}
              />
            </div>
          </div>
        )}
      </div>
  );
}
