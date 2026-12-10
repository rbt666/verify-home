import type { AssetStatus } from "./asset-status.js";

export interface ScreenshotAsset {
  id: string;
  projectId: string;
  /** 与 checklistItemResultId 恰有一个存在，见 ScreenshotOwner。 */
  runId?: string;
  stepId?: string;
  checklistItemResultId?: string;
  storageBucket: string;
  storageKey: string;
  originalFilename?: string;
  contentType: string;
  byteSize: number;
  width?: number;
  height?: number;
  thumbnailStorageKey?: string;
  sha256: string;
  status: AssetStatus;
  createdAt: Date;
}

export type NewScreenshotAsset = ScreenshotAsset;
