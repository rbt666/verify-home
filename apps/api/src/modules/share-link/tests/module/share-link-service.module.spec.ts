import { describe, expect, it } from "vitest";

import { ShareLinkService } from "../../application/share-link.service.js";
import {
  ShareLinkExpiredError,
  ShareLinkRunNotFoundError,
  ShareLinkValidationError,
  ShareTokenInvalidError
} from "../../domain/errors.js";
import { ShareTokenPolicy } from "../../domain/policies.js";
import {
  FakePreviewRunReadPort,
  FakeProjectPermissionPort,
  FakeShareLinkRepository,
  FixedClock,
  FixedRandomTokenGenerator,
  Sha256TokenHasher
} from "../fakes.js";

describe("ShareLinkService", () => {
  it("creates a share link and stores only the token hash", async () => {
    const context = newShareLinkServiceContext();

    const result = await context.service.createShareLink(
      "run-1",
      {
        userId: "user-1"
      },
      {
        expiresInHours: 2
      }
    );

    expect(result.token).toBe("vh_share_abcdefghijklmnopqrstuvwxyz123456");
    expect(result.url).toBe("https://verify.example.com/share/vh_share_abcdefghijklmnopqrstuvwxyz123456");
    expect(result.shareLink).toMatchObject({
      id: "share-link-1",
      projectId: "project-1",
      runId: "run-1",
      createdByUserId: "user-1",
      expiresAt: new Date("2026-07-07T07:00:00.000Z")
    });
    expect(context.shareLinks.all()[0]?.tokenHash).not.toBe(result.token);
    expect(context.permissions.viewAssertions).toEqual([
      {
        userId: "user-1",
        projectId: "project-1"
      }
    ]);
  });

  it("rejects users without project view permission", async () => {
    const context = newShareLinkServiceContext();
    context.permissions.denied = true;

    await expect(
      context.service.createShareLink("run-1", {
        userId: "user-1"
      })
    ).rejects.toThrow("permission denied");

    expect(context.shareLinks.all()).toHaveLength(0);
  });

  it("rejects missing preview runs", async () => {
    const context = newShareLinkServiceContext({
      previewRuns: new FakePreviewRunReadPort([])
    });

    await expect(
      context.service.createShareLink("run-missing", {
        userId: "user-1"
      })
    ).rejects.toThrow(ShareLinkRunNotFoundError);
  });

  it("rejects invalid expiration input", async () => {
    const context = newShareLinkServiceContext();

    await expect(
      context.service.createShareLink(
        "run-1",
        {
          userId: "user-1"
        },
        {
          expiresInHours: 0
        }
      )
    ).rejects.toThrow(ShareLinkValidationError);
  });

  it("resolves active tokens to read-only authorization and updates last used time", async () => {
    const context = newShareLinkServiceContext();
    const created = await context.service.createShareLink("run-1", {
      userId: "user-1"
    });

    const resolved = await context.service.resolveShareToken(created.token);

    expect(resolved.authorization).toEqual({
      shareLinkId: "share-link-1",
      projectId: "project-1",
      runId: "run-1",
      readonly: true
    });
    expect(resolved.shareLink.lastUsedAt).toEqual(new Date("2026-07-07T05:00:00.000Z"));
  });

  it("rejects unknown tokens", async () => {
    const context = newShareLinkServiceContext();

    await expect(
      context.service.resolveShareToken(ShareTokenPolicy.format("zzzzzzzzzzzzzzzz"))
    ).rejects.toThrow(ShareTokenInvalidError);
  });

  it("rejects expired tokens", async () => {
    const context = newShareLinkServiceContext({
      clock: new FixedClock(new Date("2026-07-07T10:00:00.000Z"))
    });
    const token = ShareTokenPolicy.format("expiredexpired12");
    await context.shareLinks.create({
      id: "share-link-1",
      projectId: "project-1",
      runId: "run-1",
      tokenHash: await context.tokenHasher.hash(token),
      expiresAt: new Date("2026-07-07T09:59:59.000Z"),
      createdAt: new Date("2026-07-07T05:00:00.000Z")
    });

    await expect(context.service.resolveShareToken(token)).rejects.toThrow(ShareLinkExpiredError);
  });
});

function newShareLinkServiceContext(
  overrides: {
    previewRuns?: FakePreviewRunReadPort;
    clock?: FixedClock;
  } = {}
): {
  service: ShareLinkService;
  shareLinks: FakeShareLinkRepository;
  previewRuns: FakePreviewRunReadPort;
  permissions: FakeProjectPermissionPort;
  tokenHasher: Sha256TokenHasher;
} {
  const shareLinks = new FakeShareLinkRepository();
  const previewRuns = overrides.previewRuns ?? new FakePreviewRunReadPort();
  const permissions = new FakeProjectPermissionPort();
  const tokenHasher = new Sha256TokenHasher();
  const service = new ShareLinkService({
    shareLinks,
    previewRuns,
    permissions,
    tokenHasher,
    randomTokenGenerator: new FixedRandomTokenGenerator(),
    clock: overrides.clock ?? new FixedClock(),
    shareBaseUrl: "https://verify.example.com"
  });

  return {
    service,
    shareLinks,
    previewRuns,
    permissions,
    tokenHasher
  };
}
