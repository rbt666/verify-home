import type {
  AssetViewerContext,
  SignedAssetUrl,
  StoreScreenshotInput,
  StoreScreenshotResult
} from "../../asset/application/index.js";
import type { ScreenshotAsset } from "../../asset/domain/index.js";
import type {
  RequirementReadPort,
  RequirementWritePort
} from "../../requirement/ports/repositories.js";
import type {
  PreviewStepReadPort,
  PreviewStepWritePort
} from "../../preview-step/ports/preview-step-repository.js";
import type { ProjectPermissionPort } from "../../project/ports/project-permission.port.js";

export interface AssetWritePort {
  storeScreenshot(input: StoreScreenshotInput): Promise<StoreScreenshotResult>;
}

export interface AssetReadPort {
  getSignedUrl(assetId: string, viewer: AssetViewerContext): Promise<SignedAssetUrl>;
  getAssetsByRun(runId: string): Promise<readonly ScreenshotAsset[]>;
}

export type {
  ProjectPermissionPort,
  RequirementReadPort,
  RequirementWritePort,
  PreviewStepReadPort,
  PreviewStepWritePort
};
