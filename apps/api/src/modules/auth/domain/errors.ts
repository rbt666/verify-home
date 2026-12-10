export const AuthErrorCode = {
  Unauthorized: "UNAUTHORIZED",
  Forbidden: "FORBIDDEN",
  TokenExpired: "TOKEN_EXPIRED",
  ValidationError: "VALIDATION_ERROR",
  RateLimited: "RATE_LIMITED"
} as const;

export type AuthErrorCode = (typeof AuthErrorCode)[keyof typeof AuthErrorCode];

export type AuthErrorReason =
  | "invalid_token_format"
  | "invalid_api_token"
  | "token_expired"
  | "token_revoked"
  | "missing_scope"
  | "unauthenticated"
  | "api_token_not_found"
  | "validation_error"
  | "invalid_credentials"
  | "too_many_attempts";

export class AuthError extends Error {
  readonly code: AuthErrorCode;
  readonly reason: AuthErrorReason;

  constructor(reason: AuthErrorReason, message: string, code: AuthErrorCode) {
    super(message);
    this.name = "AuthError";
    this.reason = reason;
    this.code = code;
  }
}

export class InvalidApiTokenFormatError extends AuthError {
  constructor() {
    super("invalid_token_format", "API token format is invalid.", AuthErrorCode.Unauthorized);
    this.name = "InvalidApiTokenFormatError";
  }
}

export class InvalidApiTokenError extends AuthError {
  constructor() {
    super("invalid_api_token", "API token is invalid.", AuthErrorCode.Unauthorized);
    this.name = "InvalidApiTokenError";
  }
}

export class ApiTokenExpiredError extends AuthError {
  constructor() {
    super("token_expired", "API token has expired.", AuthErrorCode.TokenExpired);
    this.name = "ApiTokenExpiredError";
  }
}

export class ApiTokenRevokedError extends AuthError {
  constructor() {
    super("token_revoked", "API token has been revoked.", AuthErrorCode.Unauthorized);
    this.name = "ApiTokenRevokedError";
  }
}

export class ApiTokenScopeMissingError extends AuthError {
  readonly missingScopes: readonly string[];

  constructor(missingScopes: readonly string[]) {
    super(
      "missing_scope",
      `API token is missing required scope${missingScopes.length === 1 ? "" : "s"}: ${missingScopes.join(", ")}.`,
      AuthErrorCode.Forbidden
    );
    this.name = "ApiTokenScopeMissingError";
    this.missingScopes = [...missingScopes];
  }
}

export class UnauthenticatedError extends AuthError {
  constructor() {
    super("unauthenticated", "Current user is not authenticated.", AuthErrorCode.Unauthorized);
    this.name = "UnauthenticatedError";
  }
}

export class ApiTokenNotFoundError extends AuthError {
  constructor() {
    super("api_token_not_found", "API token was not found.", AuthErrorCode.Unauthorized);
    this.name = "ApiTokenNotFoundError";
  }
}

export class AuthValidationError extends AuthError {
  constructor(message: string) {
    super("validation_error", message, AuthErrorCode.ValidationError);
    this.name = "AuthValidationError";
  }
}

export class InvalidCredentialsError extends AuthError {
  constructor() {
    super("invalid_credentials", "Email or password is incorrect.", AuthErrorCode.Unauthorized);
    this.name = "InvalidCredentialsError";
  }
}

export class TooManyLoginAttemptsError extends AuthError {
  constructor() {
    super(
      "too_many_attempts",
      "Too many failed sign-in attempts. Try again in a few minutes.",
      AuthErrorCode.RateLimited
    );
    this.name = "TooManyLoginAttemptsError";
  }
}
