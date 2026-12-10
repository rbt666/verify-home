import { ApiErrorCode } from "@verify-home/shared";

export interface PreviewRunErrorDetail {
  readonly field?: string;
  readonly message: string;
  readonly code?: string;
  readonly [key: string]: unknown;
}

export class PreviewRunDomainError extends Error {
  public readonly apiErrorCode: ApiErrorCode;
  public readonly details: readonly PreviewRunErrorDetail[];

  public constructor(
    message: string,
    apiErrorCode: ApiErrorCode,
    details: readonly PreviewRunErrorDetail[] = []
  ) {
    super(message);
    this.name = new.target.name;
    this.apiErrorCode = apiErrorCode;
    this.details = details;
  }
}

export class PreviewRunValidationError extends PreviewRunDomainError {
  public constructor(message: string, details: readonly PreviewRunErrorDetail[] = []) {
    super(message, ApiErrorCode.ValidationError, details);
  }
}

export class PreviewRunNotFoundError extends PreviewRunDomainError {
  public constructor(runId: string) {
    super(`Preview run ${runId} was not found.`, ApiErrorCode.ValidationError, [
      {
        field: "runId",
        message: "Preview run was not found.",
        runId
      }
    ]);
  }
}

export class PreviewRunForbiddenError extends PreviewRunDomainError {
  public constructor(message = "Viewer is not allowed to access this preview run.") {
    super(message, ApiErrorCode.Forbidden);
  }
}

export class UploadStatusTransitionError extends PreviewRunDomainError {
  public constructor(fromStatus: string, toStatus: string) {
    super(
      `Cannot transition preview upload status from ${fromStatus} to ${toStatus}.`,
      ApiErrorCode.ValidationError,
      [
        {
          field: "uploadStatus",
          message: "Upload status transition is not allowed.",
          fromStatus,
          toStatus
        }
      ]
    );
  }
}

export class IdempotencyConflictError extends PreviewRunDomainError {
  public constructor(key: string) {
    super("Idempotency key was already used with a different payload.", ApiErrorCode.IdempotencyConflict, [
      {
        field: "idempotencyKey",
        message: "Idempotency key was already used with a different payload.",
        key
      }
    ]);
  }
}

export class IdempotencyInProgressError extends PreviewRunDomainError {
  public constructor(key: string) {
    super("An upload using this idempotency key is already in progress.", ApiErrorCode.IdempotencyConflict, [
      {
        field: "idempotencyKey",
        message: "An upload using this idempotency key is already in progress.",
        key
      }
    ]);
  }
}
