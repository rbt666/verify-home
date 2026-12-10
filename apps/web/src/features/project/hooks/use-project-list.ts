"use client";

import { useEffect, useMemo, useState } from "react";

import { createApiClient, getApiBaseUrl, type ApiClient } from "../../../lib/api-client/client";
import { listProjects } from "../api";
import type { ProjectArchiveResponse } from "../types";

type ProjectListState =
  | { readonly status: "idle" | "loading" }
  | { readonly status: "success"; readonly data: ProjectArchiveResponse }
  | { readonly status: "error"; readonly error: unknown };

export function useProjectList(client?: ApiClient): ProjectListState {
  const apiClient = useMemo(
    () => client ?? createApiClient({ baseUrl: getApiBaseUrl() }),
    [client]
  );
  const [state, setState] = useState<ProjectListState>({ status: "idle" });

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });

    listProjects(apiClient)
      .then((data) => {
        if (!cancelled) setState({ status: "success", data });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: "error", error });
      });

    return () => {
      cancelled = true;
    };
  }, [apiClient]);

  return state;
}
