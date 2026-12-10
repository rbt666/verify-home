import { describe, expect, it } from "vitest";

import { ApiError, isForbiddenError, parseApiError, toDisplayError } from "./errors";
import { ApiErrorCode } from "@verify-home/shared";

describe("api error parser", () => {
  it("parses structured api error responses", () => {
    const error = parseApiError({
      status: 403,
      requestId: "fallback",
      body: {
        error: {
          code: ApiErrorCode.Forbidden,
          message: "Forbidden",
          requestId: "response-id"
        }
      }
    });

    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe(ApiErrorCode.Forbidden);
    expect(error.requestId).toBe("response-id");
    expect(isForbiddenError(error)).toBe(true);
  });

  it("falls back to status code for unstructured responses", () => {
    const error = parseApiError({
      status: 413,
      requestId: "req_large",
      body: { message: "large" }
    });

    expect(error.code).toBe(ApiErrorCode.PayloadTooLarge);
    expect(error.requestId).toBe("req_large");
  });

  it("normalizes display errors", () => {
    expect(toDisplayError("broken")).toEqual({ message: "broken" });
  });
});
