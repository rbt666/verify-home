import type { ApiClient } from "../../lib/api-client/client";
import {
  previewRunDetailSchema,
  previewRunListResponseSchema,
  type PreviewRunDetail,
  type PreviewRunListFilter,
  type PreviewRunListResponse
} from "./types";

export function getPreviewRun(
  client: ApiClient,
  runId: string
): Promise<PreviewRunDetail> {
  return client.get(`/api/v1/preview-runs/${encodeURIComponent(runId)}`, {
    schema: previewRunDetailSchema
  });
}

export function listPreviewRuns(
  client: ApiClient,
  filter: PreviewRunListFilter
): Promise<PreviewRunListResponse> {
  const { projectSlug, ...query } = filter;
  return client.get(`/api/v1/projects/${encodeURIComponent(projectSlug)}/preview-runs`, {
    query,
    schema: previewRunListResponseSchema
  });
}
