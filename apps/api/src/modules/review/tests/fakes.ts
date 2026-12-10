import { ReviewStatus } from "@verify-home/shared";

import {
  cloneReview,
  type NewReviewRecord,
  type Review
} from "../domain/entities.js";
import type { ProjectPermissionPort } from "../ports/external-services.js";
import type {
  AuditWriteEvent,
  AuditWritePort,
  Clock,
  PreviewRunReviewPort,
  PreviewRunReviewTarget,
  ReviewRepository
} from "../ports/repositories.js";

export class FixedClock implements Clock {
  public constructor(private readonly fixedNow = new Date("2026-07-07T04:00:00.000Z")) {}

  public now(): Date {
    return new Date(this.fixedNow);
  }
}

export class FakeReviewRepository implements ReviewRepository {
  private readonly reviews = new Map<string, Review>();
  private nextId = 1;

  public async nextReviewId(): Promise<string> {
    const id = `review-${this.nextId}`;
    this.nextId += 1;
    return id;
  }

  public async create(input: NewReviewRecord): Promise<Review> {
    const review = cloneReview(input);
    this.reviews.set(review.id, review);
    return cloneReview(review);
  }

  public async findLatestByRun(runId: string): Promise<Review | null> {
    const latest = [...this.reviews.values()]
      .filter((review) => review.runId === runId)
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())[0];

    return latest === undefined ? null : cloneReview(latest);
  }

  public all(): readonly Review[] {
    return [...this.reviews.values()].map(cloneReview);
  }
}

export class FakePreviewRunReviewPort implements PreviewRunReviewPort {
  private readonly targets = new Map<string, PreviewRunReviewTarget>();
  public readonly updates: Array<{ runId: string; status: ReviewStatus; updatedAt: Date }> = [];

  public constructor(
    targets: readonly PreviewRunReviewTarget[] = [
      {
        id: "run-1",
        projectId: "project-1",
        reviewStatus: ReviewStatus.Pending
      }
    ]
  ) {
    targets.forEach((target) => {
      this.targets.set(target.id, { ...target });
    });
  }

  public async getReviewTarget(runId: string): Promise<PreviewRunReviewTarget | null> {
    const target = this.targets.get(runId);
    return target === undefined ? null : { ...target };
  }

  public async updateReviewStatus(
    runId: string,
    status: ReviewStatus,
    updatedAt: Date
  ): Promise<void> {
    const target = this.targets.get(runId);
    if (target === undefined) {
      throw new Error(`Preview run ${runId} was not found.`);
    }

    this.targets.set(runId, {
      ...target,
      reviewStatus: status
    });
    this.updates.push({
      runId,
      status,
      updatedAt: new Date(updatedAt)
    });
  }
}

export class FakeProjectPermissionPort implements ProjectPermissionPort {
  public denied = false;
  public readonly reviewAssertions: Array<{ userId: string; projectId: string }> = [];

  public async assertCanViewProject(userId: string, projectId: string): Promise<void> {
    void userId;
    void projectId;
  }

  public async assertCanReview(userId: string, projectId: string): Promise<void> {
    this.reviewAssertions.push({ userId, projectId });
    if (this.denied) {
      throw new Error("permission denied");
    }
  }

  public async assertCanManageToken(userId: string, projectId: string): Promise<void> {
    void userId;
    void projectId;
  }
}

export class FakeAuditWritePort implements AuditWritePort {
  public fail = false;
  public readonly events: AuditWriteEvent[] = [];

  public async write(event: AuditWriteEvent): Promise<void> {
    if (this.fail) {
      throw new Error("audit failed");
    }

    this.events.push(cloneAuditEvent(event));
  }
}

function cloneAuditEvent(event: AuditWriteEvent): AuditWriteEvent {
  return {
    projectId: event.projectId,
    actorUserId: event.actorUserId,
    action: event.action,
    resourceType: event.resourceType,
    resourceId: event.resourceId,
    ...(event.metadata !== undefined ? { metadata: event.metadata } : {})
  };
}
