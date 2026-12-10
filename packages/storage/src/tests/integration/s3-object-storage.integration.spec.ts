import { describe, expect, it } from "vitest";

import {
  S3ObjectStorageAdapter,
  buildStepAssetStorageKeyFromContentType
} from "../../index.js";

const endpoint =
  process.env.STORAGE_INTEGRATION_ENDPOINT ?? process.env.MINIO_ENDPOINT;
const bucket =
  process.env.STORAGE_INTEGRATION_BUCKET ?? process.env.MINIO_BUCKET;
const accessKeyId =
  process.env.STORAGE_INTEGRATION_ACCESS_KEY_ID ??
  process.env.MINIO_ACCESS_KEY;
const secretAccessKey =
  process.env.STORAGE_INTEGRATION_SECRET_ACCESS_KEY ??
  process.env.MINIO_SECRET_KEY;

const hasMinioConfig =
  endpoint !== undefined &&
  bucket !== undefined &&
  accessKeyId !== undefined &&
  secretAccessKey !== undefined;

describe.skipIf(!hasMinioConfig)("S3ObjectStorageAdapter integration", () => {
  it("puts, heads, signs, reads, and deletes an object", async () => {
    const storage = new S3ObjectStorageAdapter({
      endpoint: endpoint as string,
      bucket: bucket as string,
      region: process.env.STORAGE_INTEGRATION_REGION ?? "us-east-1",
      forcePathStyle: true,
      credentials: {
        accessKeyId: accessKeyId as string,
        secretAccessKey: secretAccessKey as string
      }
    });
    const key = buildStepAssetStorageKeyFromContentType({
      projectId: "integration-project",
      runId: `run-${Date.now()}`,
      stepIndex: 0,
      assetId: "asset-1",
      contentType: "image/png"
    });

    try {
      await storage.putObject({
        key,
        body: "minio integration body",
        contentType: "image/png",
        metadata: { test: "storage" }
      });

      const head = await storage.headObject({ key });
      expect(head).toMatchObject({
        key,
        contentType: "image/png",
        contentLength: 22
      });

      const signedUrl = await storage.getSignedReadUrl({
        key,
        expiresInSeconds: 60
      });
      expect(signedUrl.url).toContain(key);
      expect(signedUrl.expiresAt.getTime()).toBeGreaterThan(Date.now());

      const response = await fetch(signedUrl.url);
      expect(response.status).toBe(200);
      await expect(response.text()).resolves.toBe("minio integration body");
    } finally {
      await storage.deleteObject({ key });
    }

    await expect(storage.headObject({ key })).resolves.toBeNull();
  });
});
