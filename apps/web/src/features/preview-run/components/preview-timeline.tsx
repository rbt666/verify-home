"use client";

import { formatDurationMs } from "../../../lib/date";
import type { PreviewStep } from "../types";

export interface PreviewTimelineProps {
  readonly steps: readonly PreviewStep[];
  readonly activeStepId?: string | undefined;
  readonly onSelectStep: (stepId: string) => void;
}

export function PreviewTimeline({ steps, activeStepId, onSelectStep }: PreviewTimelineProps) {
  return (
    <section className="surface panel">
      <h2 className="run-list__title">步骤</h2>
      <div className="timeline">
        {steps.map((step) => (
          <button
            key={step.id}
            type="button"
            className={
              step.id === activeStepId
                ? "timeline__item timeline__item--active"
                : "timeline__item"
            }
            onClick={() => onSelectStep(step.id)}
          >
            <span className="timeline__index">{step.stepIndex}</span>
            <span>
              <span className="timeline__title">{step.title}</span>
              <span className="timeline__meta">
                {[step.action, step.pageName, formatDurationMs(step.durationMs)]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
