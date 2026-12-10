import type { ReviewStatus } from "@verify-home/shared";

import type { Review } from "../domain/entities.js";
import { ReviewRunNotFoundError } from "../domain/errors.js";
import {
  ReviewCommentPolicy,
  ReviewStatusPolicy
} from "../domain/policies.js";
import type { ProjectPermissionPort } from "../ports/external-services.js";
import type {
  AuditWritePort,
  Clock,
  PreviewRunReviewPort,
  ReviewRepository
} from "../ports/repositories.js";

export interface ReviewActor {
  readonly userId: string;
}

export interface SetReviewStatusInput {
  readonly status: ReviewStatus;
  readonly comment?: string | null;
}

export interface ReviewServiceDependencies {
  readonly reviews: ReviewRepository;
  readonly previewRuns: PreviewRunReviewPort;
  readonly permissions: ProjectPermissionPort;
  readonly audit: AuditWritePort;
  readonly clock: Clock;
}

export class ReviewService {
  private readonly reviews: ReviewRepository;
  private readonly previewRuns: PreviewRunReviewPort;
  private readonly permissions: ProjectPermissionPort;
  private readonly audit: AuditWritePort;
  private readonly clock: Clock;

  public constructor(dependencies: ReviewServiceDependencies) {
    this.reviews = dependencies.reviews;
    this.previewRuns = dependencies.previewRuns;
    this.permissions = dependencies.permissions;
    this.audit = dependencies.audit;
    this.clock = dependencies.clock;
  }

  public async setReviewStatus(
    runId: string,
    actor: ReviewActor,
    input: SetReviewStatusInput
  ): Promise<Review> {
    ReviewStatusPolicy.assertValidStatus(input.status);
    const comment = ReviewCommentPolicy.normalize(input.comment);
    const target = await this.previewRuns.getReviewTarget(runId);

    if (target === null) {
      throw new ReviewRunNotFoundError(runId);
    }

    await this.permissions.assertCanReview(actor.userId, target.projectId);

    const review = await this.reviews.create({
      id: await this.reviews.nextReviewId(),
      runId,
      reviewerUserId: actor.userId,
      status: input.status,
      ...(comment !== undefined ? { comment } : {}),
      createdAt: this.clock.now()
    });

    await this.previewRuns.updateReviewStatus(runId, input.status, this.clock.now());
    await this.writeAudit({
      projectId: target.projectId,
      actorUserId: actor.userId,
      runId,
      status: input.status
    });

    return review;
  }

  public async getLatestReview(runId: string): Promise<Review | null> {
    return this.reviews.findLatestByRun(runId);
  }

  private async writeAudit(input: {
    readonly projectId: string;
    readonly actorUserId: string;
    readonly runId: string;
    readonly status: ReviewStatus;
  }): Promise<void> {
    try {
      await this.audit.write({
        projectId: input.projectId,
        actorUserId: input.actorUserId,
        action: "preview_run.review_status_set",
        resourceType: "preview_run",
        resourceId: input.runId,
        metadata: {
          status: input.status
        }
      });
    } catch {
      // Audit failures must be observable by the adapter layer, but they should not block review submission.
    }
  }
}
