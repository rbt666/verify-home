import { describe, expect, it } from "vitest";

import { ApiTokenService } from "../../application/services/api-token.service.js";
import { AuthService } from "../../application/services/auth.service.js";
import { parseApiToken } from "../../domain/api-token.js";
import { ApiTokenExpiredError, ApiTokenRevokedError, ApiTokenScopeMissingError, UnauthenticatedError } from "../../domain/errors.js";
import { ApiTokenScope } from "../../domain/scopes.js";
import { buildApiTokenRecord, buildRawApiToken, buildUserRecord, fixedNow } from "../builders.js";
import { FakeApiTokenRepository, FakeTokenHasher, FakeUserRepository, FixedClock } from "../fakes.js";

describe("AuthModule services", () => {
  it("creates API tokens and stores only hashed credentials", async () => {
    const { apiTokenService, tokenRepository, tokenHasher } = createServices();

    const created = await apiTokenService.createToken(" project_1 ", {
      name: " Upload token ",
      scopes: [ApiTokenScope.PreviewWrite, ApiTokenScope.PreviewWrite, ApiTokenScope.ProjectRead],
      expiresAt: new Date("2026-07-08T02:00:00.000Z"),
      createdByUserId: "user_1"
    });

    const saved = tokenRepository.getById(created.id);

    expect(parseApiToken(created.token).tokenPrefix).toBe(created.tokenPrefix);
    expect(created.projectId).toBe("project_1");
    expect(created.name).toBe("Upload token");
    expect(created.scopes).toEqual([ApiTokenScope.PreviewWrite, ApiTokenScope.ProjectRead]);
    expect(saved?.tokenHash).toBe(await tokenHasher.hash(created.token));
    expect(saved?.tokenHash).not.toBe(created.token);
    expect(saved?.tokenPrefix).toBe(created.tokenPrefix);
  });

  it("verifies active API tokens and marks last usage", async () => {
    const { authService, tokenRepository, tokenHasher } = createServices();
    const rawToken = buildRawApiToken();
    const parsedToken = parseApiToken(rawToken);
    const tokenHash = await tokenHasher.hash(rawToken);

    tokenRepository.seed(
      buildApiTokenRecord({
        tokenPrefix: parsedToken.tokenPrefix,
        tokenHash,
        scopes: [ApiTokenScope.PreviewWrite]
      })
    );

    const authenticated = await authService.verifyApiToken(`Bearer ${rawToken}`, {
      requiredScopes: [ApiTokenScope.PreviewWrite]
    });

    expect(authenticated.actorType).toBe("api_token");
    expect(authenticated.projectId).toBe("project_1");
    expect(authenticated.tokenPrefix).toBe(parsedToken.tokenPrefix);
    expect(tokenRepository.getById(authenticated.id)?.lastUsedAt).toEqual(fixedNow);
  });

  it("rejects expired, revoked, and insufficient-scope API tokens", async () => {
    const { authService, tokenRepository, tokenHasher } = createServices();
    const expiredRawToken = buildRawApiToken("vhat_111111111111", "a".repeat(43));
    const revokedRawToken = buildRawApiToken("vhat_222222222222", "b".repeat(43));
    const readOnlyRawToken = buildRawApiToken("vhat_333333333333", "c".repeat(43));

    tokenRepository.seed(
      buildApiTokenRecord({
        id: "expired_token",
        tokenPrefix: parseApiToken(expiredRawToken).tokenPrefix,
        tokenHash: await tokenHasher.hash(expiredRawToken),
        expiresAt: fixedNow
      })
    );
    tokenRepository.seed(
      buildApiTokenRecord({
        id: "revoked_token",
        tokenPrefix: parseApiToken(revokedRawToken).tokenPrefix,
        tokenHash: await tokenHasher.hash(revokedRawToken),
        revokedAt: new Date("2026-07-07T01:00:00.000Z")
      })
    );
    tokenRepository.seed(
      buildApiTokenRecord({
        id: "read_only_token",
        tokenPrefix: parseApiToken(readOnlyRawToken).tokenPrefix,
        tokenHash: await tokenHasher.hash(readOnlyRawToken),
        scopes: [ApiTokenScope.PreviewRead]
      })
    );

    await expect(authService.verifyApiToken(expiredRawToken)).rejects.toThrow(ApiTokenExpiredError);
    await expect(authService.verifyApiToken(revokedRawToken)).rejects.toThrow(ApiTokenRevokedError);
    await expect(
      authService.verifyApiToken(readOnlyRawToken, {
        requiredScopes: [ApiTokenScope.PreviewWrite]
      })
    ).rejects.toThrow(ApiTokenScopeMissingError);
  });

  it("revokes API tokens and blocks future verification", async () => {
    const { apiTokenService, authService, tokenRepository } = createServices();
    const created = await apiTokenService.createToken("project_1", {
      name: "Upload token",
      scopes: [ApiTokenScope.PreviewWrite],
      expiresAt: new Date("2026-07-08T02:00:00.000Z")
    });

    const revoked = await apiTokenService.revokeToken(created.id);

    expect(revoked.revokedAt).toEqual(fixedNow);
    expect(tokenRepository.getById(created.id)?.revokedAt).toEqual(fixedNow);
    await expect(authService.verifyApiToken(created.token)).rejects.toThrow(ApiTokenRevokedError);
  });

  it("resolves current users from session", async () => {
    const { authService, userRepository } = createServices();
    userRepository.seed(buildUserRecord());

    await expect(authService.getCurrentUser({ userId: "user_1" })).resolves.toEqual({
      actorType: "user",
      id: "user_1",
      email: "dev@example.com",
      displayName: "Dev User",
      avatarUrl: null
    });

    await expect(authService.getCurrentUser(null)).rejects.toThrow(UnauthenticatedError);
    await expect(authService.getCurrentUser({ userId: "missing_user" })).rejects.toThrow(UnauthenticatedError);
  });
});

function createServices() {
  const clock = new FixedClock(fixedNow);
  const tokenHasher = new FakeTokenHasher();
  const tokenRepository = new FakeApiTokenRepository();
  const userRepository = new FakeUserRepository();
  const authService = new AuthService({
    apiTokenRepository: tokenRepository,
    userRepository,
    tokenHasher,
    clock
  });
  const apiTokenService = new ApiTokenService({
    apiTokenRepository: tokenRepository,
    tokenHasher,
    clock
  });

  return {
    apiTokenService,
    authService,
    clock,
    tokenHasher,
    tokenRepository,
    userRepository
  };
}

