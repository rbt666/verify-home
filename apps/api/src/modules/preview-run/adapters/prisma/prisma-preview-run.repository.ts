import { randomUUID } from "node:crypto";

import {
  ReviewStatus,
  SourceType,
  UploadStatus,
  type Environment,
  type JsonObject,
  type ReviewStatus as SharedReviewStatus,
  type SourceType as SharedSourceType,
  type UploadStatus as SharedUploadStatus
} from "@verify-home/shared";

import {
  clonePreviewRun,
  toPreviewRunListItem,
  type NewPreviewRunRecord,
  type PreviewRun
} from "../../domain/entities.js";
import type {
  PreviewRunListFilter,
  PreviewRunListResult,
  PreviewRunRepository
} from "../../ports/repositories.js";

type PrismaPreviewUploadStatus =
  | "CREATED"
  | "UPLOADING"
  | "PROCESSING"
  | "READY"
  | "FAILED"
  | "EXPIRED"
  | "DELETED";

type PrismaPreviewReviewStatus = "PENDING" | "APPROVED" | "REJECTED" | "NEEDS_CHANGES";
type PrismaPreviewSourceType = "MANUAL" | "PLAYWRIGHT" | "CYPRESS" | "APP_SDK" | "OTHER";

interface PrismaPreviewRunRecord {
  readonly id: string;
  readonly projectId: string;
  readonly requirementId: string;
  readonly runNo: number;
  readonly title: string;
  readonly uploadStatus: PrismaPreviewUploadStatus;
  readonly reviewStatus: PrismaPreviewReviewStatus;
  readonly environment: string | null;
  readonly sourceType: PrismaPreviewSourceType;
  readonly sourceName: string | null;
  readonly branch: string | null;
  readonly commitSha: string | null;
  readonly buildNumber: string | null;
  readonly appVersion: string | null;
  readonly deviceInfo: JsonObject | null;
  readonly extraMetadata: JsonObject | null;
  readonly summary: string | null;
  readonly reportMarkdown: string | null;
  readonly coverAssetId: string | null;
  readonly stepCount: number;
  readonly createdByUserId: string | null;
  readonly createdByTokenId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

interface PrismaPreviewRunCreateData {
  readonly id: string;
  readonly projectId: string;
  readonly requirementId: string;
  readonly runNo: number;
  readonly title: string;
  readonly uploadStatus: PrismaPreviewUploadStatus;
  readonly reviewStatus: PrismaPreviewReviewStatus;
  readonly environment?: string;
  readonly sourceType: PrismaPreviewSourceType;
  readonly sourceName?: string;
  readonly branch?: string;
  readonly commitSha?: string;
  readonly buildNumber?: string;
  readonly appVersion?: string;
  readonly deviceInfo?: JsonObject;
  readonly extraMetadata?: JsonObject;
  readonly summary?: string;
  readonly reportMarkdown?: string;
  readonly coverAssetId?: string;
  readonly stepCount: number;
  readonly createdByUserId?: string;
  readonly createdByTokenId?: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

interface PrismaPreviewRunUpdateData {
  readonly uploadStatus?: PrismaPreviewUploadStatus;
  readonly summary?: string;
  readonly coverAssetId?: string;
  readonly updatedAt: Date;
}

interface PrismaPreviewRunWhere {
  readonly projectId?: string;
  readonly requirementId?: string;
  readonly reviewStatus?: PrismaPreviewReviewStatus;
}

export interface PrismaPreviewRunClient {
  readonly previewRun: {
    aggregate(args: {
      readonly where: {
        readonly projectId: string;
        readonly requirementId: string;
      };
      readonly _max: {
        readonly runNo: true;
      };
    }): Promise<{
      readonly _max: {
        readonly runNo: number | null;
      };
    }>;
    create(args: { readonly data: PrismaPreviewRunCreateData }): Promise<PrismaPreviewRunRecord>;
    findUnique(args: {
      readonly where: {
        readonly id: string;
      };
    }): Promise<PrismaPreviewRunRecord | null>;
    findMany(args: {
      readonly where: PrismaPreviewRunWhere;
      readonly orderBy: {
        readonly createdAt: "desc";
      };
      readonly skip: number;
      readonly take: number;
    }): Promise<PrismaPreviewRunRecord[]>;
    count(args: {
      readonly where: PrismaPreviewRunWhere;
    }): Promise<number>;
    update(args: {
      readonly where: {
        readonly id: string;
      };
      readonly data: PrismaPreviewRunUpdateData;
    }): Promise<PrismaPreviewRunRecord>;
  };
}

export class PrismaPreviewRunRepository implements PreviewRunRepository {
  public constructor(private readonly prisma: PrismaPreviewRunClient) {}

  public async nextRunId(): Promise<string> {
    return randomUUID();
  }

  public async nextRunNo(projectId: string, requirementId: string): Promise<number> {
    const result = await this.prisma.previewRun.aggregate({
      where: {
        projectId,
        requirementId
      },
      _max: {
        runNo: true
      }
    });

    return (result._max.runNo ?? 0) + 1;
  }

  public async create(input: NewPreviewRunRecord): Promise<PreviewRun> {
    const created = await this.prisma.previewRun.create({
      data: toPrismaCreateData(input)
    });

    return toDomainPreviewRun(created);
  }

  public async findById(runId: string): Promise<PreviewRun | null> {
    const run = await this.prisma.previewRun.findUnique({
      where: {
        id: runId
      }
    });

    return run === null ? null : toDomainPreviewRun(run);
  }

  public async list(filter: PreviewRunListFilter): Promise<PreviewRunListResult> {
    const where: PrismaPreviewRunWhere = {
      projectId: filter.projectId,
      ...(filter.requirementId !== undefined ? { requirementId: filter.requirementId } : {}),
      ...(filter.reviewStatus !== undefined
        ? { reviewStatus: toPrismaReviewStatus(filter.reviewStatus) }
        : {})
    };
    const skip = (filter.page - 1) * filter.pageSize;
    const [runs, total] = await Promise.all([
      this.prisma.previewRun.findMany({
        where,
        orderBy: {
          createdAt: "desc"
        },
        skip,
        take: filter.pageSize
      }),
      this.prisma.previewRun.count({
        where
      })
    ]);

    return {
      data: runs.map(toDomainPreviewRun).map(toPreviewRunListItem),
      pageInfo: {
        page: filter.page,
        pageSize: filter.pageSize,
        total,
        hasNextPage: skip + runs.length < total
      }
    };
  }

  public async updateUploadStatus(
    runId: string,
    status: SharedUploadStatus,
    updatedAt: Date,
    summary?: string
  ): Promise<PreviewRun | null> {
    const data: PrismaPreviewRunUpdateData = {
      uploadStatus: toPrismaUploadStatus(status),
      updatedAt
    };

    assignDefined(data, "summary", summary);

    try {
      const updated = await this.prisma.previewRun.update({
        where: {
          id: runId
        },
        data
      });

      return toDomainPreviewRun(updated);
    } catch {
      return null;
    }
  }

  public async setCoverAsset(
    runId: string,
    coverAssetId: string,
    updatedAt: Date
  ): Promise<PreviewRun | null> {
    try {
      const updated = await this.prisma.previewRun.update({
        where: {
          id: runId
        },
        data: {
          coverAssetId,
          updatedAt
        }
      });

      return toDomainPreviewRun(updated);
    } catch {
      return null;
    }
  }
}

function toPrismaCreateData(run: NewPreviewRunRecord): PrismaPreviewRunCreateData {
  const data: Mutable<PrismaPreviewRunCreateData> = {
    id: run.id,
    projectId: run.projectId,
    requirementId: run.requirementId,
    runNo: run.runNo,
    title: run.title,
    uploadStatus: toPrismaUploadStatus(run.uploadStatus),
    reviewStatus: toPrismaReviewStatus(run.reviewStatus),
    sourceType: toPrismaSourceType(run.sourceType),
    stepCount: run.stepCount,
    createdAt: new Date(run.createdAt),
    updatedAt: new Date(run.updatedAt)
  };

  assignDefined(data, "environment", run.environment);
  assignDefined(data, "sourceName", run.sourceName);
  assignDefined(data, "branch", run.branch);
  assignDefined(data, "commitSha", run.commitSha);
  assignDefined(data, "buildNumber", run.buildNumber);
  assignDefined(data, "appVersion", run.appVersion);
  assignDefined(data, "deviceInfo", run.deviceInfo);
  assignDefined(data, "extraMetadata", run.extraMetadata);
  assignDefined(data, "summary", run.summary);
  assignDefined(data, "reportMarkdown", run.reportMarkdown);
  assignDefined(data, "coverAssetId", run.coverAssetId);
  assignDefined(data, "createdByUserId", run.createdByUserId);
  assignDefined(data, "createdByTokenId", run.createdByTokenId);

  return data;
}

function toDomainPreviewRun(record: PrismaPreviewRunRecord): PreviewRun {
  const run: Mutable<PreviewRun> = {
    id: record.id,
    projectId: record.projectId,
    requirementId: record.requirementId,
    runNo: record.runNo,
    title: record.title,
    uploadStatus: fromPrismaUploadStatus(record.uploadStatus),
    reviewStatus: fromPrismaReviewStatus(record.reviewStatus),
    sourceType: fromPrismaSourceType(record.sourceType),
    stepCount: record.stepCount,
    createdAt: new Date(record.createdAt),
    updatedAt: new Date(record.updatedAt)
  };

  assignDefined(run, "environment", record.environment === null ? undefined : (record.environment as Environment));
  assignDefined(run, "sourceName", record.sourceName ?? undefined);
  assignDefined(run, "branch", record.branch ?? undefined);
  assignDefined(run, "commitSha", record.commitSha ?? undefined);
  assignDefined(run, "buildNumber", record.buildNumber ?? undefined);
  assignDefined(run, "appVersion", record.appVersion ?? undefined);
  assignDefined(run, "deviceInfo", record.deviceInfo ?? undefined);
  assignDefined(run, "extraMetadata", record.extraMetadata ?? undefined);
  assignDefined(run, "summary", record.summary ?? undefined);
  assignDefined(run, "reportMarkdown", record.reportMarkdown ?? undefined);
  assignDefined(run, "coverAssetId", record.coverAssetId ?? undefined);
  assignDefined(run, "createdByUserId", record.createdByUserId ?? undefined);
  assignDefined(run, "createdByTokenId", record.createdByTokenId ?? undefined);

  return clonePreviewRun(run);
}

function toPrismaUploadStatus(status: SharedUploadStatus): PrismaPreviewUploadStatus {
  switch (status) {
    case UploadStatus.Created:
      return "CREATED";
    case UploadStatus.Uploading:
      return "UPLOADING";
    case UploadStatus.Processing:
      return "PROCESSING";
    case UploadStatus.Ready:
      return "READY";
    case UploadStatus.Failed:
      return "FAILED";
    case UploadStatus.Expired:
      return "EXPIRED";
    case UploadStatus.Deleted:
      return "DELETED";
  }
}

function fromPrismaUploadStatus(status: PrismaPreviewUploadStatus): SharedUploadStatus {
  switch (status) {
    case "CREATED":
      return UploadStatus.Created;
    case "UPLOADING":
      return UploadStatus.Uploading;
    case "PROCESSING":
      return UploadStatus.Processing;
    case "READY":
      return UploadStatus.Ready;
    case "FAILED":
      return UploadStatus.Failed;
    case "EXPIRED":
      return UploadStatus.Expired;
    case "DELETED":
      return UploadStatus.Deleted;
  }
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

function toPrismaSourceType(sourceType: SharedSourceType): PrismaPreviewSourceType {
  switch (sourceType) {
    case SourceType.Manual:
      return "MANUAL";
    case SourceType.Playwright:
      return "PLAYWRIGHT";
    case SourceType.Cypress:
      return "CYPRESS";
    case SourceType.AppSdk:
      return "APP_SDK";
    case SourceType.Other:
      return "OTHER";
  }
}

function fromPrismaSourceType(sourceType: PrismaPreviewSourceType): SharedSourceType {
  switch (sourceType) {
    case "MANUAL":
      return SourceType.Manual;
    case "PLAYWRIGHT":
      return SourceType.Playwright;
    case "CYPRESS":
      return SourceType.Cypress;
    case "APP_SDK":
      return SourceType.AppSdk;
    case "OTHER":
      return SourceType.Other;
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
