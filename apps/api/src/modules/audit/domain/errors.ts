import { ApiErrorCode } from "@verify-home/shared";

export interface AuditErrorDetail {
  readonly field?: string;
  readonly message: string;
  readonly [key: string]: unknown;
}

export class AuditDomainError extends Error {
  public readonly apiErrorCode: ApiErrorCode;
  public readonly details: readonly AuditErrorDetail[];

  public constructor(
    message: string,
    apiErrorCode: ApiErrorCode,
    details: readonly AuditErrorDetail[] = []
  ) {
    super(message);
    this.name = new.target.name;
    this.apiErrorCode = apiErrorCode;
    this.details = details;
  }
}

export class AuditValidationError extends AuditDomainError {
  public constructor(message: string, details: readonly AuditErrorDetail[] = []) {
    super(message, ApiErrorCode.ValidationError, details);
  }
}
