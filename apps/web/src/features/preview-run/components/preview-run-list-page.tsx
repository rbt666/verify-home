"use client";

import { EmptyState } from "../../../components/feedback/empty-state";
import { ErrorState } from "../../../components/feedback/error-state";
import { LoadingState } from "../../../components/feedback/loading-state";
import { ProjectPageLayout } from "../../../components/layout/project-page-layout";
import type { ApiClient } from "../../../lib/api-client/client";
import { usePreviewRunList } from "../hooks/use-preview-run-list";
import type { PreviewRunListFilter } from "../types";
import { PreviewRunList } from "./preview-run-list";
import { useT } from "../../../lib/i18n";

export function PreviewRunListPage({
  filter,
  client
}: {
  readonly filter: PreviewRunListFilter;
  readonly client?: ApiClient;
}) {
  const t = useT();
  const state = usePreviewRunList(filter, { client });

  return (
    <ProjectPageLayout
      title={t("预览记录", "Runs")}
      description={t("按需求、环境和验收状态查看最近上传的功能实现现场。", "Recently uploaded runs by requirement, environment and review status.")}
    >
      {state.status === "idle" || state.status === "loading" ? (
        <LoadingState message={t("正在加载预览列表", "Loading runs")} />
      ) : null}
      {state.status === "error" ? <ErrorState error={state.error} /> : null}
      {state.status === "success" && state.data.data.length === 0 ? <EmptyState /> : null}
      {state.status === "success" && state.data.data.length > 0 ? (
        <PreviewRunList projectSlug={filter.projectSlug} runs={state.data.data} />
      ) : null}
    </ProjectPageLayout>
  );
}
