"use client";

import { EmptyState } from "../../../components/feedback/empty-state";
import { formatBytes } from "../../../lib/date";
import type { PreviewStep } from "../types";
import { useT } from "../../../lib/i18n";

export function ScreenshotViewer({ step }: { readonly step: PreviewStep | undefined }) {
  const t = useT();
  if (!step) {
    return <EmptyState title={t("暂无步骤", "No steps")} message={t("这个预览记录还没有步骤数据。", "This run has no steps yet.")} />;
  }

  if (!step.screenshot) {
    return <EmptyState title={t("没有截图", "No screenshots")} message={t("当前步骤没有关联截图。", "This step has no screenshot.")} />;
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
          {t("打开原图", "Open original")}
        </a>
      </div>
      <div className="screenshot-viewer__stage checker-bg">
        <img src={screenshot.url} alt={step.title} />
      </div>
    </section>
  );
}
