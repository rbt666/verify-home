import {
  buildChecklistAssetStorageKeyFromContentType,
  buildChecklistAssetThumbnailStorageKey,
  buildStepAssetStorageKeyFromContentType,
  buildStepAssetThumbnailStorageKey
} from "@verify-home/storage";

import type { ScreenshotOwner } from "./screenshot-owner.js";

export interface BuildScreenshotStorageKeyInput {
  projectId: string;
  owner: ScreenshotOwner;
  assetId: string;
  contentType: string;
}

export interface BuildScreenshotThumbnailStorageKeyInput {
  projectId: string;
  owner: ScreenshotOwner;
  assetId: string;
}

export class StorageKeyPolicy {
  buildScreenshotStorageKey(input: BuildScreenshotStorageKeyInput): string {
    if (input.owner.kind === "checklist-result") {
      return buildChecklistAssetStorageKeyFromContentType({
        projectId: input.projectId,
        checklistItemResultId: input.owner.checklistItemResultId,
        assetId: input.assetId,
        contentType: input.contentType
      });
    }

    return buildStepAssetStorageKeyFromContentType({
      projectId: input.projectId,
      runId: input.owner.runId,
      stepIndex: input.owner.stepIndex,
      assetId: input.assetId,
      contentType: input.contentType
    });
  }

  buildScreenshotThumbnailStorageKey(
    input: BuildScreenshotThumbnailStorageKeyInput
  ): string {
    if (input.owner.kind === "checklist-result") {
      return buildChecklistAssetThumbnailStorageKey({
        projectId: input.projectId,
        checklistItemResultId: input.owner.checklistItemResultId,
        assetId: input.assetId
      });
    }

    return buildStepAssetThumbnailStorageKey({
      projectId: input.projectId,
      runId: input.owner.runId,
      stepIndex: input.owner.stepIndex,
      assetId: input.assetId
    });
  }
}
