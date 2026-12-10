import {
  ReviewStatusValues,
  type ReviewStatus
} from "@verify-home/shared";

import { ReviewValidationError } from "./errors.js";

export const REVIEW_COMMENT_LIMITS = {
  maxLength: 2000
} as const;

export class ReviewStatusPolicy {
  public static assertValidStatus(status: string): asserts status is ReviewStatus {
    if (!ReviewStatusValues.includes(status as ReviewStatus)) {
      throw new ReviewValidationError("Review status is invalid.", [
        {
          field: "status",
          message: "Review status is invalid.",
          status
        }
      ]);
    }
  }
}

export class ReviewCommentPolicy {
  public static normalize(comment: string | null | undefined): string | undefined {
    if (comment === null || comment === undefined) {
      return undefined;
    }

    const normalized = comment.trim();
    if (normalized.length === 0) {
      return undefined;
    }

    if (normalized.length > REVIEW_COMMENT_LIMITS.maxLength) {
      throw new ReviewValidationError("Review comment is too long.", [
        {
          field: "comment",
          message: `Review comment must be ${REVIEW_COMMENT_LIMITS.maxLength} characters or fewer.`
        }
      ]);
    }

    return normalized;
  }
}
