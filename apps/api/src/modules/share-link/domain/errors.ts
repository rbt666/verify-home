import { ApiErrorCode } from "@verify-home/shared";

export interface ShareLinkErrorDetail {
  readonly field?: string;
  readonly message: string;
  readonly [key: string]: unknown;
}

export class ShareLinkDomainError extends Error {
  public readonly apiErrorCode: ApiErrorCode;
  public readonly details: readonly ShareLinkErrorDetail[];

  public constructor(
    message: string,
    apiErrorCode: ApiErrorCode,
    details: readonly ShareLinkErrorDetail[] = []
  ) {
    super(message);
    this.name = new.target.name;
    this.apiErrorCode = apiErrorCode;
    this.details = details;
  }
}

export class ShareLinkValidationError extends ShareLinkDomainError {
  public constructor(message: string, details: readonly ShareLinkErrorDetail[] = []) {
    super(message, ApiErrorCode.ValidationError, details);
  }
}

export class ShareLinkRunNotFoundError extends ShareLinkDomainError {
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

export class ShareTokenInvalidError extends ShareLinkDomainError {
  public constructor() {
    super("Share token is invalid.", ApiErrorCode.Unauthorized);
  }
}

export class ShareLinkExpiredError extends ShareLinkDomainError {
  public constructor() {
    super("Share link has expired.", ApiErrorCode.ShareLinkExpired);
  }
}
