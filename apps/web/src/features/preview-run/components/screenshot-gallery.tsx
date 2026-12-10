import { EmptyState } from "../../../components/feedback/empty-state";
import type { PreviewStep } from "../types";

export function ScreenshotGallery({ steps }: { readonly steps: readonly PreviewStep[] }) {
  const stepsWithScreenshot = steps
    .filter((step) => step.screenshot)
    .sort((a, b) => a.stepIndex - b.stepIndex);

  if (stepsWithScreenshot.length === 0) {
    return <EmptyState title="没有截图" message="这个预览记录还没有截图。" />;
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
                title="打开原图"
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
