import { PreviewStepDomainError } from "./errors.js";
import type { PreviewStepMetadataObject } from "./metadata.js";

export interface PreviewStepProps {
  readonly id?: string;
  readonly runId: string;
  readonly stepIndex: number;
  readonly clientStepId?: string;
  readonly title?: string;
  readonly action?: string;
  readonly description?: string;
  readonly pageName?: string;
  readonly pageUrl?: string;
  readonly screenshotAssetId?: string;
  readonly capturedAt?: Date;
  readonly durationMs?: number;
  readonly metadata?: PreviewStepMetadataObject;
  readonly createdAt?: Date;
}

export interface PreviewStepSnapshot extends PreviewStepProps {}

export function assertPreviewStepRunId(runId: string): void {
  assertNonEmptyString(runId, "runId");
}

export class PreviewStep {
  public readonly id: string | undefined;
  public readonly runId: string;
  public readonly stepIndex: number;
  public readonly clientStepId: string | undefined;
  public readonly title: string | undefined;
  public readonly action: string | undefined;
  public readonly description: string | undefined;
  public readonly pageName: string | undefined;
  public readonly pageUrl: string | undefined;
  public readonly screenshotAssetId: string | undefined;
  public readonly capturedAt: Date | undefined;
  public readonly durationMs: number | undefined;
  public readonly metadata: PreviewStepMetadataObject | undefined;
  public readonly createdAt: Date | undefined;

  private constructor(props: PreviewStepProps) {
    assertPreviewStepRunId(props.runId);
    assertPositiveInteger(props.stepIndex, "stepIndex");

    if (props.durationMs !== undefined && (!Number.isInteger(props.durationMs) || props.durationMs < 0)) {
      throw new PreviewStepDomainError("PREVIEW_STEP_VALIDATION_FAILED", "durationMs must be a non-negative integer", [
        {
          field: "durationMs",
          message: "durationMs must be a non-negative integer",
          stepIndex: props.stepIndex
        }
      ]);
    }

    this.id = normalizeOptionalString(props.id);
    this.runId = props.runId.trim();
    this.stepIndex = props.stepIndex;
    this.clientStepId = normalizeOptionalString(props.clientStepId);
    this.title = normalizeOptionalString(props.title);
    this.action = normalizeOptionalString(props.action);
    this.description = normalizeOptionalString(props.description);
    this.pageName = normalizeOptionalString(props.pageName);
    this.pageUrl = normalizeOptionalString(props.pageUrl);
    this.screenshotAssetId = normalizeOptionalString(props.screenshotAssetId);
    this.capturedAt = props.capturedAt ? new Date(props.capturedAt) : undefined;
    this.durationMs = props.durationMs;
    this.metadata = props.metadata;
    this.createdAt = props.createdAt ? new Date(props.createdAt) : undefined;
  }

  public static create(props: PreviewStepProps): PreviewStep {
    return new PreviewStep(props);
  }

  public static fromPersistence(props: PreviewStepProps): PreviewStep {
    assertNonEmptyString(props.id, "id");
    assertDate(props.createdAt, "createdAt");
    return new PreviewStep(props);
  }

  public toSnapshot(): PreviewStepSnapshot {
    const snapshot: Mutable<PreviewStepSnapshot> = {
      runId: this.runId,
      stepIndex: this.stepIndex
    };

    assignDefined(snapshot, "id", this.id);
    assignDefined(snapshot, "clientStepId", this.clientStepId);
    assignDefined(snapshot, "title", this.title);
    assignDefined(snapshot, "action", this.action);
    assignDefined(snapshot, "description", this.description);
    assignDefined(snapshot, "pageName", this.pageName);
    assignDefined(snapshot, "pageUrl", this.pageUrl);
    assignDefined(snapshot, "screenshotAssetId", this.screenshotAssetId);
    assignDefined(snapshot, "capturedAt", this.capturedAt ? new Date(this.capturedAt) : undefined);
    assignDefined(snapshot, "durationMs", this.durationMs);
    assignDefined(snapshot, "metadata", this.metadata);
    assignDefined(snapshot, "createdAt", this.createdAt ? new Date(this.createdAt) : undefined);

    return snapshot;
  }
}

type Mutable<TValue> = {
  -readonly [TKey in keyof TValue]: TValue[TKey];
};

function assertNonEmptyString(value: string | undefined, field: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new PreviewStepDomainError("PREVIEW_STEP_VALIDATION_FAILED", `${field} is required`, [
      {
        field,
        message: `${field} is required`
      }
    ]);
  }
}

function assertPositiveInteger(value: number, field: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new PreviewStepDomainError("PREVIEW_STEP_INDEX_INVALID", `${field} must be a positive integer`, [
      {
        field,
        message: `${field} must be a positive integer`,
        actualStepIndex: value
      }
    ]);
  }
}

function assertDate(value: Date | undefined, field: string): asserts value is Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new PreviewStepDomainError("PREVIEW_STEP_VALIDATION_FAILED", `${field} must be a valid date`, [
      {
        field,
        message: `${field} must be a valid date`
      }
    ]);
  }
}

function normalizeOptionalString(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
}

function assignDefined<TKey extends keyof PreviewStepSnapshot>(
  target: Mutable<PreviewStepSnapshot>,
  key: TKey,
  value: PreviewStepSnapshot[TKey] | undefined
): void {
  if (value !== undefined) {
    target[key] = value;
  }
}
