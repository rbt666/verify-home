import type { PreviewStep } from "../domain/entities.js";
import type { PreviewStepMetadataObject } from "../domain/metadata.js";

export interface PreviewStepCreateInput {
  readonly stepIndex: number;
  readonly clientStepId?: string;
  readonly title?: string;
  readonly action?: string;
  readonly description?: string;
  readonly pageName?: string;
  readonly pageUrl?: string;
  readonly screenshotAssetId?: string;
  readonly capturedAt?: Date;
  readonly durationMs?: number;
  readonly metadata?: PreviewStepMetadataObject;
}

export interface PersistablePreviewStepInput extends Omit<PreviewStepCreateInput, "screenshotAssetId"> {
  readonly screenshotAssetId: string;
}

export interface PreviewStepWritePort {
  createSteps(runId: string, steps: readonly PreviewStepCreateInput[]): Promise<readonly PreviewStep[]>;
}

export interface PreviewStepReadPort {
  listSteps(runId: string): Promise<readonly PreviewStep[]>;
}

export interface PreviewStepRepository {
  createSteps(runId: string, steps: readonly PersistablePreviewStepInput[]): Promise<readonly PreviewStep[]>;
  listSteps(runId: string): Promise<readonly PreviewStep[]>;
}
