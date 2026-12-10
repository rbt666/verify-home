import {
  createShareApiClient,
  type ApiClient
} from "../../lib/api-client/client";
import {
  createShareLinkResponseSchema,
  sharedPreviewResponseSchema,
  type CreateShareLinkResponse,
  type SharedPreview
} from "./types";

export function createShareLink(
  client: ApiClient,
  runId: string,
  expiresInHours: number
): Promise<CreateShareLinkResponse> {
  return client.post(
    `/api/v1/preview-runs/${encodeURIComponent(runId)}/share-links`,
    { expiresInHours },
    { schema: createShareLinkResponseSchema }
  );
}

export function getSharedPreview(
  baseUrl: string,
  shareToken: string,
  overrides?: Parameters<typeof createShareApiClient>[2]
): Promise<SharedPreview> {
  return createShareApiClient(baseUrl, shareToken, overrides).get("/api/v1/share/preview-run", {
    schema: sharedPreviewResponseSchema
  });
}
