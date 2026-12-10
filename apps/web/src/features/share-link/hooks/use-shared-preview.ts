"use client";

import { useEffect, useState } from "react";

import { getApiBaseUrl, type FetchLike } from "../../../lib/api-client/client";
import { getSharedPreview } from "../api";
import type { SharedPreview } from "../types";

export type SharedPreviewState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "success"; readonly data: SharedPreview }
  | { readonly status: "error"; readonly error: unknown };

export function useSharedPreview(
  shareToken: string,
  options: {
    readonly baseUrl?: string | undefined;
    readonly fetchImpl?: FetchLike | undefined;
    readonly generateRequestId?: (() => string) | undefined;
  } = {}
): SharedPreviewState {
  const [state, setState] = useState<SharedPreviewState>({ status: "idle" });
  const baseUrl = options.baseUrl ?? getApiBaseUrl();

  useEffect(() => {
    if (shareToken.length === 0) {
      setState({ status: "idle" });
      return;
    }

    let cancelled = false;
    setState({ status: "loading" });
    getSharedPreview(baseUrl, shareToken, buildOverrides(options))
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
  }, [baseUrl, options.fetchImpl, options.generateRequestId, shareToken]);

  return state;
}

function buildOverrides(options: {
  readonly fetchImpl?: FetchLike | undefined;
  readonly generateRequestId?: (() => string) | undefined;
}): Parameters<typeof getSharedPreview>[2] {
  const overrides: NonNullable<Parameters<typeof getSharedPreview>[2]> = {};
  if (options.fetchImpl !== undefined) {
    overrides.fetchImpl = options.fetchImpl;
  }
  if (options.generateRequestId !== undefined) {
    overrides.generateRequestId = options.generateRequestId;
  }
  return overrides;
}
