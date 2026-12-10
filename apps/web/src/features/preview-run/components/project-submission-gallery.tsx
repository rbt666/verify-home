"use client";

import { EmptyState } from "../../../components/feedback/empty-state";
import { ErrorState } from "../../../components/feedback/error-state";
import { LoadingState } from "../../../components/feedback/loading-state";
import { usePreviewRunList } from "../hooks/use-preview-run-list";
import { PreviewRunList } from "./preview-run-list";

export function ProjectSubmissionGallery({
  projectName,
  projectSlug
}: {
  readonly projectName: string;
  readonly projectSlug: string;
}) {
  const state = usePreviewRunList({ projectSlug, pageSize: 50 });

  if (state.status === "idle" || state.status === "loading") {
    return <LoadingState message={`正在加载 ${projectName} 的提交`} />;
  }
  if (state.status === "error") return <ErrorState error={state.error} />;
  if (state.data.data.length === 0) {
    return <EmptyState title="暂无提交" message="这个项目还没有上传截图。" />;
  }

  return (
    <section className="submission-gallery" aria-labelledby="submission-gallery-title">
      <header className="submission-gallery__header">
        <div>
          <p className="submission-gallery__eyebrow">{projectName}</p>
          <h2 id="submission-gallery-title">最近提交</h2>
        </div>
        <span>{state.data.pageInfo.total} 次提交</span>
      </header>
      <PreviewRunList projectSlug={projectSlug} runs={state.data.data} />
    </section>
  );
}
