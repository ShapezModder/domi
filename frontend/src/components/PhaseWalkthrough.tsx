"use client";
import { useState } from "react";
export interface SessionPhaseItem {
  phase: string;
  name: string;
  duration: string;
  prompt: string;
  purpose: string;
}
export function PhaseWalkthrough({ phases }: { phases: SessionPhaseItem[] }) {
  const [activePhase, setActivePhase] = useState(0);
  const active = phases[activePhase] || phases[0];
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-12">
      <div className="space-y-2 lg:col-span-5">
        {phases.map((p, index) => {
          const selected = index === activePhase;
          return (
            <button
              key={p.phase}
              type="button"
              onClick={() => setActivePhase(index)}
              className={`flex w-full items-center justify-between rounded-xl border px-4 py-3.5 text-left transition-all ${
                selected
                  ? "border-accent bg-accent-tint/70 shadow-sm"
                  : "border-line bg-surface hover:border-line-strong hover:bg-inset"
              }`}
            >
              <div>
                <p className={`font-mono text-[11px] font-semibold uppercase tracking-wider ${selected ? "text-accent" : "text-ink-muted"}`}>
                  {p.phase}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-ink-primary">{p.name}</p>
              </div>
              <span className={`rounded-full px-2.5 py-0.5 font-mono text-xs ${selected ? "bg-accent text-white" : "bg-inset text-ink-secondary"}`}>
                {p.duration}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-col justify-between rounded-2xl border border-line bg-inset p-6 sm:p-8 lg:col-span-7">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-accent-tint px-3 py-1 font-mono text-xs font-semibold text-accent">
              {active.phase} · {active.name}
            </span>
            <span className="font-mono text-xs text-ink-muted">
              Target window: {active.duration}
            </span>
          </div>
          <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Sample Maya Prompt
          </p>
          <blockquote className="mt-2 rounded-xl border border-line bg-surface p-5 text-base font-medium leading-relaxed text-ink-primary sm:text-lg">
            {active.prompt}
          </blockquote>
        </div>
        <div className="mt-6 border-t border-line pt-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            What this stage measures
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
            {active.purpose}
          </p>
        </div>
      </div>
    </div>
  );
}
