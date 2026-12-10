import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LocalObjectStorageAdapter } from "./local-object-storage.js";

describe("LocalObjectStorageAdapter", () => {
  let rootDir: string;

  beforeEach(async () => {
    rootDir = await mkdtemp(path.join(tmpdir(), "verify-home-storage-"));
  });

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true });
  });

  it("stores object bytes, metadata, and signed local read URLs", async () => {
    const storage = new LocalObjectStorageAdapter({
      rootDir,
      publicApiBaseUrl: "https://api.example.test/",
      now: () => new Date("2026-01-01T00:00:00.000Z")
    });

    const put = await storage.putObject({
      key: "runs/run_1/screen 1.png",
      contentType: "image/png",
      body: new Uint8Array([1, 2, 3]),
      metadata: { source: "test" },
      cacheControl: "public, max-age=60"
    });
    const head = await storage.headObject({ key: put.key });
    const object = await storage.readObject(put.key);
    const signed = await storage.getSignedReadUrl({
      key: put.key,
      expiresInSeconds: 60
    });

    expect(put).toMatchObject({
      key: "runs/run_1/screen 1.png",
      contentType: "image/png",
      contentLength: 3
    });
    expect(head).toMatchObject({
      key: put.key,
      contentType: "image/png",
      contentLength: 3,
      metadata: { source: "test" },
      cacheControl: "public, max-age=60"
    });
    expect(object).toMatchObject({
      body: new Uint8Array([1, 2, 3]),
      contentType: "image/png",
      contentLength: 3
    });
    expect(signed.expiresAt).toEqual(new Date("2026-01-01T00:01:00.000Z"));
    expect(signed.url).toMatch(
      /^https:\/\/api\.example\.test\/api\/v1\/storage\/runs\/run_1\/screen%201\.png\?expires=1767225660&signature=[\w-]+$/u
    );
  });

  it("accepts only untampered, unexpired signatures", async () => {
    let now = new Date("2026-01-01T00:00:00.000Z");
    const storage = new LocalObjectStorageAdapter({
      rootDir,
      publicApiBaseUrl: "https://api.example.test",
      now: () => now
    });
    const query = new URL((await storage.getSignedReadUrl({ key: "a.png", expiresInSeconds: 60 })).url)
      .searchParams;
    const expires = query.get("expires");
    const signature = query.get("signature");

    expect(storage.verifySignedRead("a.png", expires, signature)).toBe("valid");
    expect(storage.verifySignedRead("a.png", "9999999999", signature)).toBe("invalid");
    expect(storage.verifySignedRead("b.png", expires, signature)).toBe("invalid");
    expect(storage.verifySignedRead("a.png", expires, null)).toBe("invalid");
    now = new Date("2026-01-01T00:02:00.000Z");
    expect(storage.verifySignedRead("a.png", expires, signature)).toBe("expired");
  });

  it("rejects keys that escape the local storage root", async () => {
    const storage = new LocalObjectStorageAdapter({
      rootDir,
      publicApiBaseUrl: "https://api.example.test"
    });

    await expect(
      storage.putObject({
        key: "../outside.png",
        contentType: "image/png",
        body: new Uint8Array([1])
      })
    ).rejects.toThrow("escapes local storage root");
  });
});
