"use client";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { CameraMicRecorder } from "@/components/CameraMicRecorder";
import { EvaluationCard } from "@/components/EvaluationCard";
import { completeInterview, getInterview, submitTurn } from "@/lib/api";
import type { EvaluationResult, InterviewSession, InterviewTurn, SpeechMetrics } from "@/lib/types";
const PILLAR_LABELS: Record<string, string> = {
  resume: "Resume deep-dive",
  domain: "Role & domain",
  teamwork: "Teamwork & communication",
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
  const [pendingNextTurn, setPendingNextTurn] = useState<InterviewTurn | null>(null);
  const [readyToFinish, setReadyToFinish] = useState(false);
  const [voiceReadout, setVoiceReadout] = useState(true);
  const [busy, setBusy] = useState(true);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState("");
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
        if (data.current_turn) {
          setCurrentTurn(data.current_turn);
        } else {
          setReadyToFinish(true);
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
    if (!voiceReadout || !currentTurn || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(currentTurn.question_text);
    utterance.rate = 1.0;
    window.speechSynthesis.speak(utterance);
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [currentTurn, voiceReadout]);
  const handleFinalize = async () => {
    setFinishing(true);
    setError("");
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Session expired");
      await completeInterview(token, interviewId);
      router.push(`/interview/${interviewId}/report`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate final report");
      setFinishing(false);
    }
  };
  const handleAnswerSubmit = async (transcript: string, metrics: SpeechMetrics) => {
    const token = await getIdToken();
    if (!token) throw new Error("Session expired. Please sign in again.");
    const res = await submitTurn(token, interviewId, {
      answer_transcript: transcript,
      speech_metrics: metrics,
    });
    setTurns(res.turns);
    if (interview?.mode === "coaching") {
      setLastEvaluation(res.evaluation);
      if (res.completed) {
        setReadyToFinish(true);
        setPendingNextTurn(null);
      } else {
        setPendingNextTurn(res.current_turn);
      }
    } else if (res.completed) {
      await completeInterview(token, interviewId);
      router.push(`/interview/${interviewId}/report`);
    } else {
      setCurrentTurn(res.current_turn);
    }
  };
  const handleAdvanceCoaching = () => {
    setLastEvaluation(null);
    if (readyToFinish) {
      handleFinalize();
      return;
    }
    if (pendingNextTurn) {
      setCurrentTurn(pendingNextTurn);
      setPendingNextTurn(null);
    }
  };
  if (busy) {
    return (
      <AppShell>
        <div className="mx-auto max-w-4xl rounded-xl border border-line bg-surface p-8 text-sm text-ink-secondary">
          Loading interview room...
        </div>
      </AppShell>
    );
  }
  if (error && !interview) {
    return (
      <AppShell>
        <div className="mx-auto max-w-2xl rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-status-fail">
          {error}
        </div>
      </AppShell>
    );
  }
  const activeQuestionNumber = currentTurn ? currentTurn.turn_index + 1 : turns.length;
  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="font-mono text-xs text-ink-muted">
              Question {activeQuestionNumber} of {interview?.total_questions} · {interview?.role}
            </p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink-primary">
              Live mock interview
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setVoiceReadout((prev) => !prev)}
              className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink-primary"
            >
              {voiceReadout ? "Interviewer voice: On" : "Interviewer voice: Off"}
            </button>
          </div>
        </div>
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-status-fail">
            {error}
          </div>
        )}
        {lastEvaluation ? (
          <div className="space-y-4">
            <EvaluationCard evaluation={lastEvaluation} />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={finishing}
                onClick={handleAdvanceCoaching}
                className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {finishing
                  ? "Generating final report..."
                  : readyToFinish
                  ? "Finish & view final report"
                  : "Continue to next question"}
              </button>
            </div>
          </div>
        ) : readyToFinish && !currentTurn ? (
          <div className="rounded-xl border border-line bg-surface p-6">
            <p className="text-base font-medium text-ink-primary">All questions answered</p>
            <p className="mt-1 text-sm text-ink-secondary">
              Generate your final performance report and preparation roadmap.
            </p>
            <button
              type="button"
              disabled={finishing}
              onClick={handleFinalize}
              className="mt-4 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
            >
              {finishing ? "Generating final report..." : "Generate final report"}
            </button>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              {currentTurn && (
                <section className="rounded-xl border border-line bg-surface p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-accent-tint px-2.5 py-1 text-xs font-medium text-accent">
                      {PILLAR_LABELS[currentTurn.pillar] || currentTurn.pillar}
                    </span>
                    <span className="rounded-md border border-line bg-canvas px-2.5 py-1 text-xs font-medium capitalize text-ink-secondary">
                      {currentTurn.difficulty}
                    </span>
                    <span className="text-xs text-ink-muted">{currentTurn.focus_topic}</span>
                  </div>
                  <p className="mt-4 text-lg font-medium leading-relaxed text-ink-primary">
                    {currentTurn.question_text}
                  </p>
                  <p className="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-ink-secondary">
                    Speak clearly while looking toward your camera. domi evaluates technical accuracy, conceptual depth, pacing stability, and ethical reasoning where applicable.
                  </p>
                </section>
              )}
            </div>
            <div className="lg:col-span-7">
              <CameraMicRecorder
                disabled={!currentTurn}
                onSubmitAnswer={handleAnswerSubmit}
              />
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
