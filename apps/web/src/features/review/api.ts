import type { ApiClient } from "../../lib/api-client/client";
import {
  latestReviewSchema,
  reviewSchema,
  type Review,
  type SubmitReviewInput
} from "./types";

export function getLatestReview(client: ApiClient, runId: string): Promise<Review | null> {
  return client.get(`/api/v1/preview-runs/${encodeURIComponent(runId)}/review/latest`, {
    schema: latestReviewSchema
  });
}

export function submitReview(
  client: ApiClient,
  runId: string,
  input: SubmitReviewInput
): Promise<Review> {
  return client.post(`/api/v1/preview-runs/${encodeURIComponent(runId)}/review`, input, {
    schema: reviewSchema
  });
}
