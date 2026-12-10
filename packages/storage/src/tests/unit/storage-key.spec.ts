import { describe, expect, it } from "vitest";

import {
  UnsupportedContentTypeError,
  UnsafeObjectExtensionError,
  buildStepAssetStorageKey,
  buildStepAssetStorageKeyFromContentType,
  buildStepAssetThumbnailStorageKey,
  extensionFromContentType
} from "../../index.js";
import { InvalidStorageKeyInputError } from "../../storage-key.js";

describe("storage key builder", () => {
  it("builds the expected step asset path", () => {
    expect(
      buildStepAssetStorageKey({
        projectId: "project-1",
        runId: "run-1",
        stepIndex: 2,
        assetId: "asset-1",
        extension: "png"
      })
    ).toBe("projects/project-1/runs/run-1/steps/2/asset-1.png");
  });

  it("builds keys from content type and reserves thumbnail keys as webp", () => {
    expect(
      buildStepAssetStorageKeyFromContentType({
        projectId: "project-1",
        runId: "run-1",
        stepIndex: 0,
        assetId: "asset-1",
        contentType: "Image/JPEG; charset=binary"
      })
    ).toBe("projects/project-1/runs/run-1/steps/0/asset-1.jpg");

    expect(
      buildStepAssetThumbnailStorageKey({
        projectId: "project-1",
        runId: "run-1",
        stepIndex: 0,
        assetId: "asset-1"
      })
    ).toBe("projects/project-1/runs/run-1/steps/0/asset-1_thumb.webp");
  });

  it("rejects unsafe or unsupported extensions", () => {
    expect(() =>
      buildStepAssetStorageKey({
        projectId: "project-1",
        runId: "run-1",
        stepIndex: 0,
        assetId: "asset-1",
        extension: ".png"
      })
    ).toThrow(UnsafeObjectExtensionError);

    expect(() =>
      buildStepAssetStorageKey({
        projectId: "project-1",
        runId: "run-1",
        stepIndex: 0,
        assetId: "asset-1",
        extension: "png/evil"
      })
    ).toThrow(UnsafeObjectExtensionError);

    expect(() => extensionFromContentType("image/svg+xml")).toThrow(
      UnsupportedContentTypeError
    );
  });

  it("encodes special characters in key segments instead of creating new path parts", () => {
    expect(
      buildStepAssetStorageKey({
        projectId: "project / ../β",
        runId: "run#1",
        stepIndex: 7,
        assetId: "asset?=x",
        extension: "webp"
      })
    ).toBe(
      "projects/project%20%2F%20..%2F%CE%B2/runs/run%231/steps/7/asset%3F%3Dx.webp"
    );
  });

  it("rejects empty segments and invalid step index", () => {
    expect(() =>
      buildStepAssetStorageKey({
        projectId: " ",
        runId: "run-1",
        stepIndex: 0,
        assetId: "asset-1",
        extension: "png"
      })
    ).toThrow(InvalidStorageKeyInputError);

    expect(() =>
      buildStepAssetStorageKey({
        projectId: "project-1",
        runId: "run-1",
        stepIndex: -1,
        assetId: "asset-1",
        extension: "png"
      })
    ).toThrow(InvalidStorageKeyInputError);
  });
});
