import { EmptyState } from "../../../components/feedback/empty-state";
import { formatBytes } from "../../../lib/date";
import type { PreviewStep } from "../types";

export function ScreenshotViewer({ step }: { readonly step: PreviewStep | undefined }) {
  if (!step) {
    return <EmptyState title="暂无步骤" message="这个预览记录还没有步骤数据。" />;
  }

  if (!step.screenshot) {
    return <EmptyState title="没有截图" message="当前步骤没有关联截图。" />;
  }

  const { screenshot } = step;
  const dimension =
    screenshot.width && screenshot.height ? `${screenshot.width} x ${screenshot.height}` : undefined;

  return (
    <section className="surface screenshot-viewer">
      <div className="screenshot-viewer__bar">
        <div>
          <strong>{step.title}</strong>
          {step.description ? (
            <p className="screenshot-viewer__description">{step.description}</p>
          ) : null}
          <div className="run-list__meta">
            {[step.pageUrl, dimension, formatBytes(screenshot.byteSize)].filter(Boolean).join(" · ")}
          </div>
        </div>
        <a
          className="button"
          href={screenshot.originalUrl ?? screenshot.url}
          target="_blank"
          rel="noreferrer"
        >
          打开原图
        </a>
      </div>
      <div className="screenshot-viewer__stage checker-bg">
        <img src={screenshot.url} alt={step.title} />
      </div>
    </section>
  );
}
