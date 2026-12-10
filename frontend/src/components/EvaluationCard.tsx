import type { EvaluationResult, EvaluationScores } from "@/lib/types";
const SCORE_LABELS: Array<{ key: keyof EvaluationScores; label: string }> = [
  { key: "technical_correctness", label: "Technical correctness" },
  { key: "conceptual_understanding", label: "Conceptual depth" },
  { key: "clarity_of_explanation", label: "Clarity" },
  { key: "completeness", label: "Completeness" },
  { key: "smoothness_and_confidence", label: "Smoothness & confidence" },
  { key: "ethical_correctness", label: "Ethical alignment" },
];
function scoreBadgeTone(score: number): string {
  if (score >= 8) return "bg-emerald-50 text-status-pass border-emerald-200";
  if (score >= 5.5) return "bg-amber-50 text-status-warn border-amber-200";
  return "bg-red-50 text-status-fail border-red-200";
}
export function EvaluationCard({ evaluation }: { evaluation: EvaluationResult }) {
  const { scores } = evaluation;
  if (evaluation.evaluation_enabled === false || !scores || scores.overall_score === null || scores.overall_score === undefined) {
    return (
      <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-3">
        {evaluation.authenticity && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-inset/70 p-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 font-semibold ${
                  evaluation.authenticity.classification === "human"
                    ? "bg-emerald-50 text-status-pass"
                    : evaluation.authenticity.classification === "mixed"
                      ? "bg-amber-50 text-status-warn"
                      : "bg-red-50 text-status-fail"
                }`}
              >
                {evaluation.authenticity.classification === "human"
                  ? "Human Authentic"
                  : evaluation.authenticity.classification === "mixed"
                    ? "Mixed Signals"
                    : "Likely AI-Assisted"}
              </span>
              <span className="font-mono text-ink-secondary">
                Human: {evaluation.authenticity.human_likelihood.toFixed(0)}% · Plagiarism: {evaluation.authenticity.plagiarism_score.toFixed(0)}%
              </span>
            </div>
            {evaluation.authenticity.flagged_reasons.length > 0 && (
              <span className="text-ink-muted">{evaluation.authenticity.flagged_reasons[0]}</span>
            )}
          </div>
        )}
        <div className="rounded-lg border border-line bg-accent-tint/50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Answer they could have given
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-primary">{evaluation.improved_sample_answer}</p>
        </div>
      </section>
    );
  }
  return (
    <section className="rounded-xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Response evaluation</p>
          <p className="mt-0.5 text-sm text-ink-secondary">Structured rubric across accuracy, clarity, and delivery</p>
        </div>
        <span className={`inline-flex items-baseline gap-1 rounded-lg border px-3 py-1.5 font-mono text-sm font-semibold tabular-nums ${scoreBadgeTone(scores.overall_score)}`}>
          {scores.overall_score.toFixed(1)}
          <span className="text-xs font-normal opacity-75">/ 10</span>
        </span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {SCORE_LABELS.map(({ key, label }) => {
          const value = scores[key];
          if (value === null || value === undefined) return null;
          return (
            <div key={key} className="rounded-lg border border-line bg-canvas px-3 py-2.5">
              <div className="text-xs text-ink-secondary">{label}</div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums text-ink-primary">
                {Number(value).toFixed(1)}
                <span className="text-xs font-normal text-ink-muted"> / 10</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-line bg-canvas p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-status-pass">Strengths</h3>
          <ul className="mt-2 space-y-1.5 text-sm text-ink-primary">
            {evaluation.strengths.map((item, idx) => (
              <li key={idx} className="leading-relaxed">• {item}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-line bg-canvas p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-status-warn">Areas to improve</h3>
          <ul className="mt-2 space-y-1.5 text-sm text-ink-primary">
            {evaluation.areas_of_improvement.map((item, idx) => (
              <li key={idx} className="leading-relaxed">• {item}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-4 space-y-3">
        {evaluation.authenticity && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-inset/70 p-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 font-semibold ${
                  evaluation.authenticity.classification === "human"
                    ? "bg-emerald-50 text-status-pass"
                    : evaluation.authenticity.classification === "mixed"
                      ? "bg-amber-50 text-status-warn"
                      : "bg-red-50 text-status-fail"
                }`}
              >
                {evaluation.authenticity.classification === "human"
                  ? "Human Authentic"
                  : evaluation.authenticity.classification === "mixed"
                    ? "Mixed Signals"
                    : "Likely AI-Assisted"}
              </span>
              <span className="font-mono text-ink-secondary">
                Human: {evaluation.authenticity.human_likelihood.toFixed(0)}% · Plagiarism: {evaluation.authenticity.plagiarism_score.toFixed(0)}%
              </span>
            </div>
            {evaluation.authenticity.flagged_reasons.length > 0 && (
              <span className="text-ink-muted">{evaluation.authenticity.flagged_reasons[0]}</span>
            )}
          </div>
        )}
        <div className="rounded-lg border border-line bg-inset/60 p-3.5 text-sm">
          <span className="font-medium text-ink-primary">Delivery & pacing: </span>
          <span className="text-ink-secondary">{evaluation.delivery_feedback}</span>
        </div>
        {evaluation.ethical_assessment && (
          <div className="rounded-lg border border-line bg-inset/60 p-3.5 text-sm">
            <span className="font-medium text-ink-primary">Ethical check: </span>
            <span className="text-ink-secondary">{evaluation.ethical_assessment}</span>
          </div>
        )}
        <div className="rounded-lg border border-line bg-accent-tint/50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">Improved sample answer</p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-primary">{evaluation.improved_sample_answer}</p>
        </div>
      </div>
    </section>
  );
}
