import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useSharedPreview } from "./use-shared-preview";

describe("useSharedPreview", () => {
  it("loads shared preview with share token access", async () => {
    let shareTokenHeader: string | null = null;
    const fetchImpl = async (_input: string, init?: RequestInit) => {
      shareTokenHeader = new Headers(init?.headers).get("X-Share-Token");
      return new Response(
        JSON.stringify({
          id: "run-1",
          title: "Shared run",
          project: { id: "project-1", slug: "verify-home", name: "Verify Home" },
          requirement: { id: "req-1", key: "REQ-1", title: "Requirement" },
          reviewStatus: "pending",
          createdAt: "2026-07-07T01:02:03.000Z",
          steps: []
        }),
        { status: 200 }
      );
    };
    const generateRequestId = () => "req_shared";

    const { result } = renderHook(() =>
      useSharedPreview("vh_share_token", {
        baseUrl: "https://api.example.test",
        generateRequestId,
        fetchImpl
      })
    );

    await waitFor(() => {
      expect(result.current.status).toBe("success");
    });
    expect(shareTokenHeader).toBe("vh_share_token");
  });
});
