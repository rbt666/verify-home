import { AssetStatus } from "../domain/asset-status.js";
import type { ScreenshotAsset } from "../domain/entities.js";
import {
  AssetNotFoundError,
  AssetStorageUploadFailedError
} from "../domain/errors.js";
import {
  ScreenshotFilePolicy,
  type ScreenshotFilePolicyOptions
} from "../domain/screenshot-file-policy.js";
import type { ScreenshotOwner } from "../domain/screenshot-owner.js";
import { StorageKeyPolicy } from "../domain/storage-key-policy.js";
import type { AssetRepository } from "../ports/asset-repository.js";
import type { Clock } from "../ports/clock.js";
import type { HashService } from "../ports/hash-service.js";
import type { ImageInspector } from "../ports/image-inspector.js";
import type { ObjectStoragePort } from "../ports/object-storage.js";
import { NoopThumbnailGenerator, type ThumbnailGenerator } from "../ports/thumbnail-generator.js";

export interface AssetViewerContext {
  userId?: string;
  tokenId?: string;
  projectId?: string;
  shareLinkId?: string;
}

export interface StoreScreenshotInput {
  projectId: string;
  owner: ScreenshotOwner;
  originalFilename?: string;
  contentType: string;
  body: Uint8Array | ArrayBuffer;
}

export interface StoreScreenshotResult {
  asset: ScreenshotAsset;
}

export interface SignedAssetUrl {
  assetId: string;
  url: string;
  originalUrl: string;
  expiresAt: Date;
  contentType: string;
  width?: number;
  height?: number;
}

export interface AssetServiceDependencies {
  repository: AssetRepository;
  storage: ObjectStoragePort;
  imageInspector: ImageInspector;
  hashService: HashService;
  clock: Clock;
  storageBucket: string;
  signedUrlExpiresInSeconds?: number;
  cacheControl?: string;
  screenshotFilePolicy?: ScreenshotFilePolicy;
  screenshotFilePolicyOptions?: ScreenshotFilePolicyOptions;
  storageKeyPolicy?: StorageKeyPolicy;
  thumbnailGenerator?: ThumbnailGenerator;
}

export class AssetService {
  private readonly repository: AssetRepository;
  private readonly storage: ObjectStoragePort;
  private readonly imageInspector: ImageInspector;
  private readonly hashService: HashService;
  private readonly clock: Clock;
  private readonly storageBucket: string;
  private readonly signedUrlExpiresInSeconds: number | undefined;
  private readonly cacheControl: string;
  private readonly screenshotFilePolicy: ScreenshotFilePolicy;
  private readonly storageKeyPolicy: StorageKeyPolicy;
  private readonly thumbnailGenerator: ThumbnailGenerator;

  constructor(dependencies: AssetServiceDependencies) {
    this.repository = dependencies.repository;
    this.storage = dependencies.storage;
    this.imageInspector = dependencies.imageInspector;
    this.hashService = dependencies.hashService;
    this.clock = dependencies.clock;
    this.storageBucket = dependencies.storageBucket;
    this.signedUrlExpiresInSeconds = dependencies.signedUrlExpiresInSeconds;
    this.cacheControl =
      dependencies.cacheControl ?? "private, max-age=31536000, immutable";
    this.screenshotFilePolicy =
      dependencies.screenshotFilePolicy ??
      new ScreenshotFilePolicy(dependencies.screenshotFilePolicyOptions);
    this.storageKeyPolicy = dependencies.storageKeyPolicy ?? new StorageKeyPolicy();
    this.thumbnailGenerator = dependencies.thumbnailGenerator ?? new NoopThumbnailGenerator();
  }

  async storeScreenshot(input: StoreScreenshotInput): Promise<StoreScreenshotResult> {
    const body = screenshotBodyToBytes(input.body);
    const file = this.screenshotFilePolicy.validate({
      contentType: input.contentType,
      body
    });
    const assetId = await this.repository.nextAssetId();
    const storageKey = this.storageKeyPolicy.buildScreenshotStorageKey({
      projectId: input.projectId,
      owner: input.owner,
      assetId,
      contentType: file.contentType
    });
    const sha256 = await this.hashService.sha256(body);
    const imageInfo = await this.imageInspector.inspect({
      body,
      contentType: file.contentType
    });

    try {
      await this.storage.putObject({
        key: storageKey,
        body,
        contentType: file.contentType,
        contentLength: file.byteSize,
        metadata: {
          sha256,
          projectId: input.projectId,
          ...(input.owner.kind === "preview-step"
            ? { runId: input.owner.runId }
            : { checklistItemResultId: input.owner.checklistItemResultId }),
          assetId
        },
        cacheControl: this.cacheControl
      });
    } catch (error) {
      throw new AssetStorageUploadFailedError(error);
    }

    const thumbnailStorageKey = await this.storeThumbnail({
      projectId: input.projectId,
      owner: input.owner,
      assetId,
      body,
      contentType: file.contentType
    });

    const asset = await this.repository.create({
      id: assetId,
      projectId: input.projectId,
      ...(input.owner.kind === "preview-step"
        ? {
            runId: input.owner.runId,
            ...(input.owner.stepId !== undefined ? { stepId: input.owner.stepId } : {})
          }
        : { checklistItemResultId: input.owner.checklistItemResultId }),
      storageBucket: this.storageBucket,
      storageKey,
      ...(input.originalFilename !== undefined
        ? { originalFilename: input.originalFilename }
        : {}),
      contentType: file.contentType,
      byteSize: file.byteSize,
      ...(imageInfo.width !== undefined ? { width: imageInfo.width } : {}),
      ...(imageInfo.height !== undefined ? { height: imageInfo.height } : {}),
      ...(thumbnailStorageKey !== undefined ? { thumbnailStorageKey } : {}),
      sha256,
      status: AssetStatus.Uploaded,
      createdAt: this.clock.now()
    });

    return { asset };
  }

  private async storeThumbnail(input: {
    projectId: string;
    owner: ScreenshotOwner;
    assetId: string;
    body: Uint8Array;
    contentType: string;
  }): Promise<string | undefined> {
    const thumbnail = await this.thumbnailGenerator.generate({
      body: input.body,
      contentType: input.contentType
    });

    if (thumbnail === null) {
      return undefined;
    }

    const thumbnailKey = this.storageKeyPolicy.buildScreenshotThumbnailStorageKey({
      projectId: input.projectId,
      owner: input.owner,
      assetId: input.assetId
    });

    try {
      await this.storage.putObject({
        key: thumbnailKey,
        body: thumbnail.body,
        contentType: thumbnail.contentType,
        contentLength: thumbnail.byteSize,
        cacheControl: this.cacheControl
      });
      return thumbnailKey;
    } catch (error) {
      console.error("Failed to upload screenshot thumbnail", error);
      return undefined;
    }
  }

  async getSignedUrl(
    assetId: string,
    viewer: AssetViewerContext
  ): Promise<SignedAssetUrl> {
    const asset = await this.repository.findById(assetId);
    if (asset === null) {
      throw new AssetNotFoundError(assetId);
    }

    return this.signAsset(asset, viewer);
  }

  /** 已持有实体时直接签名，省掉按 id 重查一次。 */
  async signAsset(
    asset: ScreenshotAsset,
    viewer: AssetViewerContext
  ): Promise<SignedAssetUrl> {
    void viewer;

    const originalSignedUrl = await this.storage.getSignedReadUrl({
      key: asset.storageKey,
      ...(this.signedUrlExpiresInSeconds !== undefined
        ? { expiresInSeconds: this.signedUrlExpiresInSeconds }
        : {})
    });

    const displaySignedUrl =
      asset.thumbnailStorageKey === undefined
        ? originalSignedUrl
        : await this.storage.getSignedReadUrl({
            key: asset.thumbnailStorageKey,
            ...(this.signedUrlExpiresInSeconds !== undefined
              ? { expiresInSeconds: this.signedUrlExpiresInSeconds }
              : {})
          });

    return {
      assetId: asset.id,
      url: displaySignedUrl.url,
      originalUrl: originalSignedUrl.url,
      expiresAt: originalSignedUrl.expiresAt,
      contentType: asset.contentType,
      ...(asset.width !== undefined ? { width: asset.width } : {}),
      ...(asset.height !== undefined ? { height: asset.height } : {})
    };
  }

  async getAsset(assetId: string): Promise<ScreenshotAsset | null> {
    return this.repository.findById(assetId);
  }

  async getAssetsByRun(runId: string): Promise<ScreenshotAsset[]> {
    return this.repository.findByRunId(runId);
  }

  async getAssetsByChecklistItemResults(
    resultIds: readonly string[]
  ): Promise<ScreenshotAsset[]> {
    return this.repository.findByChecklistItemResultIds(resultIds);
  }

  /**
   * 删记录并真删对象存储。AssetCleanupService 目前是空实现，兜不了底，
   * 所以对象删除必须在这里显式做；删对象失败只记日志，不阻塞数据库删除
   * ——留一个孤儿对象，好过留一条指向已删文件的记录。
   */
  async deleteAsset(asset: ScreenshotAsset): Promise<void> {
    await this.repository.deleteById(asset.id);
    await this.removeStoredObjects(asset);
  }

  /** 供归属实体级联删除后清理对象存储（数据库行已由 CASCADE 删掉）。 */
  async removeStoredObjects(asset: {
    storageKey: string;
    thumbnailStorageKey?: string;
  }): Promise<void> {
    const keys = [
      asset.storageKey,
      ...(asset.thumbnailStorageKey !== undefined ? [asset.thumbnailStorageKey] : [])
    ];

    await Promise.all(
      keys.map(async (key) => {
        try {
          await this.storage.deleteObject({ key });
        } catch (error) {
          console.error("Failed to delete screenshot object", key, error);
        }
      })
    );
  }
}

function screenshotBodyToBytes(body: Uint8Array | ArrayBuffer): Uint8Array {
  if (body instanceof ArrayBuffer) {
    return new Uint8Array(body.slice(0));
  }

  return new Uint8Array(body);
}
