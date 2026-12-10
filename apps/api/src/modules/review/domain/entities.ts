import type { ReviewStatus } from "@verify-home/shared";

export interface Review {
  readonly id: string;
  readonly runId: string;
  readonly reviewerUserId: string;
  readonly status: ReviewStatus;
  readonly comment?: string;
  readonly createdAt: Date;
}

export type NewReviewRecord = Review;

export function cloneReview(review: Review): Review {
  return {
    ...review,
    createdAt: new Date(review.createdAt)
  };
}
