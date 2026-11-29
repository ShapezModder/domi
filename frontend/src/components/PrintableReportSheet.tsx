import { QRCodeSVG } from "qrcode.react";
import type { FinalReport } from "@/lib/types";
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
}: PrintableReportSheetProps) {
  const formattedDate = issuedAt
    ? new Date(issuedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "";
  return (
    <article className="hidden bg-white text-[#141413] print:block">
      <header className="flex items-start justify-between border-b-2 border-[#141413] pb-4">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#1b4d3e]">
            domi · Interview Assessment Report
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#141413]">
            Candidate Performance Certificate
          </h1>
        </div>
        <div className="text-right">
          <p className="font-mono text-xs text-[#52514e]">Report ID</p>
          <p className="font-mono text-xs font-semibold text-[#141413]">{verificationCode}</p>
          {formattedDate && <p className="mt-0.5 text-xs text-[#52514e]">Issued {formattedDate}</p>}
        </div>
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
          <p className="uppercase tracking-wider text-[#7a7872]">Overall Score</p>
          <p className="mt-1 font-mono text-lg font-bold text-[#1b4d3e]">
            {report.overall_score.toFixed(1)} / 10
          </p>
        </div>
      </div>
      <section className="mt-5">
        <h2 className="border-b border-[#e5e4df] pb-1 text-xs font-bold uppercase tracking-wider text-[#52514e]">
          Executive Summary
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#141413]">{report.executive_summary}</p>
      </section>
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
    </article>
  );
}
