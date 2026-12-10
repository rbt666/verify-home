import { describe, expect, it } from "vitest";

import {
  assertApiTokenActive,
  assertApiTokenScopes,
  getMissingScopes,
  hasRequiredScopes,
  normalizeApiTokenScopes
} from "../../domain/policies.js";
import { ApiTokenScope } from "../../domain/scopes.js";
import { ApiTokenExpiredError, ApiTokenRevokedError, ApiTokenScopeMissingError, AuthValidationError } from "../../domain/errors.js";
import { buildApiTokenRecord, fixedNow } from "../builders.js";

describe("API token policies", () => {
  it("accepts an active token with required scopes", () => {
    const token = buildApiTokenRecord({
      scopes: [ApiTokenScope.PreviewWrite, ApiTokenScope.ProjectRead],
      expiresAt: new Date("2026-07-08T02:00:00.000Z")
    });

    expect(() => assertApiTokenActive(token, fixedNow)).not.toThrow();
    expect(hasRequiredScopes(token.scopes, [ApiTokenScope.PreviewWrite])).toBe(true);
    expect(getMissingScopes(token.scopes, [ApiTokenScope.ProjectRead])).toEqual([]);
  });

  it("rejects expired tokens", () => {
    const token = buildApiTokenRecord({
      expiresAt: fixedNow
    });

    expect(() => assertApiTokenActive(token, fixedNow)).toThrow(ApiTokenExpiredError);
  });

  it("rejects revoked tokens", () => {
    const token = buildApiTokenRecord({
      revokedAt: new Date("2026-07-07T01:00:00.000Z")
    });

    expect(() => assertApiTokenActive(token, fixedNow)).toThrow(ApiTokenRevokedError);
  });

  it("rejects tokens missing required scopes", () => {
    expect(() => assertApiTokenScopes([ApiTokenScope.PreviewRead], [ApiTokenScope.PreviewWrite])).toThrow(
      ApiTokenScopeMissingError
    );
    expect(getMissingScopes([ApiTokenScope.PreviewRead], [ApiTokenScope.PreviewWrite])).toEqual([
      ApiTokenScope.PreviewWrite
    ]);
  });

  it("normalizes and validates scopes", () => {
    expect(
      normalizeApiTokenScopes([
        ApiTokenScope.PreviewWrite,
        ApiTokenScope.PreviewWrite,
        ApiTokenScope.ProjectRead
      ])
    ).toEqual([ApiTokenScope.PreviewWrite, ApiTokenScope.ProjectRead]);

    expect(() => normalizeApiTokenScopes(["unknown:scope"])).toThrow(AuthValidationError);
  });
});

