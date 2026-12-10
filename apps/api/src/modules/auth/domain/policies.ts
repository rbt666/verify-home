import {
  ApiTokenExpiredError,
  ApiTokenRevokedError,
  ApiTokenScopeMissingError,
  AuthValidationError
} from "./errors.js";
import { ApiTokenScopeValues, type ApiTokenScope } from "./scopes.js";

export interface ApiTokenPolicyRecord {
  readonly scopes: readonly string[];
  readonly expiresAt: Date | null;
  readonly revokedAt: Date | null;
}

export function isApiTokenExpired(token: ApiTokenPolicyRecord, now: Date): boolean {
  return token.expiresAt !== null && token.expiresAt.getTime() <= now.getTime();
}

export function isApiTokenRevoked(token: ApiTokenPolicyRecord): boolean {
  return token.revokedAt !== null;
}

export function assertApiTokenActive(token: ApiTokenPolicyRecord, now: Date): void {
  if (isApiTokenRevoked(token)) {
    throw new ApiTokenRevokedError();
  }

  if (isApiTokenExpired(token, now)) {
    throw new ApiTokenExpiredError();
  }
}

export function getMissingScopes(
  tokenScopes: readonly string[],
  requiredScopes: readonly string[]
): readonly string[] {
  const availableScopes = new Set(tokenScopes);
  return requiredScopes.filter((scope) => !availableScopes.has(scope));
}

export function hasRequiredScopes(tokenScopes: readonly string[], requiredScopes: readonly string[]): boolean {
  return getMissingScopes(tokenScopes, requiredScopes).length === 0;
}

export function assertApiTokenScopes(tokenScopes: readonly string[], requiredScopes: readonly string[]): void {
  const missingScopes = getMissingScopes(tokenScopes, requiredScopes);
  if (missingScopes.length > 0) {
    throw new ApiTokenScopeMissingError(missingScopes);
  }
}

export function normalizeApiTokenScopes(scopes: readonly string[]): readonly ApiTokenScope[] {
  const validScopes = new Set<string>(ApiTokenScopeValues);
  const uniqueScopes: ApiTokenScope[] = [];
  const seenScopes = new Set<string>();

  for (const scope of scopes) {
    if (!validScopes.has(scope)) {
      throw new AuthValidationError(`Unsupported API token scope: ${scope}.`);
    }

    if (!seenScopes.has(scope)) {
      uniqueScopes.push(scope as ApiTokenScope);
      seenScopes.add(scope);
    }
  }

  return uniqueScopes;
}

