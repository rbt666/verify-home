import { describe, expect, it } from "vitest";

import { ReviewStatus } from "@verify-home/shared";

import { ReviewValidationError } from "../../domain/errors.js";
import {
  REVIEW_COMMENT_LIMITS,
  ReviewCommentPolicy,
  ReviewStatusPolicy
} from "../../domain/policies.js";

describe("Review policies", () => {
  it("accepts known review statuses", () => {
    expect(() => ReviewStatusPolicy.assertValidStatus(ReviewStatus.Approved)).not.toThrow();
  });

  it("rejects unknown review statuses", () => {
    expect(() => ReviewStatusPolicy.assertValidStatus("done")).toThrow(ReviewValidationError);
  });

  it("normalizes optional comments", () => {
    expect(ReviewCommentPolicy.normalize("  looks good  ")).toBe("looks good");
    expect(ReviewCommentPolicy.normalize("   ")).toBeUndefined();
    expect(ReviewCommentPolicy.normalize(null)).toBeUndefined();
  });

  it("rejects comments over the length limit", () => {
    expect(() => ReviewCommentPolicy.normalize("x".repeat(REVIEW_COMMENT_LIMITS.maxLength + 1))).toThrow(
      ReviewValidationError
    );
  });
});
