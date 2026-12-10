import { describe, expect, it } from "vitest";

import { FakeObjectStorageAdapter } from "../../index.js";

describe("FakeObjectStorageAdapter", () => {
  it("puts and heads an object", async () => {
    const now = new Date("2026-01-01T00:00:00.000Z");
    const storage = new FakeObjectStorageAdapter({ now: () => now });
    const key = "projects/project-1/runs/run-1/steps/0/asset-1.png";

    const result = await storage.putObject({
      key,
      body: "hello",
      contentType: "image/png",
      metadata: { source: "unit-test" },
      cacheControl: "private, max-age=60"
    });

    expect(result).toMatchObject({
      key,
      contentType: "image/png",
      contentLength: 5
    });
    expect(result.etag).toHaveLength(64);

    await expect(storage.headObject({ key })).resolves.toEqual({
      key,
      contentType: "image/png",
      contentLength: 5,
      etag: result.etag,
      lastModified: now,
      metadata: { source: "unit-test" },
      cacheControl: "private, max-age=60"
    });
  });

  it("deletes objects idempotently", async () => {
    const storage = new FakeObjectStorageAdapter();
    const key = "projects/project-1/runs/run-1/steps/0/asset-1.webp";

    await storage.putObject({
      key,
      body: new Uint8Array([1, 2, 3]),
      contentType: "image/webp"
    });

    await expect(storage.headObject({ key })).resolves.not.toBeNull();
    await expect(storage.deleteObject({ key })).resolves.toBeUndefined();
    await expect(storage.headObject({ key })).resolves.toBeNull();
    await expect(storage.deleteObject({ key })).resolves.toBeUndefined();
  });

  it("returns deterministic fake signed URLs", async () => {
    const storage = new FakeObjectStorageAdapter({
      baseUrl: "https://storage.test/",
      now: () => new Date("2026-01-01T00:00:00.000Z")
    });
    const key = "projects/project 1/runs/run-1/steps/0/asset-1.png";

    await expect(
      storage.getSignedReadUrl({ key, expiresInSeconds: 60 })
    ).resolves.toEqual({
      url: "https://storage.test/projects/project%201/runs/run-1/steps/0/asset-1.png?expires=1767225660",
      expiresAt: new Date("2026-01-01T00:01:00.000Z")
    });
  });
});
