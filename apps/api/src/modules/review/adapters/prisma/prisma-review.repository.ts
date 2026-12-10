import { randomUUID } from "node:crypto";

import {
  ReviewStatus,
  type ReviewStatus as SharedReviewStatus
} from "@verify-home/shared";

import {
  cloneReview,
  type NewReviewRecord,
  type Review
} from "../../domain/entities.js";
import type {
  PreviewRunReviewPort,
  PreviewRunReviewTarget,
  ReviewRepository
} from "../../ports/repositories.js";

type PrismaPreviewReviewStatus = "PENDING" | "APPROVED" | "REJECTED" | "NEEDS_CHANGES";

interface PrismaReviewRecord {
  readonly id: string;
  readonly runId: string;
  readonly reviewerUserId: string;
  readonly status: PrismaPreviewReviewStatus;
  readonly comment: string | null;
  readonly createdAt: Date;
}

interface PrismaReviewCreateData {
  readonly id: string;
  readonly runId: string;
  readonly reviewerUserId: string;
  readonly status: PrismaPreviewReviewStatus;
  readonly comment?: string;
  readonly createdAt: Date;
}

interface PrismaPreviewRunReviewRecord {
  readonly id: string;
  readonly projectId: string;
  readonly reviewStatus: PrismaPreviewReviewStatus;
}

export interface PrismaReviewClient {
  readonly review: {
    create(args: { readonly data: PrismaReviewCreateData }): Promise<PrismaReviewRecord>;
    findFirst(args: {
      readonly where: {
        readonly runId: string;
      };
      readonly orderBy: {
        readonly createdAt: "desc";
      };
    }): Promise<PrismaReviewRecord | null>;
  };
}

export interface PrismaPreviewRunReviewClient {
  readonly previewRun: {
    findUnique(args: {
      readonly where: {
        readonly id: string;
      };
      readonly select: {
        readonly id: true;
        readonly projectId: true;
        readonly reviewStatus: true;
      };
    }): Promise<PrismaPreviewRunReviewRecord | null>;
    update(args: {
      readonly where: {
        readonly id: string;
      };
      readonly data: {
        readonly reviewStatus: PrismaPreviewReviewStatus;
        readonly updatedAt: Date;
      };
    }): Promise<PrismaPreviewRunReviewRecord>;
  };
}

export class PrismaReviewRepository implements ReviewRepository {
  public constructor(private readonly prisma: PrismaReviewClient) {}

  public async nextReviewId(): Promise<string> {
    return randomUUID();
  }

  public async create(input: NewReviewRecord): Promise<Review> {
    const data: Mutable<PrismaReviewCreateData> = {
      id: input.id,
      runId: input.runId,
      reviewerUserId: input.reviewerUserId,
      status: toPrismaReviewStatus(input.status),
      createdAt: input.createdAt
    };

    assignDefined(data, "comment", input.comment);

    const created = await this.prisma.review.create({
      data
    });

    return toDomainReview(created);
  }

  public async findLatestByRun(runId: string): Promise<Review | null> {
    const review = await this.prisma.review.findFirst({
      where: {
        runId
      },
      orderBy: {
        createdAt: "desc"
      }
    });

    return review === null ? null : toDomainReview(review);
  }
}

export class PrismaPreviewRunReviewPort implements PreviewRunReviewPort {
  public constructor(private readonly prisma: PrismaPreviewRunReviewClient) {}

  public async getReviewTarget(runId: string): Promise<PreviewRunReviewTarget | null> {
    const run = await this.prisma.previewRun.findUnique({
      where: {
        id: runId
      },
      select: {
        id: true,
        projectId: true,
        reviewStatus: true
      }
    });

    return run === null
      ? null
      : {
          id: run.id,
          projectId: run.projectId,
          reviewStatus: fromPrismaReviewStatus(run.reviewStatus)
        };
  }

  public async updateReviewStatus(
    runId: string,
    status: SharedReviewStatus,
    updatedAt: Date
  ): Promise<void> {
    await this.prisma.previewRun.update({
      where: {
        id: runId
      },
      data: {
        reviewStatus: toPrismaReviewStatus(status),
        updatedAt
      }
    });
  }
}

function toDomainReview(record: PrismaReviewRecord): Review {
  const review: Mutable<Review> = {
    id: record.id,
    runId: record.runId,
    reviewerUserId: record.reviewerUserId,
    status: fromPrismaReviewStatus(record.status),
    createdAt: new Date(record.createdAt)
  };

  assignDefined(review, "comment", record.comment ?? undefined);

  return cloneReview(review);
}

function toPrismaReviewStatus(status: SharedReviewStatus): PrismaPreviewReviewStatus {
  switch (status) {
    case ReviewStatus.Pending:
      return "PENDING";
    case ReviewStatus.Approved:
      return "APPROVED";
    case ReviewStatus.Rejected:
      return "REJECTED";
    case ReviewStatus.NeedsChanges:
      return "NEEDS_CHANGES";
  }
}

function fromPrismaReviewStatus(status: PrismaPreviewReviewStatus): SharedReviewStatus {
  switch (status) {
    case "PENDING":
      return ReviewStatus.Pending;
    case "APPROVED":
      return ReviewStatus.Approved;
    case "REJECTED":
      return ReviewStatus.Rejected;
    case "NEEDS_CHANGES":
      return ReviewStatus.NeedsChanges;
  }
}

type Mutable<TValue> = {
  -readonly [TKey in keyof TValue]: TValue[TKey];
};

function assignDefined<TTarget, TKey extends keyof TTarget>(
  target: TTarget,
  key: TKey,
  value: TTarget[TKey] | undefined
): void {
  if (value !== undefined) {
    target[key] = value;
  }
}
