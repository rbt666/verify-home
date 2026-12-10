import {
  ReviewStatus,
  UploadStatus,
  uploadMetadataSchema,
  type JsonObject,
  type UploadMetadata,
  type UploadStep
} from "@verify-home/shared";

import type { NewPreviewRunRecord, PreviewRun } from "../../domain/entities.js";
import {
  IdempotencyInProgressError,
  PreviewRunValidationError
} from "../../domain/errors.js";
import {
  IdempotencyPolicy,
  PreviewRunUrlPolicy,
  ReviewStatusPolicy,
  UploadStatusPolicy,
  resolveDefaultPreviewRunTitle
} from "../../domain/policies.js";
import type {
  AssetWritePort,
  PreviewStepWritePort,
  RequirementWritePort
} from "../../ports/external-services.js";
import {
  IdempotencyKeyStatus,
  type Clock,
  type IdempotencyRecord,
  type IdempotencyRepository,
  type PreviewRunRepository,
  type TransactionPort
} from "../../ports/repositories.js";

export interface PreviewRunUploadActor {
  readonly projectId: string;
  readonly userId?: string;
  readonly tokenId?: string;
}

export interface PreviewRunUploadFile {
  readonly filename: string;
  readonly contentType: string;
  readonly body: Uint8Array | ArrayBuffer;
}

export interface CreateRunFromMultipartInput {
  readonly actor: PreviewRunUploadActor;
  readonly metadata: unknown;
  readonly files: readonly PreviewRunUploadFile[];
  readonly idempotencyKey?: string;
}

export interface PreviewRunUploadResult {
  readonly id: string;
  readonly projectId: string;
  readonly requirementId: string;
  readonly status: UploadStatus;
  readonly previewUrl: string;
}

export interface PreviewRunUploadServiceDependencies {
  readonly previewRuns: PreviewRunRepository;
  readonly idempotency: IdempotencyRepository;
  readonly requirements: RequirementWritePort;
  readonly assets: AssetWritePort;
  readonly steps: PreviewStepWritePort;
  readonly transaction: TransactionPort;
  readonly clock: Clock;
  readonly previewBaseUrl: string;
  readonly idempotencyTtlMs?: number;
  readonly idempotencyLockMs?: number;
}

interface IdempotencyReservation {
  readonly key: string;
  readonly lockOwner: string;
}

export class PreviewRunUploadService {
  private readonly previewRuns: PreviewRunRepository;
  private readonly idempotency: IdempotencyRepository;
  private readonly requirements: RequirementWritePort;
  private readonly assets: AssetWritePort;
  private readonly steps: PreviewStepWritePort;
  private readonly transaction: TransactionPort;
  private readonly clock: Clock;
  private readonly previewBaseUrl: string;
  private readonly idempotencyTtlMs: number;
  private readonly idempotencyLockMs: number;

  public constructor(dependencies: PreviewRunUploadServiceDependencies) {
    this.previewRuns = dependencies.previewRuns;
    this.idempotency = dependencies.idempotency;
    this.requirements = dependencies.requirements;
    this.assets = dependencies.assets;
    this.steps = dependencies.steps;
    this.transaction = dependencies.transaction;
    this.clock = dependencies.clock;
    this.previewBaseUrl = dependencies.previewBaseUrl;
    this.idempotencyTtlMs = dependencies.idempotencyTtlMs ?? 24 * 60 * 60 * 1000;
    this.idempotencyLockMs = dependencies.idempotencyLockMs ?? 5 * 60 * 1000;
  }

  public async createRunFromMultipart(
    input: CreateRunFromMultipartInput
  ): Promise<PreviewRunUploadResult> {
    const metadata = parseUploadMetadata(input.metadata);
    assertStepIndexesContinuous(metadata.steps);
    const filesByName = indexUploadFiles(input.files);
    assertScreenshotsExist(metadata.steps, filesByName);

    const requestHash = IdempotencyPolicy.hashUploadPayload(metadata, input.files);
    const idempotencyKey = IdempotencyPolicy.normalizeKey(input.idempotencyKey);
    const idempotencyDecision =
      idempotencyKey === undefined
        ? undefined
        : await this.reserveIdempotency(input.actor.projectId, idempotencyKey, requestHash);

    if (idempotencyDecision?.kind === "hit") {
      return idempotencyDecision.response;
    }

    const reservation = idempotencyDecision?.reservation;
    let createdRunId: string | undefined;

    try {
      const response = await this.transaction.run(async () => {
        const requirement = await this.requirements.upsertRequirement(
          input.actor.projectId,
          buildRequirementUpsertInput(metadata)
        );
        const createdAt = this.clock.now();
        const runId = await this.previewRuns.nextRunId();
        const runNo = await this.previewRuns.nextRunNo(input.actor.projectId, requirement.id);
        const run = await this.previewRuns.create(
          buildNewPreviewRun(
            {
              id: runId,
              runNo,
              projectId: input.actor.projectId,
              requirementId: requirement.id,
              metadata,
              requirementTitle: requirement.title,
              createdAt
            },
            input.actor
          )
        );

        createdRunId = run.id;

        const sortedSteps = sortUploadSteps(metadata.steps);
        const screenshotAssetIds = new Map<number, string>();

        for (const step of sortedSteps) {
          const file = filesByName.get(step.screenshotFile);
          if (file === undefined) {
            throw new Error("screenshot existence must be validated before asset storage.");
          }

          const stored = await this.assets.storeScreenshot({
            projectId: input.actor.projectId,
            owner: {
              kind: "preview-step",
              runId: run.id,
              stepIndex: step.stepIndex
            },
            originalFilename: file.filename,
            contentType: file.contentType,
            body: file.body
          });

          screenshotAssetIds.set(step.stepIndex, stored.asset.id);
        }

        await this.steps.createSteps(
          run.id,
          sortedSteps.map((step) => toPreviewStepCreateInput(step, screenshotAssetIds))
        );

        const firstAssetId = screenshotAssetIds.get(sortedSteps[0]?.stepIndex ?? 0);
        if (firstAssetId !== undefined) {
          await this.previewRuns.setCoverAsset(run.id, firstAssetId, this.clock.now());
        }

        UploadStatusPolicy.assertCanTransition(run.uploadStatus, UploadStatus.Ready);
        const readyRun = await this.previewRuns.updateUploadStatus(
          run.id,
          UploadStatus.Ready,
          this.clock.now()
        );

        if (readyRun === null) {
          throw new Error(`Preview run ${run.id} disappeared during upload.`);
        }

        const response = this.toUploadResult(readyRun, metadata);

        if (reservation !== undefined) {
          const completed = await this.idempotency.markSucceeded(input.actor.projectId, reservation.key, {
            expectedLockOwner: reservation.lockOwner,
            responseRunId: response.id,
            responseStatusCode: 201,
            responseBody: responseToJsonObject(response),
            updatedAt: this.clock.now()
          });

          if (completed === null) {
            throw new IdempotencyInProgressError(reservation.key);
          }
        }

        return response;
      });

      return response;
    } catch (error) {
      await this.markFailedAfterUploadError(input.actor.projectId, reservation, createdRunId, error);
      throw error;
    }
  }

  private async reserveIdempotency(
    projectId: string,
    key: string,
    requestHash: string
  ): Promise<
    | { readonly kind: "reserved"; readonly reservation: IdempotencyReservation }
    | { readonly kind: "hit"; readonly response: PreviewRunUploadResult }
  > {
    const now = this.clock.now();
    const existing = await this.idempotency.findByProjectAndKey(projectId, key);
    const expiresAt = new Date(now.getTime() + this.idempotencyTtlMs);
    const lockedUntil = new Date(now.getTime() + this.idempotencyLockMs);

    if (existing !== null && existing.expiresAt > now) {
      IdempotencyPolicy.assertRequestHashMatches(existing.requestHash, requestHash, key);

      if (existing.status === IdempotencyKeyStatus.Succeeded) {
        const response = responseFromIdempotencyRecord(existing);
        if (response !== null) {
          return {
            kind: "hit",
            response
          };
        }
      }

      if (
        existing.status === IdempotencyKeyStatus.InProgress &&
        existing.lockedUntil !== null &&
        existing.lockedUntil > now
      ) {
        throw new IdempotencyInProgressError(key);
      }
    }

    const input = {
      projectId,
      key,
      requestHash,
      lockedUntil,
      expiresAt,
      createdAt: now,
      updatedAt: now
    };

    const record =
      existing === null
        ? await this.idempotency.createInProgress(input)
        : await this.idempotency.updateInProgress(input);

    return {
      kind: "reserved",
      reservation: {
        key,
        lockOwner: requireLockOwner(record, key)
      }
    };
  }

  private toUploadResult(run: PreviewRun, metadata: UploadMetadata): PreviewRunUploadResult {
    return {
      id: run.id,
      projectId: run.projectId,
      requirementId: run.requirementId,
      status: run.uploadStatus,
      previewUrl: PreviewRunUrlPolicy.build({
        baseUrl: this.previewBaseUrl,
        projectSlug: metadata.projectKey,
        requirementKey: metadata.requirementKey,
        runId: run.id
      })
    };
  }

  private async markFailedAfterUploadError(
    projectId: string,
    reservation: IdempotencyReservation | undefined,
    runId: string | undefined,
    error: unknown
  ): Promise<void> {
    const now = this.clock.now();
    const reason = error instanceof Error ? error.message : "Preview upload failed.";

    if (runId !== undefined) {
      const run = await this.previewRuns.findById(runId);
      if (run !== null) {
        try {
          UploadStatusPolicy.assertCanTransition(run.uploadStatus, UploadStatus.Failed);
          await this.previewRuns.updateUploadStatus(runId, UploadStatus.Failed, now, reason);
        } catch {
          // The original upload error is more useful to callers than a best-effort failure update.
        }
      }
    }

    if (reservation !== undefined) {
      await this.idempotency.markFailed(projectId, reservation.key, {
        expectedLockOwner: reservation.lockOwner,
        updatedAt: now
      });
    }
  }
}

function buildRequirementUpsertInput(metadata: UploadMetadata): {
  readonly key: string;
  readonly title?: string | null;
} {
  const input: Mutable<{
    readonly key: string;
    readonly title?: string | null;
  }> = {
    key: metadata.requirementKey
  };

  assignDefined(input, "title", metadata.requirementTitle);

  return input;
}

function buildNewPreviewRun(
  input: {
    readonly id: string;
    readonly runNo: number;
    readonly projectId: string;
    readonly requirementId: string;
    readonly metadata: UploadMetadata;
    readonly requirementTitle: string;
    readonly createdAt: Date;
  },
  actor: PreviewRunUploadActor
): NewPreviewRunRecord {
  const title =
    input.metadata.title ??
    resolveDefaultPreviewRunTitle({
      requirementTitle: input.requirementTitle,
      environment: input.metadata.environment,
      createdAt: input.createdAt
    });
  const record: Mutable<NewPreviewRunRecord> = {
    id: input.id,
    projectId: input.projectId,
    requirementId: input.requirementId,
    runNo: input.runNo,
    title,
    uploadStatus: UploadStatus.Created,
    reviewStatus: ReviewStatusPolicy.defaultStatus(),
    sourceType: input.metadata.sourceType,
    stepCount: input.metadata.steps.length,
    createdAt: new Date(input.createdAt),
    updatedAt: new Date(input.createdAt)
  };

  assignDefined(record, "environment", input.metadata.environment);
  assignDefined(record, "sourceName", input.metadata.sourceName);
  assignDefined(record, "branch", input.metadata.branch);
  assignDefined(record, "commitSha", input.metadata.commitSha);
  assignDefined(record, "buildNumber", input.metadata.buildNumber);
  assignDefined(record, "appVersion", input.metadata.appVersion);
  assignDefined(record, "deviceInfo", input.metadata.deviceInfo);
  assignDefined(record, "reportMarkdown", input.metadata.reportMarkdown);
  assignDefined(record, "createdByUserId", actor.userId);
  assignDefined(record, "createdByTokenId", actor.tokenId);

  return record;
}

function parseUploadMetadata(metadata: unknown): UploadMetadata {
  const parsed = uploadMetadataSchema.safeParse(metadata);
  if (parsed.success) {
    return parsed.data;
  }

  throw new PreviewRunValidationError(
    "Invalid upload metadata.",
    parsed.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
      code: issue.code
    }))
  );
}

function indexUploadFiles(files: readonly PreviewRunUploadFile[]): Map<string, PreviewRunUploadFile> {
  const filesByName = new Map<string, PreviewRunUploadFile>();

  for (const file of files) {
    const filename = file.filename.trim();
    if (filename.length === 0) {
      throw new PreviewRunValidationError("Upload file name is required.", [
        {
          field: "files",
          message: "Upload file name is required."
        }
      ]);
    }

    if (filesByName.has(filename)) {
      throw new PreviewRunValidationError("Duplicate upload file name.", [
        {
          field: "files",
          message: "Upload file names must be unique.",
          filename
        }
      ]);
    }

    filesByName.set(filename, {
      filename,
      contentType: file.contentType,
      body: file.body
    });
  }

  return filesByName;
}

function assertScreenshotsExist(
  steps: readonly UploadStep[],
  filesByName: ReadonlyMap<string, PreviewRunUploadFile>
): void {
  const missing = steps.find((step) => !filesByName.has(step.screenshotFile));
  if (missing !== undefined) {
    throw new PreviewRunValidationError("Screenshot file was not found in upload payload.", [
      {
        field: `steps.${missing.stepIndex}.screenshotFile`,
        message: "Screenshot file was not found in upload payload.",
        screenshotFile: missing.screenshotFile
      }
    ]);
  }
}

function assertStepIndexesContinuous(steps: readonly UploadStep[]): void {
  const sortedSteps = sortUploadSteps(steps);

  sortedSteps.forEach((step, index) => {
    const expected = index + 1;
    if (step.stepIndex !== expected) {
      throw new PreviewRunValidationError("Step indexes must be continuous from 1.", [
        {
          field: "steps.stepIndex",
          message: "Step indexes must be continuous from 1.",
          expectedStepIndex: expected,
          actualStepIndex: step.stepIndex
        }
      ]);
    }
  });
}

function sortUploadSteps(steps: readonly UploadStep[]): UploadStep[] {
  return [...steps].sort((left, right) => left.stepIndex - right.stepIndex);
}

function toPreviewStepCreateInput(
  step: UploadStep,
  screenshotAssetIds: ReadonlyMap<number, string>
): Parameters<PreviewStepWritePort["createSteps"]>[1][number] {
  const screenshotAssetId = screenshotAssetIds.get(step.stepIndex);
  if (screenshotAssetId === undefined) {
    throw new Error("screenshot asset id must exist before step creation.");
  }

  const input: Mutable<Parameters<PreviewStepWritePort["createSteps"]>[1][number]> = {
    stepIndex: step.stepIndex,
    title: step.title,
    screenshotAssetId
  };

  assignDefined(input, "clientStepId", step.clientStepId);
  assignDefined(input, "action", step.action);
  assignDefined(input, "description", step.description);
  assignDefined(input, "pageName", step.pageName);
  assignDefined(input, "pageUrl", step.pageUrl);
  assignDefined(input, "capturedAt", step.capturedAt ? new Date(step.capturedAt) : undefined);
  assignDefined(input, "metadata", step.metadata);

  return input;
}

function responseToJsonObject(response: PreviewRunUploadResult): JsonObject {
  return {
    id: response.id,
    projectId: response.projectId,
    requirementId: response.requirementId,
    status: response.status,
    previewUrl: response.previewUrl
  };
}

function responseFromIdempotencyRecord(record: IdempotencyRecord): PreviewRunUploadResult | null {
  const body = record.responseBody;
  if (body === undefined) {
    return null;
  }

  if (
    typeof body.id !== "string" ||
    typeof body.projectId !== "string" ||
    typeof body.requirementId !== "string" ||
    typeof body.status !== "string" ||
    typeof body.previewUrl !== "string"
  ) {
    return null;
  }

  return {
    id: body.id,
    projectId: body.projectId,
    requirementId: body.requirementId,
    status: body.status as UploadStatus,
    previewUrl: body.previewUrl
  };
}

function requireLockOwner(record: IdempotencyRecord, key: string): string {
  if (record.lockOwner === null) {
    throw new Error(`Reserved idempotency key ${key} is missing a lock owner.`);
  }

  return record.lockOwner;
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
