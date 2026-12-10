import type { NewScreenshotAsset, ScreenshotAsset } from "../domain/entities.js";

export interface AssetRepository {
  nextAssetId(): Promise<string>;
  create(asset: NewScreenshotAsset): Promise<ScreenshotAsset>;
  findById(assetId: string): Promise<ScreenshotAsset | null>;
  findByRunId(runId: string): Promise<ScreenshotAsset[]>;
  findByChecklistItemResultIds(resultIds: readonly string[]): Promise<ScreenshotAsset[]>;
  deleteById(assetId: string): Promise<void>;
}
