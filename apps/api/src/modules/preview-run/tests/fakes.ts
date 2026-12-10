import { ReviewStatus, SourceType, UploadStatus, type JsonObject } from "@verify-home/shared";

import { AssetStatus, type ScreenshotAsset } from "../../asset/domain/index.js";
import type { SignedAssetUrl, StoreScreenshotInput } from "../../asset/application/index.js";
import { PreviewStep, type PreviewStepProps } from "../../preview-step/domain/entities.js";
import type {
  PreviewStepCreateInput,
  PreviewStepReadPort,
  PreviewStepWritePort
} from "../../preview-step/ports/preview-step-repository.js";
import type { ProjectPermissionPort } from "../../project/ports/project-permission.port.js";
import {
  clonePreviewRun,
  toPreviewRunListItem,
  type NewPreviewRunRecord,
  type PreviewRun
} from "../domain/entities.js";
import type {
  AssetReadPort,
  AssetWritePort
} from "../ports/external-services.js";
import {
  IdempotencyKeyStatus,
  type Clock,
  type CreateIdempotencyRecordInput,
  type IdempotencyRecord,
  type IdempotencyRepository,
  type MarkIdempotencyFailedInput,
  type MarkIdempotencySucceededInput,
  type PreviewRunListFilter,
  type PreviewRunListResult,
  type PreviewRunRepository,
  type TransactionPort
} from "../ports/repositories.js";

export class FixedClock implements Clock {
  public constructor(private readonly fixedNow = new Date("2026-07-07T01:00:00.000Z")) {}

  public now(): Date {
    return new Date(this.fixedNow);
  }
}

export class NoopTransactionPort implements TransactionPort {
  public async run<TResult>(operation: () => Promise<TResult>): Promise<TResult> {
    return operation();
  }
}

export class FakePreviewRunRepository implements PreviewRunRepository {
  private readonly runs = new Map<string, PreviewRun>();
  private nextId = 1;

  public async nextRunId(): Promise<string> {
    const id = `run-${this.nextId}`;
    this.nextId += 1;
    return id;
  }

  public async nextRunNo(projectId: string, requirementId: string): Promise<number> {
    const existingRuns = [...this.runs.values()].filter(
      (run) => run.projectId === projectId && run.requirementId === requirementId
    );

    return Math.max(0, ...existingRuns.map((run) => run.runNo)) + 1;
  }

  public async create(input: NewPreviewRunRecord): Promise<PreviewRun> {
    if (this.runs.has(input.id)) {
      throw new Error(`Duplicate preview run ${input.id}.`);
    }

    const run = clonePreviewRun(input);
    this.runs.set(run.id, run);
    return clonePreviewRun(run);
  }

  public async findById(runId: string): Promise<PreviewRun | null> {
    const run = this.runs.get(runId);
    return run === undefined ? null : clonePreviewRun(run);
  }

  public async list(filter: PreviewRunListFilter): Promise<PreviewRunListResult> {
    const filtered = [...this.runs.values()]
      .filter((run) => run.projectId === filter.projectId)
      .filter((run) => filter.requirementId === undefined || run.requirementId === filter.requirementId)
      .filter((run) => filter.reviewStatus === undefined || run.reviewStatus === filter.reviewStatus)
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
    const start = (filter.page - 1) * filter.pageSize;
    const data = filtered.slice(start, start + filter.pageSize).map(toPreviewRunListItem);

    return {
      data,
      pageInfo: {
        page: filter.page,
        pageSize: filter.pageSize,
        total: filtered.length,
        hasNextPage: start + data.length < filtered.length
      }
    };
  }

  public async updateUploadStatus(
    runId: string,
    status: UploadStatus,
    updatedAt: Date,
    summary?: string
  ): Promise<PreviewRun | null> {
    const existing = this.runs.get(runId);
    if (existing === undefined) {
      return null;
    }

    const updated = clonePreviewRun({
      ...existing,
      uploadStatus: status,
      ...(summary !== undefined ? { summary } : {}),
      updatedAt
    });

    this.runs.set(runId, updated);
    return clonePreviewRun(updated);
  }

  public async setCoverAsset(
    runId: string,
    coverAssetId: string,
    updatedAt: Date
  ): Promise<PreviewRun | null> {
    const existing = this.runs.get(runId);
    if (existing === undefined) {
      return null;
    }

    const updated = clonePreviewRun({
      ...existing,
      coverAssetId,
      updatedAt
    });
    this.runs.set(runId, updated);
    return clonePreviewRun(updated);
  }

  public all(): readonly PreviewRun[] {
    return [...this.runs.values()].map(clonePreviewRun);
  }
}

export class FakeIdempotencyRepository implements IdempotencyRepository {
  private readonly records = new Map<string, IdempotencyRecord>();
  private nextId = 1;

  public async findByProjectAndKey(
    projectId: string,
    key: string
  ): Promise<IdempotencyRecord | null> {
    return cloneIdempotencyRecordOrNull(this.records.get(toIdempotencyMapKey(projectId, key)));
  }

  public async createInProgress(
    input: CreateIdempotencyRecordInput
  ): Promise<IdempotencyRecord> {
    const mapKey = toIdempotencyMapKey(input.projectId, input.key);
    if (this.records.has(mapKey)) {
      throw new Error(`Duplicate idempotency key ${input.key}.`);
    }

    const record: IdempotencyRecord = {
      id: `idempotency-${this.nextId}`,
      projectId: input.projectId,
      key: input.key,
      requestHash: input.requestHash,
      status: IdempotencyKeyStatus.InProgress,
      responseRunId: null,
      responseStatusCode: null,
      lockOwner: `lock-${this.nextId}`,
      lockedUntil: new Date(input.lockedUntil),
      expiresAt: new Date(input.expiresAt),
      createdAt: new Date(input.createdAt),
      updatedAt: new Date(input.updatedAt)
    };

    this.nextId += 1;
    this.records.set(mapKey, cloneIdempotencyRecord(record));
    return cloneIdempotencyRecord(record);
  }

  public async updateInProgress(
    input: CreateIdempotencyRecordInput
  ): Promise<IdempotencyRecord> {
    const existing = this.records.get(toIdempotencyMapKey(input.projectId, input.key));
    if (existing === undefined) {
      return this.createInProgress(input);
    }

    const updated: IdempotencyRecord = {
      ...existing,
      requestHash: input.requestHash,
      status: IdempotencyKeyStatus.InProgress,
      responseRunId: null,
      responseStatusCode: null,
      lockOwner: `lock-${this.nextId}`,
      lockedUntil: new Date(input.lockedUntil),
      expiresAt: new Date(input.expiresAt),
      updatedAt: new Date(input.updatedAt)
    };

    this.nextId += 1;
    this.records.set(toIdempotencyMapKey(input.projectId, input.key), cloneIdempotencyRecord(updated));
    return cloneIdempotencyRecord(updated);
  }

  public async markSucceeded(
    projectId: string,
    key: string,
    input: MarkIdempotencySucceededInput
  ): Promise<IdempotencyRecord | null> {
    return this.updateLockedRecord(projectId, key, input.expectedLockOwner, {
      status: IdempotencyKeyStatus.Succeeded,
      responseRunId: input.responseRunId,
      responseStatusCode: input.responseStatusCode,
      responseBody: input.responseBody,
      lockOwner: null,
      lockedUntil: null,
      updatedAt: input.updatedAt
    });
  }

  public async markFailed(
    projectId: string,
    key: string,
    input: MarkIdempotencyFailedInput
  ): Promise<IdempotencyRecord | null> {
    return this.updateLockedRecord(projectId, key, input.expectedLockOwner, {
      status: IdempotencyKeyStatus.Failed,
      lockOwner: null,
      lockedUntil: null,
      updatedAt: input.updatedAt
    });
  }

  public all(): readonly IdempotencyRecord[] {
    return [...this.records.values()].map(cloneIdempotencyRecord);
  }

  private async updateLockedRecord(
    projectId: string,
    key: string,
    expectedLockOwner: string,
    patch: Partial<IdempotencyRecord>
  ): Promise<IdempotencyRecord | null> {
    const mapKey = toIdempotencyMapKey(projectId, key);
    const existing = this.records.get(mapKey);
    if (existing === undefined) {
      throw new Error(`Idempotency key ${key} was not found.`);
    }

    if (
      existing.status !== IdempotencyKeyStatus.InProgress ||
      existing.lockOwner !== expectedLockOwner
    ) {
      return null;
    }

    return this.updateExisting(projectId, key, patch);
  }

  private async updateExisting(
    projectId: string,
    key: string,
    patch: Partial<IdempotencyRecord>
  ): Promise<IdempotencyRecord> {
    const mapKey = toIdempotencyMapKey(projectId, key);
    const existing = this.records.get(mapKey);
    if (existing === undefined) {
      throw new Error(`Idempotency key ${key} was not found.`);
    }

    const updated = cloneIdempotencyRecord({
      ...existing,
      ...patch
    });

    this.records.set(mapKey, updated);
    return cloneIdempotencyRecord(updated);
  }
}

export class FakeAssetPort implements AssetWritePort, AssetReadPort {
  private readonly assets = new Map<string, ScreenshotAsset>();
  public readonly storedInputs: StoreScreenshotInput[] = [];
  public failOnStore = false;
  private nextId = 1;

  public async storeScreenshot(input: StoreScreenshotInput): Promise<{ asset: ScreenshotAsset }> {
    this.storedInputs.push({
      ...input,
      body: input.body instanceof ArrayBuffer ? input.body.slice(0) : new Uint8Array(input.body)
    });

    if (this.failOnStore) {
      throw new Error("asset storage failed");
    }

    if (input.owner.kind !== "preview-step") {
      throw new Error("FakeAssetPort only serves preview-step screenshots");
    }
    const { runId, stepIndex } = input.owner;

    const asset: ScreenshotAsset = {
      id: `asset-${this.nextId}`,
      projectId: input.projectId,
      runId,
      storageBucket: "test-bucket",
      storageKey: `projects/${input.projectId}/runs/${runId}/steps/${stepIndex}/asset-${this.nextId}.png`,
      ...(input.originalFilename !== undefined ? { originalFilename: input.originalFilename } : {}),
      contentType: input.contentType,
      byteSize: toBytes(input.body).byteLength,
      width: 1280,
      height: 720,
      sha256: `sha-${this.nextId}`,
      status: AssetStatus.Uploaded,
      createdAt: new Date("2026-07-07T01:00:00.000Z")
    };

    this.nextId += 1;
    this.assets.set(asset.id, cloneAsset(asset));
    return {
      asset: cloneAsset(asset)
    };
  }

  public async getSignedUrl(assetId: string): Promise<SignedAssetUrl> {
    const asset = this.assets.get(assetId);
    if (asset === undefined) {
      throw new Error(`Asset ${assetId} was not found.`);
    }

    const signedUrl: Mutable<SignedAssetUrl> = {
      assetId,
      url: `https://assets.example.test/${assetId}`,
      originalUrl: `https://assets.example.test/${assetId}/original`,
      expiresAt: new Date("2026-07-07T02:00:00.000Z"),
      contentType: asset.contentType
    };

    assignDefined(signedUrl, "width", asset.width);
    assignDefined(signedUrl, "height", asset.height);

    return signedUrl;
  }

  public async getAssetsByRun(runId: string): Promise<readonly ScreenshotAsset[]> {
    return [...this.assets.values()]
      .filter((asset) => asset.runId === runId)
      .map(cloneAsset);
  }
}

export class FakePreviewStepPort implements PreviewStepWritePort, PreviewStepReadPort {
  private readonly stepsByRunId = new Map<string, PreviewStep[]>();
  public failOnCreate = false;
  private nextId = 1;

  public async createSteps(
    runId: string,
    steps: readonly PreviewStepCreateInput[]
  ): Promise<readonly PreviewStep[]> {
    if (this.failOnCreate) {
      throw new Error("step creation failed");
    }

    const created = steps.map((step) => this.createStep(runId, step));
    this.stepsByRunId.set(runId, created);
    return created.map((step) => PreviewStep.fromPersistence(step.toSnapshot()));
  }

  public async listSteps(runId: string): Promise<readonly PreviewStep[]> {
    return (this.stepsByRunId.get(runId) ?? []).map((step) =>
      PreviewStep.fromPersistence(step.toSnapshot())
    );
  }

  private createStep(runId: string, step: PreviewStepCreateInput): PreviewStep {
    const props: Mutable<PreviewStepProps> = {
      id: `step-${this.nextId}`,
      runId,
      stepIndex: step.stepIndex,
      createdAt: new Date("2026-07-07T01:00:00.000Z")
    };

    this.nextId += 1;
    assignDefined(props, "clientStepId", step.clientStepId);
    assignDefined(props, "title", step.title);
    assignDefined(props, "action", step.action);
    assignDefined(props, "description", step.description);
    assignDefined(props, "pageName", step.pageName);
    assignDefined(props, "pageUrl", step.pageUrl);
    assignDefined(props, "screenshotAssetId", step.screenshotAssetId);
    assignDefined(props, "capturedAt", step.capturedAt);
    assignDefined(props, "durationMs", step.durationMs);
    assignDefined(props, "metadata", step.metadata);

    return PreviewStep.fromPersistence(props);
  }
}

export class FakeProjectPermissionPort implements ProjectPermissionPort {
  public denied = false;
  public readonly viewAssertions: Array<{ userId: string; projectId: string }> = [];

  public async assertCanViewProject(userId: string, projectId: string): Promise<void> {
    this.viewAssertions.push({ userId, projectId });

    if (this.denied) {
      throw new Error("permission denied");
    }
  }

  public async assertCanReview(userId: string, projectId: string): Promise<void> {
    void userId;
    void projectId;
  }

  public async assertCanManageToken(userId: string, projectId: string): Promise<void> {
    void userId;
    void projectId;
  }
}

export function buildExistingPreviewRun(overrides: Partial<PreviewRun> = {}): PreviewRun {
  return clonePreviewRun({
    id: "run-existing",
    projectId: "project-1",
    requirementId: "requirement-1",
    runNo: 1,
    title: "Existing run",
    uploadStatus: UploadStatus.Created,
    reviewStatus: ReviewStatus.Pending,
    environment: "staging",
    sourceType: SourceType.Playwright,
    stepCount: 1,
    createdAt: new Date("2026-07-07T01:00:00.000Z"),
    updatedAt: new Date("2026-07-07T01:00:00.000Z"),
    ...overrides
  });
}

function cloneAsset(asset: ScreenshotAsset): ScreenshotAsset {
  return {
    ...asset,
    createdAt: new Date(asset.createdAt)
  };
}

function cloneIdempotencyRecord(record: IdempotencyRecord): IdempotencyRecord {
  const clone: Mutable<IdempotencyRecord> = {
    id: record.id,
    projectId: record.projectId,
    key: record.key,
    requestHash: record.requestHash,
    status: record.status,
    responseRunId: record.responseRunId,
    responseStatusCode: record.responseStatusCode,
    lockOwner: record.lockOwner,
    lockedUntil: record.lockedUntil === null ? null : new Date(record.lockedUntil),
    expiresAt: new Date(record.expiresAt),
    createdAt: new Date(record.createdAt),
    updatedAt: new Date(record.updatedAt)
  };

  assignDefined(clone, "responseBody", record.responseBody);

  return clone;
}

function cloneIdempotencyRecordOrNull(
  record: IdempotencyRecord | undefined
): IdempotencyRecord | null {
  return record === undefined ? null : cloneIdempotencyRecord(record);
}

function toIdempotencyMapKey(projectId: string, key: string): string {
  return `${projectId}:${key}`;
}

function toBytes(body: Uint8Array | ArrayBuffer): Uint8Array {
  return body instanceof ArrayBuffer ? new Uint8Array(body) : new Uint8Array(body);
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
