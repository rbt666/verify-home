"use client";

import { EmptyState } from "../../../components/feedback/empty-state";
import type { PreviewStep } from "../types";
import { useT } from "../../../lib/i18n";

export function ScreenshotGallery({ steps }: { readonly steps: readonly PreviewStep[] }) {
  const t = useT();
  const stepsWithScreenshot = steps
    .filter((step) => step.screenshot)
    .sort((a, b) => a.stepIndex - b.stepIndex);

  if (stepsWithScreenshot.length === 0) {
    return <EmptyState title={t("没有截图", "No screenshots")} message={t("这个预览记录还没有截图。", "This run has no screenshots yet.")} />;
  }

  return (
    <section className="surface screenshot-gallery">
      <div className="screenshot-gallery__list checker-bg">
        {stepsWithScreenshot.map((step) => {
          const screenshot = step.screenshot;
          if (!screenshot) {
            return null;
          }
          return (
            <figure key={step.id} id={`step-${step.id}`} className="screenshot-gallery__item">
              <figcaption className="screenshot-gallery__caption">
                <span className="timeline__index">{step.stepIndex}</span>
                <span>
                  <span className="timeline__title">{step.title}</span>
                  {step.description ? (
                    <span className="screenshot-gallery__description">{step.description}</span>
                  ) : null}
                  {step.pageUrl ? <span className="timeline__meta">{step.pageUrl}</span> : null}
                </span>
              </figcaption>
              <a
                href={screenshot.originalUrl ?? screenshot.url}
                target="_blank"
                rel="noreferrer"
                title={t("打开原图", "Open original")}
              >
                <img src={screenshot.url} alt={step.title} loading="lazy" />
              </a>
            </figure>
          );
        })}
      </div>
    </section>
  );
}
