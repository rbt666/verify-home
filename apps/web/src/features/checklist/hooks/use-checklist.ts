"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  createApiClient,
  getApiBaseUrl,
  type ApiClient
} from "../../../lib/api-client/client";
import { getChecklist } from "../api";
import type { ChecklistDetail } from "../types";

export type ChecklistState =
  | { readonly status: "loading" }
  | { readonly status: "success"; readonly data: ChecklistDetail }
  | { readonly status: "error"; readonly error: unknown };

export function useChecklist(
  projectSlug: string,
  slug: string,
  providedClient?: ApiClient
) {
  const client = useMemo(
    () => providedClient ?? createApiClient({ baseUrl: getApiBaseUrl() }),
    [providedClient]
  );
  const [state, setState] = useState<ChecklistState>({ status: "loading" });

  const reload = useCallback(async () => {
    try {
      const data = await getChecklist(client, projectSlug, slug);
      setState({ status: "success", data });
      return data;
    } catch (error) {
      setState({ status: "error", error });
      throw error;
    }
  }, [client, projectSlug, slug]);

  useEffect(() => {
    void reload().catch(() => undefined);
  }, [reload]);

  const updateData = useCallback((updater: (current: ChecklistDetail) => ChecklistDetail) => {
    setState((current) =>
      current.status === "success"
        ? { status: "success", data: updater(current.data) }
        : current
    );
  }, []);

  return { client, state, reload, updateData };
}
