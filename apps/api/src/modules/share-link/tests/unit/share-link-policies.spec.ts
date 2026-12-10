import { describe, expect, it } from "vitest";

import { cloneShareLink } from "../../domain/entities.js";
import {
  ShareLinkExpiredError,
  ShareLinkValidationError,
  ShareTokenInvalidError
} from "../../domain/errors.js";
import {
  SHARE_LINK_LIMITS,
  ShareExpirationPolicy,
  ShareLinkUrlPolicy,
  ShareTokenPolicy
} from "../../domain/policies.js";

describe("ShareLink policies", () => {
  it("formats and normalizes share tokens", () => {
    const token = ShareTokenPolicy.format("abcdefghijklmnopqrstuvwxyz123456");

    expect(token).toBe("vh_share_abcdefghijklmnopqrstuvwxyz123456");
    expect(ShareTokenPolicy.normalize(` ${token} `)).toBe(token);
  });

  it("rejects malformed tokens", () => {
    expect(() => ShareTokenPolicy.normalize("bad-token")).toThrow(ShareTokenInvalidError);
    expect(() => ShareTokenPolicy.format("short")).toThrow(ShareLinkValidationError);
  });

  it("resolves default and bounded expiration", () => {
    const now = new Date("2026-07-07T05:00:00.000Z");

    expect(
      ShareExpirationPolicy.resolveExpiresAt({
        now
      })
    ).toEqual(new Date("2026-07-10T05:00:00.000Z"));
    expect(() =>
      ShareExpirationPolicy.resolveExpiresAt({
        now,
        expiresInHours: SHARE_LINK_LIMITS.maxExpiresInHours + 1
      })
    ).toThrow(ShareLinkValidationError);
  });

  it("rejects expired or revoked links", () => {
    const link = cloneShareLink({
      id: "share-link-1",
      projectId: "project-1",
      runId: "run-1",
      tokenHash: "hash",
      expiresAt: new Date("2026-07-07T04:59:59.000Z"),
      createdAt: new Date("2026-07-07T04:00:00.000Z")
    });

    expect(() => ShareExpirationPolicy.assertActive(link, new Date("2026-07-07T05:00:00.000Z"))).toThrow(
      ShareLinkExpiredError
    );
    expect(() =>
      ShareExpirationPolicy.assertActive(
        cloneShareLink({
          ...link,
          expiresAt: new Date("2026-07-08T05:00:00.000Z"),
          revokedAt: new Date("2026-07-07T04:30:00.000Z")
        }),
        new Date("2026-07-07T05:00:00.000Z")
      )
    ).toThrow(ShareTokenInvalidError);
  });

  it("builds share URLs with encoded tokens", () => {
    expect(
      ShareLinkUrlPolicy.build({
        baseUrl: "https://verify.example.com/",
        token: "vh_share_a/b"
      })
    ).toBe("https://verify.example.com/share/vh_share_a%2Fb");
  });
});
