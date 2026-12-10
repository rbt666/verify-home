import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createApiClient } from "../../../lib/api-client/client";
import { useSubmitReview } from "./use-submit-review";

describe("useSubmitReview", () => {
  it("submits review successfully", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      generateRequestId: () => "req_review",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            id: "review-1",
            runId: "run-1",
            reviewerUserId: "user-1",
            status: "approved",
            createdAt: "2026-07-07T01:02:03.000Z"
          }),
          { status: 200 }
        )
    });
    const { result } = renderHook(() => useSubmitReview("run-1", { client }));

    await act(async () => {
      await result.current.submit({ status: "approved" });
    });

    expect(result.current.state.status).toBe("success");
  });

  it("stores submission error", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      generateRequestId: () => "req_review_error",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: {
              code: "FORBIDDEN",
              message: "Forbidden"
            }
          }),
          { status: 403 }
        )
    });
    const { result } = renderHook(() => useSubmitReview("run-1", { client }));

    await act(async () => {
      await expect(result.current.submit({ status: "approved" })).rejects.toThrow("Forbidden");
    });

    expect(result.current.state.status).toBe("error");
  });
});
