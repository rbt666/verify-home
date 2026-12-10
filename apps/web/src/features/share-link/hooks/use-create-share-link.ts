"use client";

import { useMemo, useState } from "react";

import { createApiClient, getApiBaseUrl, type ApiClient } from "../../../lib/api-client/client";
import { createShareLink } from "../api";
import type { CreateShareLinkResponse } from "../types";

export type CreateShareLinkState =
  | { readonly status: "idle" }
  | { readonly status: "creating" }
  | { readonly status: "success"; readonly data: CreateShareLinkResponse }
  | { readonly status: "error"; readonly error: unknown };

export function useCreateShareLink(
  runId: string,
  options: { readonly client?: ApiClient | undefined } = {}
) {
  const { client } = options;
  const apiClient = useMemo(
    () => client ?? createApiClient({ baseUrl: getApiBaseUrl() }),
    [client]
  );
  const [state, setState] = useState<CreateShareLinkState>({ status: "idle" });

  async function create(expiresInHours: number): Promise<CreateShareLinkResponse> {
    setState({ status: "creating" });
    try {
      const response = await createShareLink(apiClient, runId, expiresInHours);
      setState({ status: "success", data: response });
      return response;
    } catch (error) {
      setState({ status: "error", error });
      throw error;
    }
  }

  return {
    state,
    create,
    isCreating: state.status === "creating"
  };
}
