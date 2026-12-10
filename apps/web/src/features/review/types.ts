import { ReviewStatusValues, type ReviewStatus } from "@verify-home/shared";
import { z } from "zod";

export const REVIEW_COMMENT_MAX_LENGTH = 2000;

export const reviewSchema = z
  .object({
    id: z.string().min(1),
    runId: z.string().min(1),
    reviewerUserId: z.string().min(1),
    status: z.enum(ReviewStatusValues),
    comment: z.string().min(1).max(REVIEW_COMMENT_MAX_LENGTH).optional(),
    createdAt: z.string().datetime({ offset: true })
  })
  .strict();

export const latestReviewSchema = reviewSchema.nullable();

export const submitReviewInputSchema = z
  .object({
    status: z.enum(ReviewStatusValues),
    comment: z.string().max(REVIEW_COMMENT_MAX_LENGTH).optional()
  })
  .strict();

export type Review = z.infer<typeof reviewSchema>;

export interface SubmitReviewInput {
  readonly status: ReviewStatus;
  readonly comment?: string;
}
