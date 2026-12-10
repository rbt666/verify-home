"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { createApiClient, getApiBaseUrl, type ApiClient } from "../../../lib/api-client/client";
import { getLatestReview } from "../api";
import type { Review } from "../types";

export type ReviewQueryState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "success"; readonly data: Review | null }
  | { readonly status: "error"; readonly error: unknown };

export function useLatestReview(
  runId: string,
  options: { readonly client?: ApiClient | undefined } = {}
) {
  const { client } = options;
  const apiClient = useMemo(
    () => client ?? createApiClient({ baseUrl: getApiBaseUrl() }),
    [client]
  );
  const [state, setState] = useState<ReviewQueryState>({ status: "idle" });

  const refresh = useCallback(() => {
    setState({ status: "loading" });
    return getLatestReview(apiClient, runId)
      .then((data) => {
        setState({ status: "success", data });
        return data;
      })
      .catch((error: unknown) => {
        setState({ status: "error", error });
        throw error;
      });
  }, [apiClient, runId]);

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    getLatestReview(apiClient, runId)
      .then((data) => {
        if (!cancelled) {
          setState({ status: "success", data });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({ status: "error", error });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [apiClient, runId]);

  return { state, refresh };
}
