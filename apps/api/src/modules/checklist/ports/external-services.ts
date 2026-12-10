import type {
  AssetViewerContext,
  SignedAssetUrl,
  StoreScreenshotInput,
  StoreScreenshotResult
} from "../../asset/application/index.js";
import type { ScreenshotAsset } from "../../asset/domain/index.js";
import type { ProjectPermissionPort } from "../../project/ports/project-permission.port.js";
import type { RequirementWritePort } from "../../requirement/ports/repositories.js";

/**
 * 截图只能走 AssetModule 暴露的 port，不直接碰它的 repository 或对象存储 adapter。
 */
export interface ChecklistAssetPort {
  storeScreenshot(input: StoreScreenshotInput): Promise<StoreScreenshotResult>;
  signAsset(asset: ScreenshotAsset, viewer: AssetViewerContext): Promise<SignedAssetUrl>;
  getAsset(assetId: string): Promise<ScreenshotAsset | null>;
  getAssetsByChecklistItemResults(
    resultIds: readonly string[]
  ): Promise<ScreenshotAsset[]>;
  deleteAsset(asset: ScreenshotAsset): Promise<void>;
  removeStoredObjects(asset: {
    storageKey: string;
    thumbnailStorageKey?: string;
  }): Promise<void>;
}

export type { ProjectPermissionPort, RequirementWritePort };
