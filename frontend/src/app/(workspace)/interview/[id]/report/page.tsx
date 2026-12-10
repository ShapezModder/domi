"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "@/components/AuthProvider";
import { EvaluationCard } from "@/components/EvaluationCard";
import { IntegrityAuditCard } from "@/components/IntegrityAuditCard";
import { ReportSkeleton } from "@/components/PageSkeleton";
import { PrintableReportSheet } from "@/components/PrintableReportSheet";
import { completeInterview, getInterview } from "@/lib/api";
import { sanitizeExecutiveSummary } from "@/lib/integrityDisplay";
import type { FinalReport, InterviewSession, InterviewTurn, VerifiedReportMeta } from "@/lib/types";
const DIMENSION_NAMES: Record<string, string> = {
  technical_correctness: "Technical correctness",
  conceptual_understanding: "Conceptual understanding",
  clarity_of_explanation: "Clarity of explanation",
  completeness: "Completeness",
  smoothness_and_confidence: "Smoothness & confidence",
  ethical_correctness: "Ethical alignment",
};
export default function FinalReportPage() {
  const params = useParams<{ id: string }>();
  const { user, getIdToken } = useAuth();
  const interviewId = params.id;
  const [interview, setInterview] = useState<InterviewSession | null>(null);
  const [report, setReport] = useState<FinalReport | null>(null);
  const [verifiedMeta, setVerifiedMeta] = useState<VerifiedReportMeta | null>(null);
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [origin, setOrigin] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);
  useEffect(() => {
    if (!user || !interviewId) return;
    let active = true;
    (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const data = await getInterview(token, interviewId);
        if (!active) return;
        if (!data.interview.final_report || !data.verified_report) {
          const completed = await completeInterview(token, interviewId);
          if (!active) return;
          setInterview(completed.interview);
          setReport(completed.final_report);
          setVerifiedMeta(completed.verified_report || null);
          setTurns(completed.turns);
        } else {
          setInterview(data.interview);
          setReport(data.interview.final_report);
          setVerifiedMeta(data.verified_report || null);
          setTurns(data.turns);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load final report");
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, interviewId, getIdToken]);
  const verifyUrl =
    verifiedMeta && origin ? `${origin}/verify/${verifiedMeta.verification_code}` : "";
  return (
    <>
      {busy ? (
        <ReportSkeleton />
      ) : error || !report || !interview ? (
        <div className="mx-auto max-w-2xl rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-status-fail">
          {error || "Report unavailable."}
        </div>
      ) : (
        <>
          {verifiedMeta && (
            <PrintableReportSheet
              candidateName={verifiedMeta.candidate_name}
              role={verifiedMeta.role}
              difficulty={verifiedMeta.difficulty}
              questionsAnswered={verifiedMeta.questions_answered}
              issuedAt={verifiedMeta.issued_at}
              verificationCode={verifiedMeta.verification_code}
              signature={verifiedMeta.signature}
              verifyUrl={verifyUrl}
              report={report}
              turns={turns}
            />
          )}
          <div className="space-y-6 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/dashboard"
                className="rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink-primary"
              >
                Back to dashboard
              </Link>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
              >
                Print / Save PDF
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-6">
              <div>
                <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                  Final performance report · {interview.role} · {turns.filter((t) => Boolean(t.evaluation)).length} answered
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">
                  Overall readiness score
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-secondary">
                  {sanitizeExecutiveSummary(report.executive_summary)}
                </p>
              </div>
              {report.overall_score !== null && report.overall_score !== undefined && (
                <div className="rounded-xl border border-line bg-accent-tint px-6 py-4 text-center">
                  <div className="font-mono text-3xl font-semibold tabular-nums text-accent">
                    {report.overall_score.toFixed(1)}
                  </div>
                  <div className="text-xs font-medium text-ink-secondary">out of 10</div>
                </div>
              )}
            </div>
            <section className="rounded-xl border border-line bg-surface p-6">
              <h2 className="text-base font-semibold text-ink-primary">Dimension breakdown</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(report.dimension_averages).map(([key, val]) => (
                  <div key={key} className="rounded-lg border border-line bg-canvas p-4">
                    <div className="flex items-center justify-between text-xs text-ink-secondary">
                      <span>{DIMENSION_NAMES[key] || key}</span>
                      <span className="font-mono font-semibold tabular-nums text-ink-primary">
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
                <h2 className="text-sm font-semibold uppercase tracking-wider text-status-pass">
                  Top strengths
                </h2>
                <ul className="mt-3 space-y-2 text-sm text-ink-primary">
                  {report.top_strengths.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </section>
              <section className="rounded-xl border border-line bg-surface p-6">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-status-warn">
                  Priority gaps
                </h2>
                <ul className="mt-3 space-y-2 text-sm text-ink-primary">
                  {report.priority_gaps.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </section>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <section className="rounded-xl border border-line bg-surface p-6">
                <h2 className="text-base font-semibold text-ink-primary">Communication & confidence</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  {report.communication_and_confidence_summary}
                </p>
              </section>
              <section className="rounded-xl border border-line bg-surface p-6">
                <h2 className="text-base font-semibold text-ink-primary">Ethical & situational judgment</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  {report.ethical_readiness_summary}
                </p>
              </section>
            </div>
            <section className="rounded-xl border border-line bg-surface p-6">
              <h2 className="text-base font-semibold text-ink-primary">Preparation roadmap</h2>
              <ol className="mt-3 space-y-2 text-sm text-ink-primary">
                {report.preparation_recommendations.map((rec, idx) => (
                  <li key={idx} className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-accent">0{idx + 1}</span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ol>
            </section>
            <IntegrityAuditCard integrity={report.integrity} />
            {verifiedMeta && verifyUrl && (
              <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface p-6">
                <div className="space-y-1">
                  <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
                    Signed verification credential
                  </p>
                  <p className="text-sm font-medium text-ink-primary">
                    Code: <span className="font-mono">{verifiedMeta.verification_code}</span>
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Anyone scanning this QR code can view and verify this report without signing in.
                  </p>
                  <Link
                    href={`/verify/${verifiedMeta.verification_code}`}
                    className="inline-block pt-1 text-xs font-medium text-accent hover:underline"
                  >
                    Open public verification page
                  </Link>
                </div>
                <div className="rounded-lg border border-line bg-white p-2">
                  <QRCodeSVG value={verifyUrl} size={88} level="M" />
                </div>
              </section>
            )}
            <section className="space-y-4">
              <h2 className="text-lg font-semibold text-ink-primary">Question-by-question review</h2>
              {turns.map((turn) => (
                <div key={turn.id} className="space-y-3 rounded-xl border border-line bg-surface p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-ink-muted">
                      Question {turn.turn_index + 1} · {turn.pillar.replace("_", " ")} · {turn.focus_topic}
                    </span>
                  </div>
                  <p className="text-base font-medium text-ink-primary">{turn.question_text}</p>
                  {turn.answer_transcript && (
                    <div className="rounded-lg border border-line bg-inset/50 p-3.5 text-sm text-ink-secondary">
                      <span className="font-medium text-ink-primary">Your answer: </span>
                      {turn.answer_transcript}
                    </div>
                  )}
                  {turn.evaluation && <EvaluationCard evaluation={turn.evaluation} />}
                </div>
              ))}
            </section>
          </div>
        </>
      )}
    </>
  );
}
