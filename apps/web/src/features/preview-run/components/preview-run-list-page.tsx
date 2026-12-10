"use client";

import { EmptyState } from "../../../components/feedback/empty-state";
import { ErrorState } from "../../../components/feedback/error-state";
import { LoadingState } from "../../../components/feedback/loading-state";
import { ProjectPageLayout } from "../../../components/layout/project-page-layout";
import type { ApiClient } from "../../../lib/api-client/client";
import { usePreviewRunList } from "../hooks/use-preview-run-list";
import type { PreviewRunListFilter } from "../types";
import { PreviewRunList } from "./preview-run-list";

export function PreviewRunListPage({
  filter,
  client
}: {
  readonly filter: PreviewRunListFilter;
  readonly client?: ApiClient;
}) {
  const state = usePreviewRunList(filter, { client });

  return (
    <ProjectPageLayout
      title="预览记录"
      description="按需求、环境和验收状态查看最近上传的功能实现现场。"
    >
      {state.status === "idle" || state.status === "loading" ? (
        <LoadingState message="正在加载预览列表" />
      ) : null}
      {state.status === "error" ? <ErrorState error={state.error} /> : null}
      {state.status === "success" && state.data.data.length === 0 ? <EmptyState /> : null}
      {state.status === "success" && state.data.data.length > 0 ? (
        <PreviewRunList projectSlug={filter.projectSlug} runs={state.data.data} />
      ) : null}
    </ProjectPageLayout>
  );
}
