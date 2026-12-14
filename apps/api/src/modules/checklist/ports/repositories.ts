import type {
  ChecklistItemResultStatus,
  ChecklistPushInput,
  JsonObject
} from "@verify-home/shared";

import type {
  ChecklistDetail,
  ChecklistItemContext,
  ChecklistItemResult
} from "../domain/entities.js";

export interface ImportChecklistInput {
  readonly projectId: string;
  readonly requirementId: string;
  readonly payload: ChecklistPushInput;
  /** 与 payload.groups[].items[] 顺序一致的内容指纹。 */
  readonly contentHashes: readonly (readonly string[])[];
  readonly createdByTokenId?: string;
  readonly now: Date;
}

/** 结构更新后不再被任何条目引用的截图，调用方负责删对象存储。 */
export interface OrphanedScreenshot {
  readonly assetId: string;
  readonly storageKey: string;
  readonly thumbnailStorageKey?: string;
}

export interface ImportChecklistResult {
  readonly checklistId: string;
  readonly slug: string;
  readonly created: boolean;
  readonly itemCount: number;
  readonly keptResultCount: number;
  readonly resetResultCount: number;
  readonly orphanedScreenshots: readonly OrphanedScreenshot[];
}

export interface UpdateResultInput {
  readonly itemId: string;
  readonly expectedVersion: number;
  readonly status?: ChecklistItemResultStatus;
  readonly note?: string | null;
  readonly userId: string;
  readonly now: Date;
}

export interface ChecklistRepository {
  findDetailByProjectAndSlug(
    projectId: string,
    slug: string
  ): Promise<ChecklistDetail | null>;
  findItemContext(itemId: string): Promise<ChecklistItemContext | null>;
  importChecklist(input: ImportChecklistInput): Promise<ImportChecklistResult>;
  /** 版本不匹配时返回 null，调用方据此抛冲突并回吐当前版本。 */
  updateResult(input: UpdateResultInput): Promise<ChecklistItemResult | null>;
  findResultByItemId(itemId: string): Promise<ChecklistItemResult | null>;
  findChecklistIdByResultId(resultId: string): Promise<string | null>;
  markSubmitted(checklistId: string, roundId: string, userId: string, now: Date): Promise<boolean>;
  /** 结果或结构变化后，「已跑完」不再成立。 */
  clearSubmission(checklistId: string, now: Date): Promise<void>;
}

export const IdempotencyKeyStatus = {
  InProgress: "in_progress",
  Succeeded: "succeeded",
  Failed: "failed"
} as const;

export type IdempotencyKeyStatus =
  (typeof IdempotencyKeyStatus)[keyof typeof IdempotencyKeyStatus];

export interface ChecklistIdempotencyRecord {
  readonly projectId: string;
  readonly key: string;
  readonly requestHash: string | null;
  readonly status: IdempotencyKeyStatus;
  readonly responseChecklistId: string | null;
  readonly responseStatusCode: number | null;
  readonly responseBody: JsonObject | null;
  readonly lockOwner: string | null;
  readonly lockedUntil: Date | null;
  readonly expiresAt: Date;
}

export interface ReserveIdempotencyInput {
  readonly projectId: string;
  readonly key: string;
  readonly requestHash: string;
  readonly lockOwner: string;
  readonly lockedUntil: Date;
  readonly expiresAt: Date;
  readonly now: Date;
}

export interface MarkIdempotencySucceededInput {
  readonly expectedLockOwner: string;
  readonly responseChecklistId: string;
  readonly responseStatusCode: number;
  readonly responseBody: JsonObject;
  readonly now: Date;
}

export interface ChecklistIdempotencyRepository {
  findByProjectAndKey(
    projectId: string,
    key: string
  ): Promise<ChecklistIdempotencyRecord | null>;
  /**
   * 原子占用 key：新建记录，或抢占一条已失败/已过期/锁超时的旧记录。
   * 返回 false 表示别的请求正持锁，调用方应拒绝本次执行。
   */
  reserve(input: ReserveIdempotencyInput): Promise<boolean>;
  markSucceeded(
    projectId: string,
    key: string,
    input: MarkIdempotencySucceededInput
  ): Promise<boolean>;
  markFailed(projectId: string, key: string, expectedLockOwner: string, now: Date): Promise<boolean>;
}

export interface Clock {
  now(): Date;
}

export interface TransactionPort {
  run<TResult>(operation: () => Promise<TResult>): Promise<TResult>;
}
