import { ApiErrorCode } from "@verify-home/shared";

export interface ReviewErrorDetail {
  readonly field?: string;
  readonly message: string;
  readonly [key: string]: unknown;
}

export class ReviewDomainError extends Error {
  public readonly apiErrorCode: ApiErrorCode;
  public readonly details: readonly ReviewErrorDetail[];

  public constructor(
    message: string,
    apiErrorCode: ApiErrorCode,
    details: readonly ReviewErrorDetail[] = []
  ) {
    super(message);
    this.name = new.target.name;
    this.apiErrorCode = apiErrorCode;
    this.details = details;
  }
}

export class ReviewValidationError extends ReviewDomainError {
  public constructor(message: string, details: readonly ReviewErrorDetail[] = []) {
    super(message, ApiErrorCode.ValidationError, details);
  }
}

export class ReviewRunNotFoundError extends ReviewDomainError {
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
