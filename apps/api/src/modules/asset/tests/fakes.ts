import { FakeObjectStorageAdapter } from "@verify-home/storage";

import type { ScreenshotAsset } from "../domain/entities.js";
import type { AssetRepository } from "../ports/asset-repository.js";
import type { Clock } from "../ports/clock.js";
import type {
  DeleteObjectInput,
  GetSignedReadUrlInput,
  HeadObjectInput,
  ObjectStoragePort,
  PutObjectInput,
  PutObjectResult,
  SignedReadUrl,
  StoredObjectHead
} from "../ports/object-storage.js";
import type {
  ImageInfo,
  ImageInspector,
  InspectImageInput
} from "../ports/image-inspector.js";
import type {
  GeneratedThumbnail,
  GenerateThumbnailInput,
  ThumbnailGenerator
} from "../ports/thumbnail-generator.js";

export class FakeObjectStorage extends FakeObjectStorageAdapter {}

export class FailingObjectStorage implements ObjectStoragePort {
  constructor(private readonly error: Error = new Error("storage failed")) {}

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    void input;
    throw this.error;
  }

  async getSignedReadUrl(input: GetSignedReadUrlInput): Promise<SignedReadUrl> {
    void input;
    throw this.error;
  }

  async deleteObject(input: DeleteObjectInput): Promise<void> {
    void input;
    throw this.error;
  }

  async headObject(input: HeadObjectInput): Promise<StoredObjectHead | null> {
    void input;
    throw this.error;
  }
}

export class FakeImageInspector implements ImageInspector {
  readonly inspections: InspectImageInput[] = [];

  constructor(private readonly imageInfo: ImageInfo = { width: 1280, height: 720 }) {}

  async inspect(input: InspectImageInput): Promise<ImageInfo> {
    this.inspections.push({
      body: new Uint8Array(input.body),
      contentType: input.contentType
    });

    return { ...this.imageInfo };
  }
}

export class FakeThumbnailGenerator implements ThumbnailGenerator {
  readonly requests: GenerateThumbnailInput[] = [];

  constructor(private readonly result: GeneratedThumbnail | null = null) {}

  async generate(input: GenerateThumbnailInput): Promise<GeneratedThumbnail | null> {
    this.requests.push({
      body: new Uint8Array(input.body),
      contentType: input.contentType
    });

    return this.result;
  }
}

export class FakeAssetRepository implements AssetRepository {
  private readonly assets = new Map<string, ScreenshotAsset>();
  private nextIdIndex = 0;

  constructor(private readonly assetIds: string[] = []) {}

  async nextAssetId(): Promise<string> {
    const configured = this.assetIds[this.nextIdIndex];
    this.nextIdIndex += 1;
    return configured ?? `asset-${this.nextIdIndex}`;
  }

  async create(asset: ScreenshotAsset): Promise<ScreenshotAsset> {
    const stored = cloneAsset(asset);
    this.assets.set(stored.id, stored);
    return cloneAsset(stored);
  }

  async findById(assetId: string): Promise<ScreenshotAsset | null> {
    const asset = this.assets.get(assetId);
    return asset === undefined ? null : cloneAsset(asset);
  }

  async findByRunId(runId: string): Promise<ScreenshotAsset[]> {
    return this.sortedWhere((asset) => asset.runId === runId);
  }

  async findByChecklistItemResultIds(
    resultIds: readonly string[]
  ): Promise<ScreenshotAsset[]> {
    return this.sortedWhere(
      (asset) =>
        asset.checklistItemResultId !== undefined &&
        resultIds.includes(asset.checklistItemResultId)
    );
  }

  async deleteById(assetId: string): Promise<void> {
    this.assets.delete(assetId);
  }

  private sortedWhere(
    predicate: (asset: ScreenshotAsset) => boolean
  ): ScreenshotAsset[] {
    return [...this.assets.values()]
      .filter(predicate)
      .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime())
      .map(cloneAsset);
  }
}

export class FixedClock implements Clock {
  constructor(private readonly fixedNow: Date = new Date("2026-01-02T03:04:05.000Z")) {}

  now(): Date {
    return new Date(this.fixedNow);
  }
}

function cloneAsset(asset: ScreenshotAsset): ScreenshotAsset {
  return {
    ...asset,
    createdAt: new Date(asset.createdAt)
  };
}
