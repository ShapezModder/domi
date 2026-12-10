"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { IntegrityAuditCard } from "@/components/IntegrityAuditCard";
import { ReportSkeleton } from "@/components/PageSkeleton";
import { PrintableReportSheet } from "@/components/PrintableReportSheet";
import { verifyPublicReport } from "@/lib/api";
import { sanitizeExecutiveSummary } from "@/lib/integrityDisplay";
import type { PublicVerifiedReportResponse } from "@/lib/types";
const DIMENSION_NAMES: Record<string, string> = {
  technical_correctness: "Technical correctness",
  conceptual_understanding: "Conceptual understanding",
  clarity_of_explanation: "Clarity of explanation",
  completeness: "Completeness",
  smoothness_and_confidence: "Smoothness & confidence",
  ethical_correctness: "Ethical alignment",
};
export default function PublicVerifyReportPage() {
  const params = useParams<{ code: string }>();
  const code = params.code;
  const [data, setData] = useState<PublicVerifiedReportResponse | null>(null);
  const [origin, setOrigin] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);
  useEffect(() => {
    if (!code) return;
    let active = true;
    (async () => {
      try {
        const res = await verifyPublicReport(code);
        if (active) setData(res);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Report not found");
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [code]);
  const verifyUrl = data && origin ? `${origin}/verify/${data.verification_code}` : "";
  return (
    <AppShell>
      {busy ? (
        <ReportSkeleton />
      ) : error || !data ? (
        <div className="mx-auto max-w-2xl rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-status-fail">
          {error || "Verified report not found."}
        </div>
      ) : (
        <>
          <PrintableReportSheet
            candidateName={data.candidate_name}
            role={data.role}
            difficulty={data.difficulty}
            questionsAnswered={data.questions_answered}
            issuedAt={data.issued_at}
            verificationCode={data.verification_code}
            signature={data.signature}
            verifyUrl={verifyUrl}
            report={data.report}
            turns={data.turns}
          />
          <div className="mx-auto max-w-4xl space-y-6 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-5">
              <div>
                <span
                  className={`inline-flex rounded-md border px-2.5 py-1 text-xs font-medium ${
                    data.verified
                      ? "border-emerald-200 bg-emerald-50 text-status-pass"
                      : "border-red-200 bg-red-50 text-status-fail"
                  }`}
                >
                  {data.verified ? "Verified Authentic Report" : "Signature Verification Failed"}
                </span>
                <h1 className="mt-2 text-xl font-semibold text-ink-primary">
                  {data.candidate_name} · {data.role}
                </h1>
                <p className="mt-0.5 font-mono text-xs text-ink-muted">
                  ID: {data.verification_code} · Issued {new Date(data.issued_at).toLocaleDateString()} · {data.questions_answered} questions answered
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover"
              >
                Print / Save PDF
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface p-6">
              <div className="max-w-2xl">
                <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Executive summary</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-primary">{sanitizeExecutiveSummary(data.report.executive_summary)}</p>
              </div>
              <div className="rounded-xl border border-line bg-accent-tint px-6 py-4 text-center">
                <div className="font-mono text-3xl font-semibold tabular-nums text-accent">
                  {data.overall_score.toFixed(1)}
                </div>
                <div className="text-xs font-medium text-ink-secondary">out of 10</div>
              </div>
            </div>
            <section className="rounded-xl border border-line bg-surface p-6">
              <h2 className="text-base font-semibold text-ink-primary">Dimension breakdown</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(data.report.dimension_averages).map(([key, val]) => (
                  <div key={key} className="rounded-lg border border-line bg-canvas p-4">
                    <div className="flex items-center justify-between text-xs text-ink-secondary">
                      <span>{DIMENSION_NAMES[key] || key}</span>
                      <span className="font-mono font-semibold tabular-nums text-ink-primary">
                        {Number(val).toFixed(1)} / 10
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <div className="grid gap-4 md:grid-cols-2">
              <section className="rounded-xl border border-line bg-surface p-6">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-status-pass">Top strengths</h2>
                <ul className="mt-3 space-y-2 text-sm text-ink-primary">
                  {data.report.top_strengths.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </section>
              <section className="rounded-xl border border-line bg-surface p-6">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-status-warn">Priority gaps</h2>
                <ul className="mt-3 space-y-2 text-sm text-ink-primary">
                  {data.report.priority_gaps.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </section>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <section className="rounded-xl border border-line bg-surface p-6">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-secondary">
                  Communication & confidence
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink-primary">
                  {data.report.communication_and_confidence_summary}
                </p>
              </section>
              <section className="rounded-xl border border-line bg-surface p-6">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-secondary">
                  Ethical & situational judgment
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink-primary">
                  {data.report.ethical_readiness_summary}
                </p>
              </section>
            </div>
            <section className="rounded-xl border border-line bg-surface p-6">
              <h2 className="text-base font-semibold text-ink-primary">Preparation roadmap</h2>
              <ol className="mt-4 space-y-2.5">
                {data.report.preparation_recommendations.map((rec, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm leading-relaxed text-ink-primary">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-accent-tint font-mono text-xs font-semibold text-accent">
                      0{idx + 1}
                    </span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ol>
            </section>
            <IntegrityAuditCard integrity={data.report.integrity} />
            {(data.turns ?? []).filter((t) => Boolean(t.evaluation || t.answer_transcript)).length > 0 && (
              <section className="space-y-4">
                <h2 className="text-lg font-semibold text-ink-primary">Question-by-question review</h2>
                {(data.turns ?? [])
                  .filter((t) => Boolean(t.evaluation || t.answer_transcript))
                  .map((turn) => (
                    <article key={turn.id} className="rounded-xl border border-line bg-surface p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                          Question {turn.turn_index + 1} · {turn.pillar.replace("_", " ")} · {turn.focus_topic}
                        </span>
                        {turn.evaluation?.scores?.overall_score !== null &&
                          turn.evaluation?.scores?.overall_score !== undefined && (
                            <span className="rounded-md bg-accent-tint px-2.5 py-1 font-mono text-xs font-semibold text-accent">
                              {turn.evaluation.scores.overall_score.toFixed(1)} / 10
                            </span>
                          )}
                      </div>
                      <h3 className="mt-2 text-base font-medium text-ink-primary">{turn.question_text}</h3>
                      {turn.answer_transcript && (
                        <div className="mt-4 rounded-xl border border-line bg-canvas p-4 text-sm leading-relaxed text-ink-secondary">
                          <span className="font-semibold text-ink-primary">Candidate answer: </span>
                          {turn.answer_transcript}
                        </div>
                      )}
                      {turn.evaluation && (
                        <div className="mt-4 space-y-3 border-t border-line pt-4">
                          {turn.evaluation.authenticity && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-inset/70 px-3 py-2 text-xs">
                              <span
                                className={`rounded-full px-2.5 py-0.5 font-semibold ${
                                  turn.evaluation.authenticity.classification === "human"
                                    ? "bg-emerald-50 text-status-pass"
                                    : turn.evaluation.authenticity.classification === "mixed"
                                      ? "bg-amber-50 text-status-warn"
                                      : "bg-red-50 text-status-fail"
                                }`}
                              >
                                {turn.evaluation.authenticity.classification === "human"
                                  ? "Human Authentic"
                                  : turn.evaluation.authenticity.classification === "mixed"
                                    ? "Mixed Signals"
                                    : "Likely AI-Assisted"}
                              </span>
                              <span className="font-mono text-ink-secondary">
                                Human: {turn.evaluation.authenticity.human_likelihood.toFixed(0)}% · Plagiarism: {turn.evaluation.authenticity.plagiarism_score.toFixed(0)}%
                              </span>
                            </div>
                          )}
                          {turn.evaluation.scores && (
                            <div className="grid gap-2 text-xs sm:grid-cols-3 lg:grid-cols-6">
                              <div className="rounded-lg border border-line bg-inset px-3 py-2">
                                <span className="text-ink-muted">Technical</span>
                                <p className="mt-0.5 font-mono font-semibold text-ink-primary">
                                  {Number(turn.evaluation.scores.technical_correctness ?? 0).toFixed(1)}
                                </p>
                              </div>
                              <div className="rounded-lg border border-line bg-inset px-3 py-2">
                                <span className="text-ink-muted">Depth</span>
                                <p className="mt-0.5 font-mono font-semibold text-ink-primary">
                                  {Number(turn.evaluation.scores.conceptual_understanding ?? 0).toFixed(1)}
                                </p>
                              </div>
                              <div className="rounded-lg border border-line bg-inset px-3 py-2">
                                <span className="text-ink-muted">Clarity</span>
                                <p className="mt-0.5 font-mono font-semibold text-ink-primary">
                                  {Number(turn.evaluation.scores.clarity_of_explanation ?? 0).toFixed(1)}
                                </p>
                              </div>
                              <div className="rounded-lg border border-line bg-inset px-3 py-2">
                                <span className="text-ink-muted">Complete</span>
                                <p className="mt-0.5 font-mono font-semibold text-ink-primary">
                                  {Number(turn.evaluation.scores.completeness ?? 0).toFixed(1)}
                                </p>
                              </div>
                              <div className="rounded-lg border border-line bg-inset px-3 py-2">
                                <span className="text-ink-muted">Smoothness</span>
                                <p className="mt-0.5 font-mono font-semibold text-ink-primary">
                                  {Number(turn.evaluation.scores.smoothness_and_confidence ?? 0).toFixed(1)}
                                </p>
                              </div>
                              {turn.evaluation.scores.ethical_correctness !== null &&
                                turn.evaluation.scores.ethical_correctness !== undefined && (
                                  <div className="rounded-lg border border-line bg-inset px-3 py-2">
                                    <span className="text-ink-muted">Ethics</span>
                                    <p className="mt-0.5 font-mono font-semibold text-ink-primary">
                                      {turn.evaluation.scores.ethical_correctness.toFixed(1)}
                                    </p>
                                  </div>
                                )}
                            </div>
                          )}
                          <div className="grid gap-3 text-xs md:grid-cols-2">
                            <div>
                              <p className="font-semibold text-status-pass">Strengths</p>
                              <ul className="mt-1 space-y-1 text-ink-secondary">
                                {turn.evaluation.strengths.map((s, i) => (
                                  <li key={i}>• {s}</li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <p className="font-semibold text-status-warn">Areas to improve</p>
                              <ul className="mt-1 space-y-1 text-ink-secondary">
                                {turn.evaluation.areas_of_improvement.map((s, i) => (
                                  <li key={i}>• {s}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                          <p className="text-xs text-ink-secondary">
                            <span className="font-medium text-ink-primary">Delivery & pacing: </span>
                            {turn.evaluation.delivery_feedback}
                          </p>
                          {turn.evaluation.ethical_assessment && (
                            <p className="text-xs text-ink-secondary">
                              <span className="font-medium text-ink-primary">Ethical check: </span>
                              {turn.evaluation.ethical_assessment}
                            </p>
                          )}
                          <div className="rounded-lg border border-emerald-200 bg-accent-tint/50 p-3 text-xs leading-relaxed text-ink-primary">
                            <span className="font-semibold text-accent">Improved sample answer: </span>
                            {turn.evaluation.improved_sample_answer}
                          </div>
                        </div>
                      )}
                    </article>
                  ))}
              </section>
            )}
            <section className="rounded-xl border border-line bg-surface p-6">
              <h2 className="text-base font-semibold text-ink-primary">Digital signature</h2>
              <p className="mt-2 break-all font-mono text-xs text-ink-secondary">{data.signature}</p>
            </section>
          </div>
        </>
      )}
    </AppShell>
  );
}
