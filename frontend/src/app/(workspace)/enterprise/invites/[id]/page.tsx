"use client";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { EvaluationCard } from "@/components/EvaluationCard";
import { IntegrityAuditCard } from "@/components/IntegrityAuditCard";
import { ReportSkeleton } from "@/components/PageSkeleton";
import { PrintableReportSheet } from "@/components/PrintableReportSheet";
import { getEnterpriseInviteDetail } from "@/lib/api";
import { sanitizeExecutiveSummary } from "@/lib/integrityDisplay";
import type { EnterpriseAttemptDetail, EnterpriseCompanyInfo, EnterpriseInviteSummary } from "@/lib/types";
const DIMENSION_NAMES: Record<string, string> = {
  technical_correctness: "Technical correctness",
  conceptual_understanding: "Conceptual understanding",
  clarity_of_explanation: "Clarity of explanation",
  completeness: "Completeness",
  smoothness_and_confidence: "Smoothness & confidence",
  ethical_correctness: "Ethical alignment",
};
export default function EnterpriseInviteDetailPage() {
  const params = useParams<{ id: string }>();
  const { user, getIdToken } = useAuth();
  const inviteId = params.id;
  const [invite, setInvite] = useState<EnterpriseInviteSummary | null>(null);
  const [company, setCompany] = useState<EnterpriseCompanyInfo | null>(null);
  const [selectedAttemptIdx, setSelectedAttemptIdx] = useState(0);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);
  useEffect(() => {
    if (!user || !inviteId) return;
    let active = true;
    (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const res = await getEnterpriseInviteDetail(token, inviteId);
        if (!active) return;
        setInvite(res.invite);
        setCompany(res.company);
        const attempts = res.invite.attempts || [];
        if (attempts.length > 0) {
          setSelectedAttemptIdx(attempts.length - 1);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load candidate dossier");
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, inviteId, getIdToken]);
  if (busy) return <ReportSkeleton />;
  if (error || !invite) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-status-fail">
        {error || "Candidate invite not found."}
      </div>
    );
  }
  const attempts: EnterpriseAttemptDetail[] = invite.attempts || [];
  const activeAttempt = attempts[selectedAttemptIdx] || null;
  const inviteUrl = origin ? `${origin}/invite/${invite.invite_token}` : `/invite/${invite.invite_token}`;
  const verifyUrl =
    activeAttempt?.verified_report && origin
      ? `${origin}/verify/${activeAttempt.verified_report.verification_code}`
      : "";
  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(inviteUrl).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  return (
    <>
      {activeAttempt?.final_report && activeAttempt?.verified_report && (
        <PrintableReportSheet
          candidateName={invite.candidate_name}
          role={invite.role}
          difficulty={invite.difficulty}
          questionsAnswered={activeAttempt.questions_answered}
          issuedAt={activeAttempt.verified_report.issued_at}
          verificationCode={activeAttempt.verified_report.verification_code}
          signature={activeAttempt.verified_report.signature}
          verifyUrl={verifyUrl}
          report={activeAttempt.final_report}
          turns={activeAttempt.turns}
          companyName={company?.company_name}
          companyLogoUrl={company?.company_logo_url}
        />
      )}
      <div className="space-y-6 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/enterprise"
            className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink-primary"
          >
            ← Back to Enterprise Desk
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-medium text-ink-primary hover:border-accent hover:text-accent"
            >
              {copied ? "Invite link copied!" : "Copy Invite Link"}
            </button>
            {activeAttempt?.final_report && (
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-full bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
              >
                Print / Download PDF
              </button>
            )}
          </div>
        </div>
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="font-mono text-xs uppercase tracking-wider text-accent">
                Candidate Assessment Dossier · {invite.role}
              </p>
              <h1 className="mt-1 break-words text-2xl font-semibold text-ink-primary">{invite.candidate_name}</h1>
              <p className="mt-1 break-words text-xs text-ink-secondary">
                {invite.candidate_email ? `${invite.candidate_email} · ` : ""}
                <span className="capitalize">{invite.difficulty}</span> · {invite.total_questions} questions · Allowed attempts: {invite.max_attempts}
              </p>
              <p className="mt-1 font-mono text-xs text-ink-muted">
                Scheduled IST: {invite.scheduled_at_ist_label}
              </p>
            </div>
            <div className="w-full rounded-xl border border-line bg-inset/70 px-4 py-3 text-left sm:w-auto sm:text-right">
              <p className="text-[11px] font-medium text-ink-muted">Attempts Recorded</p>
              <p className="mt-0.5 font-mono text-xl font-semibold text-ink-primary">
                {invite.attempts_used} / {invite.max_attempts}
              </p>
            </div>
          </div>
          {attempts.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
              {attempts.map((att, idx) => (
                <button
                  key={att.interview_id}
                  type="button"
                  onClick={() => setSelectedAttemptIdx(idx)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                    idx === selectedAttemptIdx
                      ? "bg-accent text-white"
                      : "border border-line bg-inset/60 text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  Attempt #{att.attempt_number} ·{" "}
                  {att.status === "completed" && att.overall_score !== null
                    ? `${att.overall_score.toFixed(1)}/10`
                    : "In Progress"}
                </button>
              ))}
            </div>
          )}
        </section>
        {attempts.length === 0 || !activeAttempt ? (
          <div className="overflow-hidden rounded-2xl border border-dashed border-line bg-surface p-5 text-center sm:p-10">
            <p className="text-base font-medium text-ink-primary">Candidate has not started yet</p>
            <p className="mt-1 text-xs text-ink-secondary">
              Share this no-sign-in link with {invite.candidate_name}:
            </p>
            <div className="mx-auto mt-3 max-w-xl rounded-xl border border-line bg-inset/70 px-3.5 py-2.5 font-mono text-[11px] break-all text-ink-primary select-all">
              {inviteUrl}
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="mt-3 rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:border-accent hover:text-accent"
            >
              {copied ? "Invite link copied!" : "Copy Shareable Link"}
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-line bg-surface p-4">
                <p className="text-xs text-ink-muted">Attempt Status</p>
                <p className="mt-1 text-sm font-semibold capitalize text-ink-primary">
                  {activeAttempt.status || "completed"}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface p-4">
                <p className="text-xs text-ink-muted">Started (IST)</p>
                <p className="mt-1 font-mono text-xs font-semibold text-ink-primary">
                  {activeAttempt.started_at_ist || "—"}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface p-4">
                <p className="text-xs text-ink-muted">Completed (IST)</p>
                <p className="mt-1 font-mono text-xs font-semibold text-ink-primary">
                  {activeAttempt.completed_at_ist || "In progress"}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface p-4">
                <p className="text-xs text-ink-muted">
                  {invite.evaluate_candidate === false ? "Session Mode" : "Overall Readiness"}
                </p>
                <p className="mt-1 font-mono text-lg font-semibold text-accent">
                  {invite.evaluate_candidate === false
                    ? "No Evaluation"
                    : activeAttempt.overall_score !== null
                      ? `${activeAttempt.overall_score.toFixed(1)} / 10`
                      : "Pending"}
                </p>
              </div>
            </div>
            {activeAttempt.final_report ? (
              <>
                <section className="rounded-2xl border border-line bg-surface p-6">
                  <h2 className="text-base font-semibold text-ink-primary">
                    {activeAttempt.final_report.evaluation_enabled === false ? "Session overview" : "Executive summary"}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {sanitizeExecutiveSummary(activeAttempt.final_report.executive_summary)}
                  </p>
                  {activeAttempt.final_report.evaluation_enabled !== false &&
                    Object.keys(activeAttempt.final_report.dimension_averages || {}).length > 0 && (
                      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {Object.entries(activeAttempt.final_report.dimension_averages).map(([key, val]) => (
                          <div key={key} className="rounded-xl border border-line bg-canvas p-4">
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
                    )}
                </section>
                {activeAttempt.final_report.evaluation_enabled !== false && (
                  <div className="grid gap-4 md:grid-cols-2">
                    <section className="rounded-xl border border-line bg-surface p-6">
                      <h2 className="text-sm font-semibold uppercase tracking-wider text-status-pass">Top strengths</h2>
                      <ul className="mt-3 space-y-2 text-sm text-ink-primary">
                        {activeAttempt.final_report.top_strengths.map((item, idx) => (
                          <li key={idx}>• {item}</li>
                        ))}
                      </ul>
                    </section>
                    <section className="rounded-xl border border-line bg-surface p-6">
                      <h2 className="text-sm font-semibold uppercase tracking-wider text-status-warn">Priority gaps</h2>
                      <ul className="mt-3 space-y-2 text-sm text-ink-primary">
                        {activeAttempt.final_report.priority_gaps.map((item, idx) => (
                          <li key={idx}>• {item}</li>
                        ))}
                      </ul>
                    </section>
                  </div>
                )}
                <IntegrityAuditCard integrity={activeAttempt.final_report.integrity} />
              </>
            ) : (
              activeAttempt.captures &&
              activeAttempt.captures.length > 0 && (
                <section className="rounded-2xl border border-line bg-surface p-6">
                  <h2 className="text-base font-semibold text-ink-primary">
                    Captured Snapshots While Attempt In Progress
                  </h2>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Unconfirmed automated vision captures recorded so far. Final scores appear once the candidate finishes.
                  </p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {activeAttempt.captures.map((cap, idx) => (
                      <div key={idx} className="overflow-hidden rounded-xl border border-line bg-canvas p-2.5">
                        <Image
                          src={cap.image_url}
                          alt={`Q${cap.turn_index + 1} ${cap.event_type}`}
                          width={320}
                          height={180}
                          unoptimized
                          className="aspect-video w-full rounded-lg object-cover"
                        />
                        <p className="mt-2 font-mono text-[11px] font-semibold text-ink-primary">
                          Q{cap.turn_index + 1} · {cap.event_type}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-secondary">{cap.detail}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )
            )}
            <section className="space-y-4">
              <h2 className="text-lg font-semibold text-ink-primary">Question-by-question transcripts &amp; evaluations</h2>
              {activeAttempt.turns.map((turn) => (
                <article key={turn.id} className="rounded-xl border border-line bg-surface p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                      Question {turn.turn_index + 1} · {turn.pillar.replace("_", " ")} · {turn.focus_topic}
                    </span>
                    {turn.score !== null && turn.score !== undefined && (
                      <span className="rounded-md bg-accent-tint px-2.5 py-1 font-mono text-xs font-semibold text-accent">
                        {Number(turn.score).toFixed(1)} / 10
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 text-base font-medium text-ink-primary">{turn.question_text}</h3>
                  {turn.answer_transcript && (
                    <div className="mt-4 rounded-xl border border-line bg-canvas p-4 text-sm leading-relaxed text-ink-secondary">
                      <span className="font-semibold text-ink-primary">Candidate response: </span>
                      {turn.answer_transcript}
                    </div>
                  )}
                  {turn.evaluation && (
                    <div className="mt-4 border-t border-line pt-4">
                      <EvaluationCard evaluation={turn.evaluation} />
                    </div>
                  )}
                </article>
              ))}
            </section>
          </div>
        )}
      </div>
    </>
  );
}
