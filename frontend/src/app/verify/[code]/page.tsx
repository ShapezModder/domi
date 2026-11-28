"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { PrintableReportSheet } from "@/components/PrintableReportSheet";
import { verifyPublicReport } from "@/lib/api";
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
        <div className="mx-auto max-w-3xl rounded-xl border border-line bg-surface p-8 text-sm text-ink-secondary">
          Verifying report signature...
        </div>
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
                <p className="mt-2 text-sm leading-relaxed text-ink-primary">{data.report.executive_summary}</p>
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
