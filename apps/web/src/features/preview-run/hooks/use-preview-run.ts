"use client";

import { useEffect, useMemo, useState } from "react";

import { createApiClient, getApiBaseUrl, type ApiClient } from "../../../lib/api-client/client";
import { getPreviewRun } from "../api";
import type { PreviewRunDetail } from "../types";

export type AsyncState<T> =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "success"; readonly data: T }
  | { readonly status: "error"; readonly error: unknown };

export interface UsePreviewRunOptions {
  readonly client?: ApiClient | undefined;
  readonly enabled?: boolean;
}

export function usePreviewRun(
  runId: string,
  options: UsePreviewRunOptions = {}
): AsyncState<PreviewRunDetail> {
  const { client, enabled = true } = options;
  const apiClient = useMemo(
    () => client ?? createApiClient({ baseUrl: getApiBaseUrl() }),
    [client]
  );
  const [state, setState] = useState<AsyncState<PreviewRunDetail>>({ status: "idle" });

  useEffect(() => {
    if (!enabled || runId.length === 0) {
      setState({ status: "idle" });
      return;
    }

    let cancelled = false;
    setState({ status: "loading" });

    getPreviewRun(apiClient, runId)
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
  }, [apiClient, enabled, runId]);

  return state;
}
