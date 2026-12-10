"use client";

import { useMemo, useState } from "react";

import { createApiClient, getApiBaseUrl, type ApiClient } from "../../../lib/api-client/client";
import { submitReview } from "../api";
import type { Review, SubmitReviewInput } from "../types";

export type ReviewMutationState =
  | { readonly status: "idle" }
  | { readonly status: "submitting" }
  | { readonly status: "success"; readonly data: Review }
  | { readonly status: "error"; readonly error: unknown };

export function useSubmitReview(
  runId: string,
  options: { readonly client?: ApiClient | undefined; readonly onSuccess?: (() => void) | undefined } = {}
) {
  const { client, onSuccess } = options;
  const apiClient = useMemo(
    () => client ?? createApiClient({ baseUrl: getApiBaseUrl() }),
    [client]
  );
  const [state, setState] = useState<ReviewMutationState>({ status: "idle" });

  async function submit(input: SubmitReviewInput): Promise<Review> {
    setState({ status: "submitting" });
    try {
      const review = await submitReview(apiClient, runId, input);
      setState({ status: "success", data: review });
      onSuccess?.();
      return review;
    } catch (error) {
      setState({ status: "error", error });
      throw error;
    }
  }

  return {
    state,
    submit,
    isSubmitting: state.status === "submitting"
  };
}
