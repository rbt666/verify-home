import { describe, expect, it } from "vitest";

import { CryptoHashService } from "../../adapters/hash/crypto-hash-service.js";
import { AssetService } from "../../application/asset-service.js";
import { AssetStatus } from "../../domain/asset-status.js";
import { AssetErrorCode } from "../../domain/errors.js";
import { jpegBytes, pngBytes } from "../builders.js";
import {
  FailingObjectStorage,
  FakeAssetRepository,
  FakeImageInspector,
  FakeObjectStorage,
  FakeThumbnailGenerator,
  FixedClock
} from "../fakes.js";

describe("AssetService", () => {
  it("stores a valid screenshot, uploads bytes, and persists metadata", async () => {
    const repository = new FakeAssetRepository(["asset-1"]);
    const storage = new FakeObjectStorage({
      now: () => new Date("2026-01-02T03:04:05.000Z")
    });
    const imageInspector = new FakeImageInspector({ width: 1440, height: 900 });
    const service = newAssetService({ repository, storage, imageInspector });

    const result = await service.storeScreenshot({
      projectId: "project-1",
      owner: { kind: "preview-step", runId: "run-1", stepId: "step-1", stepIndex: 1 },
      originalFilename: "home.png",
      contentType: "image/png",
      body: pngBytes()
    });

    expect(result.asset).toMatchObject({
      id: "asset-1",
      projectId: "project-1",
      runId: "run-1",
      stepId: "step-1",
      storageBucket: "asset-test-bucket",
      storageKey: "projects/project-1/runs/run-1/steps/1/asset-1.png",
      originalFilename: "home.png",
      contentType: "image/png",
      byteSize: pngBytes().byteLength,
      width: 1440,
      height: 900,
      status: AssetStatus.Uploaded,
      createdAt: new Date("2026-01-02T03:04:05.000Z")
    });
    expect(result.asset.sha256).toMatch(/^[a-f0-9]{64}$/u);
    await expect(
      storage.headObject({
        key: result.asset.storageKey
      })
    ).resolves.toMatchObject({
      key: result.asset.storageKey,
      contentType: "image/png",
      contentLength: pngBytes().byteLength,
      metadata: {
        assetId: "asset-1",
        projectId: "project-1",
        runId: "run-1",
        sha256: result.asset.sha256
      }
    });
    await expect(service.getAssetsByRun("run-1")).resolves.toHaveLength(1);
    await expect(
      service.getSignedUrl("asset-1", { projectId: "project-1" })
    ).resolves.toMatchObject({
      assetId: "asset-1",
      contentType: "image/png",
      width: 1440,
      height: 900
    });
    expect(imageInspector.inspections).toHaveLength(1);
  });

  it("stores a compressed thumbnail and serves it as the default display url", async () => {
    const repository = new FakeAssetRepository(["asset-1"]);
    const storage = new FakeObjectStorage({
      now: () => new Date("2026-01-02T03:04:05.000Z")
    });
    const thumbnailBody = new Uint8Array([1, 2, 3, 4]);
    const thumbnailGenerator = new FakeThumbnailGenerator({
      body: thumbnailBody,
      contentType: "image/webp",
      byteSize: thumbnailBody.byteLength
    });
    const service = newAssetService({ repository, storage, thumbnailGenerator });

    const result = await service.storeScreenshot({
      projectId: "project-1",
      owner: { kind: "preview-step", runId: "run-1", stepIndex: 1 },
      contentType: "image/png",
      body: pngBytes()
    });

    expect(result.asset.thumbnailStorageKey).toBe(
      "projects/project-1/runs/run-1/steps/1/asset-1_thumb.webp"
    );
    await expect(
      storage.headObject({ key: result.asset.thumbnailStorageKey! })
    ).resolves.toMatchObject({
      contentType: "image/webp",
      contentLength: thumbnailBody.byteLength
    });

    const signedUrl = await service.getSignedUrl("asset-1", { projectId: "project-1" });
    expect(signedUrl.url).not.toBe(signedUrl.originalUrl);
  });

  it("falls back to the original url when no thumbnail could be generated", async () => {
    const service = newAssetService();

    await service.storeScreenshot({
      projectId: "project-1",
      owner: { kind: "preview-step", runId: "run-1", stepIndex: 1 },
      contentType: "image/png",
      body: pngBytes()
    });

    const signedUrl = await service.getSignedUrl("asset-1", { projectId: "project-1" });
    expect(signedUrl.url).toBe(signedUrl.originalUrl);
  });

  it("rejects unsupported screenshot content types", async () => {
    const service = newAssetService();

    await expect(
      service.storeScreenshot({
        projectId: "project-1",
        owner: { kind: "preview-step", runId: "run-1", stepIndex: 1 },
        contentType: "image/svg+xml",
        body: pngBytes()
      })
    ).rejects.toMatchObject({
      code: AssetErrorCode.UnsupportedMediaType
    });
  });

  it("rejects mismatched magic bytes", async () => {
    const service = newAssetService();

    await expect(
      service.storeScreenshot({
        projectId: "project-1",
        owner: { kind: "preview-step", runId: "run-1", stepIndex: 1 },
        contentType: "image/png",
        body: jpegBytes()
      })
    ).rejects.toMatchObject({
      code: AssetErrorCode.ValidationError,
      details: [
        expect.objectContaining({
          code: "magic_bytes_mismatch"
        })
      ]
    });
  });

  it("rejects screenshots over the configured size limit", async () => {
    const service = newAssetService({ maxBytes: 8 });

    await expect(
      service.storeScreenshot({
        projectId: "project-1",
        owner: { kind: "preview-step", runId: "run-1", stepIndex: 1 },
        contentType: "image/png",
        body: pngBytes()
      })
    ).rejects.toMatchObject({
      code: AssetErrorCode.PayloadTooLarge
    });
  });

  it("stores checklist screenshots under the result instead of a preview run", async () => {
    const repository = new FakeAssetRepository(["asset-1"]);
    const storage = new FakeObjectStorage();
    const service = newAssetService({ repository, storage });

    const result = await service.storeScreenshot({
      projectId: "project-1",
      owner: { kind: "checklist-result", checklistItemResultId: "result-1" },
      contentType: "image/png",
      body: pngBytes()
    });

    expect(result.asset.runId).toBeUndefined();
    expect(result.asset.checklistItemResultId).toBe("result-1");
    expect(result.asset.storageKey).toBe(
      "projects/project-1/checklist-results/result-1/asset-1.png"
    );
    await expect(
      service.getAssetsByChecklistItemResults(["result-1"])
    ).resolves.toHaveLength(1);
    await expect(
      service.getAssetsByChecklistItemResults(["result-1", "result-2"])
    ).resolves.toHaveLength(1);
  });

  it("removes the stored object and thumbnail when an asset is deleted", async () => {
    const repository = new FakeAssetRepository(["asset-1"]);
    const storage = new FakeObjectStorage();
    const thumbnailBody = new Uint8Array([1, 2, 3, 4]);
    const service = newAssetService({
      repository,
      storage,
      thumbnailGenerator: new FakeThumbnailGenerator({
        body: thumbnailBody,
        contentType: "image/webp",
        byteSize: thumbnailBody.byteLength
      })
    });

    const stored = await service.storeScreenshot({
      projectId: "project-1",
      owner: { kind: "checklist-result", checklistItemResultId: "result-1" },
      contentType: "image/png",
      body: pngBytes()
    });

    await service.deleteAsset(stored.asset);

    await expect(repository.findById("asset-1")).resolves.toBeNull();
    await expect(storage.headObject({ key: stored.asset.storageKey })).resolves.toBeNull();
    await expect(
      storage.headObject({ key: stored.asset.thumbnailStorageKey! })
    ).resolves.toBeNull();
  });

  it("returns STORAGE_UPLOAD_FAILED when object storage upload fails", async () => {
    const repository = new FakeAssetRepository(["asset-1"]);
    const service = newAssetService({
      repository,
      storage: new FailingObjectStorage()
    });

    await expect(
      service.storeScreenshot({
        projectId: "project-1",
        owner: { kind: "preview-step", runId: "run-1", stepIndex: 1 },
        contentType: "image/png",
        body: pngBytes()
      })
    ).rejects.toMatchObject({
      code: AssetErrorCode.StorageUploadFailed
    });
    await expect(repository.findByRunId("run-1")).resolves.toEqual([]);
  });
});

function newAssetService(
  overrides: {
    repository?: FakeAssetRepository;
    storage?: FakeObjectStorage | FailingObjectStorage;
    imageInspector?: FakeImageInspector;
    thumbnailGenerator?: FakeThumbnailGenerator;
    maxBytes?: number;
  } = {}
): AssetService {
  return new AssetService({
    repository: overrides.repository ?? new FakeAssetRepository(["asset-1"]),
    storage: overrides.storage ?? new FakeObjectStorage(),
    imageInspector: overrides.imageInspector ?? new FakeImageInspector(),
    hashService: new CryptoHashService(),
    clock: new FixedClock(),
    storageBucket: "asset-test-bucket",
    signedUrlExpiresInSeconds: 60,
    ...(overrides.thumbnailGenerator !== undefined
      ? { thumbnailGenerator: overrides.thumbnailGenerator }
      : {}),
    ...(overrides.maxBytes !== undefined
      ? { screenshotFilePolicyOptions: { maxBytes: overrides.maxBytes } }
      : {})
  });
}
