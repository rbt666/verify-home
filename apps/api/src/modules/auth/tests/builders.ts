import type { ApiTokenRecord, UserRecord } from "../ports/repositories.js";
import { API_TOKEN_SECRET_LENGTH } from "../domain/api-token.js";
import { ApiTokenScope } from "../domain/scopes.js";

export const fixedNow = new Date("2026-07-07T02:00:00.000Z");

export function buildRawApiToken(
  tokenPrefix = "vhat_0123abcd4567",
  secret = "a".repeat(API_TOKEN_SECRET_LENGTH)
): string {
  return `${tokenPrefix}_${secret}`;
}

export function buildApiTokenRecord(overrides: Partial<ApiTokenRecord> = {}): ApiTokenRecord {
  return {
    id: "api_token_1",
    projectId: "project_1",
    name: "Upload token",
    tokenPrefix: "vhat_0123abcd4567",
    tokenHash: "hash_1",
    scopes: [ApiTokenScope.PreviewWrite],
    lastUsedAt: null,
    expiresAt: null,
    revokedAt: null,
    createdByUserId: "user_1",
    createdAt: fixedNow,
    ...overrides
  };
}

export function buildUserRecord(overrides: Partial<UserRecord> = {}): UserRecord {
  return {
    id: "user_1",
    email: "dev@example.com",
    displayName: "Dev User",
    avatarUrl: null,
    ...overrides
  };
}

