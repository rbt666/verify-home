import { describe, expect, it } from "vitest";

import { StorageKeyPolicy } from "../../domain/storage-key-policy.js";

describe("StorageKeyPolicy", () => {
  it("builds step screenshot keys from run, step, asset, and content type", () => {
    const policy = new StorageKeyPolicy();

    expect(
      policy.buildScreenshotStorageKey({
        projectId: "project-1",
        owner: { kind: "preview-step", runId: "run-1", stepIndex: 2 },
        assetId: "asset-1",
        contentType: "image/png"
      })
    ).toBe("projects/project-1/runs/run-1/steps/2/asset-1.png");
  });

  it("encodes path-like identifiers instead of allowing key traversal", () => {
    const policy = new StorageKeyPolicy();

    expect(
      policy.buildScreenshotStorageKey({
        projectId: "project/../1",
        owner: { kind: "preview-step", runId: "run#1", stepIndex: 1 },
        assetId: "asset?1",
        contentType: "image/webp"
      })
    ).toBe("projects/project%2F..%2F1/runs/run%231/steps/1/asset%3F1.webp");
  });

  it("keeps checklist screenshots on a separate prefix from preview runs", () => {
    const policy = new StorageKeyPolicy();
    const owner = { kind: "checklist-result", checklistItemResultId: "result-1" } as const;

    expect(
      policy.buildScreenshotStorageKey({
        projectId: "project-1",
        owner,
        assetId: "asset-1",
        contentType: "image/png"
      })
    ).toBe("projects/project-1/checklist-results/result-1/asset-1.png");

    expect(
      policy.buildScreenshotThumbnailStorageKey({
        projectId: "project-1",
        owner,
        assetId: "asset-1"
      })
    ).toBe("projects/project-1/checklist-results/result-1/asset-1_thumb.webp");
  });
});
