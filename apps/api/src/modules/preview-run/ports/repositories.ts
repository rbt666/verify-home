import type {
  JsonObject,
  PageInfo,
  ReviewStatus,
  UploadStatus
} from "@verify-home/shared";

import type {
  NewPreviewRunRecord,
  PreviewRun,
  PreviewRunListItem
} from "../domain/entities.js";

export const IdempotencyKeyStatus = {
  InProgress: "in_progress",
  Succeeded: "succeeded",
  Failed: "failed"
} as const;

export type IdempotencyKeyStatus =
  (typeof IdempotencyKeyStatus)[keyof typeof IdempotencyKeyStatus];

export interface PreviewRunListFilter {
  readonly projectId: string;
  readonly requirementId?: string;
  readonly reviewStatus?: ReviewStatus;
  readonly page: number;
  readonly pageSize: number;
}

export interface PreviewRunListResult {
  readonly data: readonly PreviewRunListItem[];
  readonly pageInfo: PageInfo;
}

export interface PreviewRunRepository {
  nextRunId(): Promise<string>;
  nextRunNo(projectId: string, requirementId: string): Promise<number>;
  create(input: NewPreviewRunRecord): Promise<PreviewRun>;
  findById(runId: string): Promise<PreviewRun | null>;
  list(filter: PreviewRunListFilter): Promise<PreviewRunListResult>;
  updateUploadStatus(
    runId: string,
    status: UploadStatus,
    updatedAt: Date,
    summary?: string
  ): Promise<PreviewRun | null>;
  setCoverAsset(runId: string, coverAssetId: string, updatedAt: Date): Promise<PreviewRun | null>;
}

export interface IdempotencyRecord {
  readonly id: string;
  readonly projectId: string;
  readonly key: string;
  readonly requestHash: string | null;
  readonly status: IdempotencyKeyStatus;
  readonly responseRunId: string | null;
  readonly responseStatusCode: number | null;
  readonly responseBody?: JsonObject;
  readonly lockOwner: string | null;
  readonly lockedUntil: Date | null;
  readonly expiresAt: Date;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateIdempotencyRecordInput {
  readonly projectId: string;
  readonly key: string;
  readonly requestHash: string;
  readonly lockedUntil: Date;
  readonly expiresAt: Date;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface MarkIdempotencySucceededInput {
  readonly expectedLockOwner: string;
  readonly responseRunId: string;
  readonly responseStatusCode: number;
  readonly responseBody: JsonObject;
  readonly updatedAt: Date;
}

export interface MarkIdempotencyFailedInput {
  readonly expectedLockOwner: string;
  readonly updatedAt: Date;
}

export interface IdempotencyRepository {
  findByProjectAndKey(projectId: string, key: string): Promise<IdempotencyRecord | null>;
  createInProgress(input: CreateIdempotencyRecordInput): Promise<IdempotencyRecord>;
  updateInProgress(input: CreateIdempotencyRecordInput): Promise<IdempotencyRecord>;
  markSucceeded(
    projectId: string,
    key: string,
    input: MarkIdempotencySucceededInput
  ): Promise<IdempotencyRecord | null>;
  markFailed(
    projectId: string,
    key: string,
    input: MarkIdempotencyFailedInput
  ): Promise<IdempotencyRecord | null>;
}

export interface Clock {
  now(): Date;
}

export interface TransactionPort {
  run<TResult>(operation: () => Promise<TResult>): Promise<TResult>;
}
