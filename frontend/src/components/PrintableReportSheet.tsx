import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { buildObservationEntries, formatCaptureTime, sanitizeAuditLine, sanitizeExecutiveSummary } from "@/lib/integrityDisplay";
import type { FinalReport, InterviewTurn } from "@/lib/types";
const DIMENSION_NAMES: Record<string, string> = {
  technical_correctness: "Technical Correctness",
  conceptual_understanding: "Conceptual Understanding",
  clarity_of_explanation: "Clarity of Explanation",
  completeness: "Completeness",
  smoothness_and_confidence: "Smoothness & Confidence",
  ethical_correctness: "Ethical & Situational Alignment",
};
interface PrintableReportSheetProps {
  candidateName: string;
  role: string;
  difficulty: string;
  questionsAnswered: number;
  issuedAt: string;
  verificationCode: string;
  signature: string;
  verifyUrl: string;
  report: FinalReport;
  turns?: InterviewTurn[];
  companyName?: string;
  companyLogoUrl?: string;
}
export function PrintableReportSheet({
  candidateName,
  role,
  difficulty,
  questionsAnswered,
  issuedAt,
  verificationCode,
  signature,
  verifyUrl,
  report,
  turns = [],
  companyName = "",
  companyLogoUrl = "",
}: PrintableReportSheetProps) {
  const answeredTurns = turns.filter((t) => Boolean(t.evaluation || t.answer_transcript));
  const formattedDate = issuedAt
    ? new Date(issuedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "";
  return (
    <article className="hidden bg-white px-[14mm] text-[#141413] print:block">
      <table className="w-full border-collapse">
        <thead className="print:table-header-group">
          <tr>
            <td className="pt-[10mm]">
              <div className="flex items-center justify-center gap-4 border-b border-[#e5e4df] pb-3">
                <Image
                  src="/domi-logo.webp"
                  alt="domi report header logo"
                  width={120}
                  height={40}
                  priority
                  className="h-7 w-auto object-contain"
                />
                {(companyName || companyLogoUrl) && (
                  <>
                    <span className="text-xs font-semibold text-[#7a7872]">×</span>
                    <div className="flex items-center gap-2">
                      {companyLogoUrl && (
                        <Image
                          src={companyLogoUrl}
                          alt={companyName || "Enterprise"}
                          width={96}
                          height={32}
                          unoptimized
                          className="h-7 w-auto max-w-[110px] object-contain"
                        />
                      )}
                      {companyName && (
                        <span className="text-xs font-bold uppercase tracking-wider text-[#141413]">
                          {companyName}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            </td>
          </tr>
        </thead>
        <tfoot className="print:table-footer-group">
          <tr>
            <td className="h-[10mm]" />
          </tr>
        </tfoot>
        <tbody>
          <tr>
            <td className="pt-4">
              <header className="border-b-2 border-[#141413] pb-4 text-center">
                <h1 className="text-2xl font-bold tracking-tight text-[#141413]">
                  Candidate Performance Report
                </h1>
                <p className="mt-1 font-mono text-xs text-[#52514e]">
                  Report ID: <span className="font-semibold text-[#141413]">{verificationCode}</span>
                  {formattedDate ? ` · Issued ${formattedDate}` : ""}
                </p>
              </header>
      <div className="mt-5 grid grid-cols-4 gap-3 border border-[#d4d4d0] bg-[#f6f8f7] p-4 text-xs">
        <div>
          <p className="uppercase tracking-wider text-[#7a7872]">Candidate</p>
          <p className="mt-1 font-semibold text-[#141413]">{candidateName || "Candidate"}</p>
        </div>
        <div>
          <p className="uppercase tracking-wider text-[#7a7872]">Target Role</p>
          <p className="mt-1 font-semibold text-[#141413]">{role}</p>
        </div>
        <div>
          <p className="uppercase tracking-wider text-[#7a7872]">Level · Answered</p>
          <p className="mt-1 font-semibold capitalize text-[#141413]">
            {difficulty} · {questionsAnswered} Qs
          </p>
        </div>
        <div className="text-right">
          <p className="uppercase tracking-wider text-[#7a7872]">
            {report.evaluation_enabled === false ? "Mode" : "Overall Score"}
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-[#1b4d3e]">
            {report.evaluation_enabled === false || report.overall_score === null
              ? "No Eval"
              : `${report.overall_score.toFixed(1)} / 10`}
          </p>
        </div>
      </div>
      <section className="mt-5">
        <h2 className="border-b border-[#e5e4df] pb-1 text-xs font-bold uppercase tracking-wider text-[#52514e]">
          {report.evaluation_enabled === false ? "Session Overview" : "Executive Summary"}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#141413]">{sanitizeExecutiveSummary(report.executive_summary)}</p>
      </section>
      {report.evaluation_enabled !== false && Object.keys(report.dimension_averages || {}).length > 0 && (
        <section className="mt-5">
          <h2 className="border-b border-[#e5e4df] pb-1 text-xs font-bold uppercase tracking-wider text-[#52514e]">
            Evaluation Rubric Breakdown
          </h2>
          <table className="mt-2 w-full border-collapse text-xs">
            <tbody>
              {Object.entries(report.dimension_averages).map(([key, val]) => (
                <tr key={key} className="border-b border-[#efeee9]">
                  <td className="py-2 font-medium text-[#141413]">{DIMENSION_NAMES[key] || key}</td>
                  <td className="py-2 text-right font-mono font-semibold text-[#141413]">
                    {Number(val).toFixed(1)} / 10
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {report.evaluation_enabled !== false && (
        <div className="mt-5 grid grid-cols-2 gap-4 print-keep">
          <section className="border border-[#e5e4df] p-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#15803d]">Key Strengths</h2>
            <ul className="mt-2 space-y-1 text-xs leading-relaxed text-[#141413]">
              {report.top_strengths.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          </section>
          <section className="border border-[#e5e4df] p-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#b45309]">Priority Gaps</h2>
            <ul className="mt-2 space-y-1 text-xs leading-relaxed text-[#141413]">
              {report.priority_gaps.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          </section>
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-4 print-keep">
        <section className="border border-[#e5e4df] p-3.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#52514e]">
            Communication & Confidence
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#141413]">
            {report.communication_and_confidence_summary}
          </p>
        </section>
        <section className="border border-[#e5e4df] p-3.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#52514e]">
            Ethical & Situational Readiness
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#141413]">
            {report.ethical_readiness_summary}
          </p>
        </section>
      </div>
      <section className="mt-4 border border-[#e5e4df] p-3.5 print-keep">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#52514e]">
          Preparation Recommendations
        </h2>
        <ol className="mt-2 space-y-1 text-xs leading-relaxed text-[#141413]">
          {report.preparation_recommendations.map((rec, idx) => (
            <li key={idx}>
              {idx + 1}. {rec}
            </li>
          ))}
        </ol>
      </section>
      {report.integrity && (() => {
        const observationEntries = buildObservationEntries(report.integrity);
        const cleanFindings = report.integrity.flagged_findings
          .map((item) => sanitizeAuditLine(item))
          .filter(Boolean);
        return (
          <section className="mt-4 border border-[#e5e4df] p-3.5 text-xs">
            <div className="flex items-center justify-between border-b border-[#efeee9] pb-1.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#52514e]">
                Session Focus, Originality &amp; Camera Captures
              </h2>
              <span className="font-mono font-bold text-[#1b4d3e]">
                {report.integrity.integrity_score.toFixed(0)}% Focus Index (
                {report.integrity.status === "clean"
                  ? "CLEAR"
                  : "UNCONFIRMED MODEL DOUBTS · VERIFY PHOTOS"}
                )
              </span>
            </div>
            {(observationEntries.length > 0 || report.integrity.status !== "clean") && (
              <div className="mt-2 border border-[#d97706] bg-[#fffbeb] p-2 text-[11px] font-medium text-[#92400e]">
                UNCONFIRMED MODEL FLAGS (MANUAL VERIFICATION REQUIRED): These items are automated model doubts logged silently without pausing the candidate and are not confirmed violations. Review the captured photos on the right to verify manually.
              </div>
            )}
            <div className="mt-3 grid grid-cols-12 gap-3">
              <div className="col-span-5 space-y-2 border-r border-[#efeee9] pr-3">
                <div className="bg-[#f6f8f7] p-2 text-[11px]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52514e]">
                    Screen Focus Alignment
                  </p>
                  <p className="mt-0.5 font-mono font-semibold text-[#141413]">
                    {report.integrity.eye_contact_percent.toFixed(0)}% on-screen
                  </p>
                </div>
                <div className="bg-[#f6f8f7] p-2 text-[11px]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52514e]">
                    Camera &amp; Environment
                  </p>
                  <p className="mt-0.5 font-semibold text-[#141413]">
                    {report.integrity.detected_devices.length > 0
                      ? report.integrity.detected_devices.join(", ")
                      : "Clear framing"}
                  </p>
                </div>
                <div className="bg-[#f6f8f7] p-2 text-[11px]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52514e]">
                    Originality &amp; Overlap
                  </p>
                  <p className="mt-0.5 font-mono font-semibold text-[#141413]">
                    {report.integrity.human_authenticity_percent.toFixed(0)}% human ·{" "}
                    {report.integrity.plagiarism_score.toFixed(0)}% overlap
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52514e]">
                    Key Observations
                  </p>
                  <ul className="mt-1 space-y-0.5 text-[11px] text-[#141413]">
                    {cleanFindings.map((finding, idx) => (
                      <li key={idx}>• {finding}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="col-span-7 pl-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52514e]">
                  Captured Photos &amp; Unconfirmed Model Doubts
                </p>
                {observationEntries.length === 0 ? (
                  <p className="mt-1.5 text-[11px] text-[#52514e]">
                    No off-screen focus shifts or external devices captured during the session.
                  </p>
                ) : (
                  <div className="mt-1.5 space-y-2">
                    {observationEntries.slice(0, 12).map((entry, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 border border-[#efeee9] bg-[#f6f8f7] p-1.5 print-keep"
                      >
                        {entry.imageUrl && (
                          <Image
                            src={entry.imageUrl}
                            alt={`Q${entry.turnIndex + 1} ${entry.eventLabel}`}
                            width={160}
                            height={90}
                            unoptimized
                            className="h-12 w-20 shrink-0 border border-[#d4d4d0] object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1 text-[10px]">
                          <p className="font-semibold text-[#141413]">
                            Q{entry.turnIndex + 1} · {entry.eventLabel}
                            {entry.occurredAt ? ` · ${formatCaptureTime(entry.occurredAt)}` : ""}
                          </p>
                          <p className="mt-0.5 leading-snug text-[#52514e]">{entry.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      })()}
      {answeredTurns.length > 0 && (
        <section className="mt-5 space-y-3">
          <h2 className="border-b border-[#e5e4df] pb-1 text-xs font-bold uppercase tracking-wider text-[#52514e]">
            Question-by-Question Review & Candidate Responses
          </h2>
          {answeredTurns.map((turn) => (
            <div key={turn.id} className="border border-[#e5e4df] p-3.5 text-xs print-keep">
              <div className="flex items-center justify-between gap-2 border-b border-[#efeee9] pb-1.5">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#52514e]">
                  Question {turn.turn_index + 1} · {turn.pillar.replace("_", " ")} · {turn.focus_topic}
                </span>
                {turn.evaluation?.scores && turn.evaluation.scores.overall_score !== null && turn.evaluation.scores.overall_score !== undefined && (
                  <span className="font-mono text-xs font-bold text-[#1b4d3e]">
                    {turn.evaluation.scores.overall_score.toFixed(1)} / 10
                  </span>
                )}
              </div>
              <p className="mt-2 font-semibold text-[#141413]">{turn.question_text}</p>
              {turn.answer_transcript && (
                <div className="mt-2 border-l-2 border-[#1b4d3e] bg-[#f6f8f7] px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52514e]">
                    Candidate Response
                  </p>
                  <p className="mt-1 leading-relaxed text-[#141413]">{turn.answer_transcript}</p>
                </div>
              )}
              {turn.evaluation && turn.evaluation.evaluation_enabled !== false && turn.evaluation.scores ? (
                <div className="mt-2.5 space-y-2">
                  <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                    <div className="bg-[#f6f8f7] px-2 py-1">
                      Tech: <span className="font-mono font-semibold">{Number(turn.evaluation.scores.technical_correctness ?? 0).toFixed(1)}</span>
                    </div>
                    <div className="bg-[#f6f8f7] px-2 py-1">
                      Depth: <span className="font-mono font-semibold">{Number(turn.evaluation.scores.conceptual_understanding ?? 0).toFixed(1)}</span>
                    </div>
                    <div className="bg-[#f6f8f7] px-2 py-1">
                      Clarity: <span className="font-mono font-semibold">{Number(turn.evaluation.scores.clarity_of_explanation ?? 0).toFixed(1)}</span>
                    </div>
                    <div className="bg-[#f6f8f7] px-2 py-1">
                      Complete: <span className="font-mono font-semibold">{Number(turn.evaluation.scores.completeness ?? 0).toFixed(1)}</span>
                    </div>
                    <div className="bg-[#f6f8f7] px-2 py-1">
                      Smooth: <span className="font-mono font-semibold">{Number(turn.evaluation.scores.smoothness_and_confidence ?? 0).toFixed(1)}</span>
                    </div>
                    {turn.evaluation.scores.ethical_correctness !== null &&
                      turn.evaluation.scores.ethical_correctness !== undefined && (
                        <div className="bg-[#f6f8f7] px-2 py-1">
                          Ethics: <span className="font-mono font-semibold">{turn.evaluation.scores.ethical_correctness.toFixed(1)}</span>
                        </div>
                      )}
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-[11px]">
                    <div>
                      <p className="font-semibold text-[#15803d]">Strengths</p>
                      <ul className="mt-0.5 space-y-0.5 text-[#141413]">
                        {turn.evaluation.strengths.map((s, i) => (
                          <li key={i}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-[#b45309]">Areas to improve</p>
                      <ul className="mt-0.5 space-y-0.5 text-[#141413]">
                        {turn.evaluation.areas_of_improvement.map((s, i) => (
                          <li key={i}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#52514e]">
                    <span className="font-semibold text-[#141413]">Delivery & pacing:</span> {turn.evaluation.delivery_feedback}
                  </p>
                  {turn.evaluation.authenticity && (
                    <p className="text-[11px] text-[#52514e]">
                      <span className="font-semibold text-[#141413]">Authenticity & plagiarism:</span>{" "}
                      {turn.evaluation.authenticity.classification.replace("_", " ")} ({turn.evaluation.authenticity.human_likelihood.toFixed(0)}% human · {turn.evaluation.authenticity.plagiarism_score.toFixed(0)}% overlap)
                      {turn.evaluation.authenticity.flagged_reasons.length > 0
                        ? ` · ${turn.evaluation.authenticity.flagged_reasons[0]}`
                        : ""}
                    </p>
                  )}
                  {turn.evaluation.ethical_assessment && (
                    <p className="text-[11px] text-[#52514e]">
                      <span className="font-semibold text-[#141413]">Ethical check:</span> {turn.evaluation.ethical_assessment}
                    </p>
                  )}
                  <div className="border border-[#d9ebe2] bg-[#f4faf6] p-2 text-[11px]">
                    <p className="font-semibold text-[#1b4d3e]">Improved sample answer</p>
                    <p className="mt-0.5 leading-relaxed text-[#141413]">
                      {turn.evaluation.improved_sample_answer}
                    </p>
                  </div>
                </div>
              ) : turn.evaluation ? (
                <div className="mt-2.5 space-y-1.5">
                  {turn.evaluation.authenticity && (
                    <p className="text-[11px] text-[#52514e]">
                      <span className="font-semibold text-[#141413]">Authenticity & plagiarism:</span>{" "}
                      {turn.evaluation.authenticity.classification.replace("_", " ")} ({turn.evaluation.authenticity.human_likelihood.toFixed(0)}% human · {turn.evaluation.authenticity.plagiarism_score.toFixed(0)}% overlap)
                    </p>
                  )}
                  <div className="border border-[#d9ebe2] bg-[#f4faf6] p-2 text-[11px]">
                    <p className="font-semibold text-[#1b4d3e]">Answer they could have given</p>
                    <p className="mt-0.5 leading-relaxed text-[#141413]">
                      {turn.evaluation.improved_sample_answer}
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </section>
      )}
      <footer className="mt-6 flex items-center justify-between gap-4 border-t-2 border-[#141413] pt-4 print-keep">
        <div className="space-y-1 text-xs">
          <p className="font-semibold text-[#141413]">
            Digitally Signed by domi Assessment Authority
          </p>
          <p className="text-[#52514e]">
            Scan the QR code to verify authenticity online without signing in.
          </p>
          <p className="font-mono text-[10px] text-[#52514e]">
            Verify URL: {verifyUrl}
          </p>
          <p className="font-mono text-[10px] text-[#7a7872]">
            HMAC-SHA256: {signature}
          </p>
        </div>
        <div className="shrink-0 border border-[#d4d4d0] bg-white p-1.5">
          <QRCodeSVG value={verifyUrl} size={84} level="M" />
        </div>
      </footer>
            </td>
          </tr>
        </tbody>
      </table>
    </article>
  );
}
