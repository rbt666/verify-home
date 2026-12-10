import type { JsonObject, ReviewStatus } from "@verify-home/shared";

import type { NewReviewRecord, Review } from "../domain/entities.js";

export interface ReviewRepository {
  nextReviewId(): Promise<string>;
  create(input: NewReviewRecord): Promise<Review>;
  findLatestByRun(runId: string): Promise<Review | null>;
}

export interface PreviewRunReviewTarget {
  readonly id: string;
  readonly projectId: string;
  readonly reviewStatus: ReviewStatus;
}

export interface PreviewRunReviewPort {
  getReviewTarget(runId: string): Promise<PreviewRunReviewTarget | null>;
  updateReviewStatus(runId: string, status: ReviewStatus, updatedAt: Date): Promise<void>;
}

export interface AuditWriteEvent {
  readonly projectId: string;
  readonly actorUserId: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly metadata?: JsonObject;
}

export interface AuditWritePort {
  write(event: AuditWriteEvent): Promise<void>;
}

export interface Clock {
  now(): Date;
}
