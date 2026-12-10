"use client";

import { EmptyState } from "../../../components/feedback/empty-state";
import { ErrorState } from "../../../components/feedback/error-state";
import { LoadingState } from "../../../components/feedback/loading-state";
import { usePreviewRunList } from "../hooks/use-preview-run-list";
import { PreviewRunList } from "./preview-run-list";
import { useT } from "../../../lib/i18n";

export function ProjectSubmissionGallery({
  projectName,
  projectSlug
}: {
  readonly projectName: string;
  readonly projectSlug: string;
}) {
  const t = useT();
  const state = usePreviewRunList({ projectSlug, pageSize: 50 });

  if (state.status === "idle" || state.status === "loading") {
    return <LoadingState message={t(`正在加载 ${projectName} 的提交`, `Loading runs of ${projectName}`)} />;
  }
  if (state.status === "error") return <ErrorState error={state.error} />;
  if (state.data.data.length === 0) {
    return <EmptyState title={t("暂无提交", "No runs yet")} message={t("这个项目还没有上传截图。", "This project has no screenshots yet.")} />;
  }

  return (
    <section className="submission-gallery" aria-labelledby="submission-gallery-title">
      <header className="submission-gallery__header">
        <div>
          <p className="submission-gallery__eyebrow">{projectName}</p>
          <h2 id="submission-gallery-title">{t("最近提交", "Recent runs")}</h2>
        </div>
        <span>{t(`${state.data.pageInfo.total} 次提交`, `Total: ${state.data.pageInfo.total}`)}</span>
      </header>
      <PreviewRunList projectSlug={projectSlug} runs={state.data.data} />
    </section>
  );
}
