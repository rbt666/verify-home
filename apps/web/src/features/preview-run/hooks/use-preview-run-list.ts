"use client";

import { useEffect, useMemo, useState } from "react";

import { createApiClient, getApiBaseUrl, type ApiClient } from "../../../lib/api-client/client";
import { listPreviewRuns } from "../api";
import type { PreviewRunListFilter, PreviewRunListResponse } from "../types";
import type { AsyncState } from "./use-preview-run";

export interface UsePreviewRunListOptions {
  readonly client?: ApiClient | undefined;
}

export function usePreviewRunList(
  filter: PreviewRunListFilter,
  options: UsePreviewRunListOptions = {}
): AsyncState<PreviewRunListResponse> {
  const { client } = options;
  const apiClient = useMemo(
    () => client ?? createApiClient({ baseUrl: getApiBaseUrl() }),
    [client]
  );
  const queryKey = JSON.stringify(filter);
  const [state, setState] = useState<AsyncState<PreviewRunListResponse>>({ status: "idle" });

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });

    listPreviewRuns(apiClient, filter)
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
  }, [apiClient, queryKey]);

  return state;
}
