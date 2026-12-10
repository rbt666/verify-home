import { describe, expect, it } from "vitest";

import { ReviewStatus } from "@verify-home/shared";

import { ReviewService } from "../../application/review.service.js";
import {
  ReviewRunNotFoundError,
  ReviewValidationError
} from "../../domain/errors.js";
import {
  FakeAuditWritePort,
  FakePreviewRunReviewPort,
  FakeProjectPermissionPort,
  FakeReviewRepository,
  FixedClock
} from "../fakes.js";

describe("ReviewService", () => {
  it("creates a review, syncs run status, and writes audit", async () => {
    const context = newReviewServiceContext();

    const review = await context.service.setReviewStatus(
      "run-1",
      {
        userId: "reviewer-1"
      },
      {
        status: ReviewStatus.Approved,
        comment: "  good to ship  "
      }
    );

    expect(review).toMatchObject({
      id: "review-1",
      runId: "run-1",
      reviewerUserId: "reviewer-1",
      status: ReviewStatus.Approved,
      comment: "good to ship",
      createdAt: new Date("2026-07-07T04:00:00.000Z")
    });
    expect(context.permissions.reviewAssertions).toEqual([
      {
        userId: "reviewer-1",
        projectId: "project-1"
      }
    ]);
    expect(context.previewRuns.updates).toEqual([
      {
        runId: "run-1",
        status: ReviewStatus.Approved,
        updatedAt: new Date("2026-07-07T04:00:00.000Z")
      }
    ]);
    expect(context.audit.events).toHaveLength(1);
    await expect(context.service.getLatestReview("run-1")).resolves.toMatchObject({
      id: "review-1"
    });
  });

  it("rejects users without review permission", async () => {
    const context = newReviewServiceContext();
    context.permissions.denied = true;

    await expect(
      context.service.setReviewStatus(
        "run-1",
        {
          userId: "viewer-1"
        },
        {
          status: ReviewStatus.Rejected
        }
      )
    ).rejects.toThrow("permission denied");

    expect(context.reviews.all()).toHaveLength(0);
    expect(context.previewRuns.updates).toHaveLength(0);
  });

  it("rejects missing preview runs", async () => {
    const context = newReviewServiceContext({
      previewRuns: new FakePreviewRunReviewPort([])
    });

    await expect(
      context.service.setReviewStatus(
        "run-missing",
        {
          userId: "reviewer-1"
        },
        {
          status: ReviewStatus.NeedsChanges
        }
      )
    ).rejects.toThrow(ReviewRunNotFoundError);
  });

  it("rejects invalid comments before writing", async () => {
    const context = newReviewServiceContext();

    await expect(
      context.service.setReviewStatus(
        "run-1",
        {
          userId: "reviewer-1"
        },
        {
          status: ReviewStatus.NeedsChanges,
          comment: "x".repeat(2001)
        }
      )
    ).rejects.toThrow(ReviewValidationError);

    expect(context.reviews.all()).toHaveLength(0);
  });

  it("does not block review submission when audit writing fails", async () => {
    const context = newReviewServiceContext();
    context.audit.fail = true;

    await expect(
      context.service.setReviewStatus(
        "run-1",
        {
          userId: "reviewer-1"
        },
        {
          status: ReviewStatus.NeedsChanges,
          comment: "needs copy update"
        }
      )
    ).resolves.toMatchObject({
      status: ReviewStatus.NeedsChanges
    });

    expect(context.previewRuns.updates).toHaveLength(1);
  });
});

function newReviewServiceContext(
  overrides: {
    previewRuns?: FakePreviewRunReviewPort;
  } = {}
): {
  service: ReviewService;
  reviews: FakeReviewRepository;
  previewRuns: FakePreviewRunReviewPort;
  permissions: FakeProjectPermissionPort;
  audit: FakeAuditWritePort;
} {
  const reviews = new FakeReviewRepository();
  const previewRuns = overrides.previewRuns ?? new FakePreviewRunReviewPort();
  const permissions = new FakeProjectPermissionPort();
  const audit = new FakeAuditWritePort();
  const service = new ReviewService({
    reviews,
    previewRuns,
    permissions,
    audit,
    clock: new FixedClock()
  });

  return {
    service,
    reviews,
    previewRuns,
    permissions,
    audit
  };
}
