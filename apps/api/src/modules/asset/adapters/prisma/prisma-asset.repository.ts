import { randomUUID } from "node:crypto";

import { AssetStatus, type ScreenshotAsset } from "../../domain/index.js";
import type { NewScreenshotAsset } from "../../domain/entities.js";
import type { AssetRepository } from "../../ports/asset-repository.js";

type PrismaScreenshotAssetStatus = "UPLOADED" | "VERIFIED" | "REJECTED" | "DELETED";

interface PrismaScreenshotAssetRecord {
  id: string;
  projectId: string;
  runId: string | null;
  stepId: string | null;
  checklistItemResultId: string | null;
  storageBucket: string;
  storageKey: string;
  originalFilename: string | null;
  contentType: string;
  byteSize: bigint | number;
  width: number | null;
  height: number | null;
  thumbnailStorageKey: string | null;
  sha256: string;
  status: PrismaScreenshotAssetStatus;
  createdAt: Date;
}

interface PrismaScreenshotAssetCreateData {
  id: string;
  projectId: string;
  runId?: string;
  stepId?: string;
  checklistItemResultId?: string;
  storageBucket: string;
  storageKey: string;
  originalFilename?: string;
  contentType: string;
  byteSize: bigint;
  width?: number;
  height?: number;
  thumbnailStorageKey?: string;
  sha256: string;
  status: PrismaScreenshotAssetStatus;
  createdAt: Date;
}

interface PrismaScreenshotAssetDelegate {
  create(args: {
    data: PrismaScreenshotAssetCreateData;
  }): Promise<PrismaScreenshotAssetRecord>;
  findUnique(args: {
    where: { id: string };
  }): Promise<PrismaScreenshotAssetRecord | null>;
  findMany(args: {
    where:
      | { runId: string }
      | { checklistItemResultId: { in: readonly string[] } };
    orderBy: { createdAt: "asc" };
  }): Promise<PrismaScreenshotAssetRecord[]>;
  delete(args: { where: { id: string } }): Promise<PrismaScreenshotAssetRecord>;
}

export interface PrismaAssetClient {
  screenshotAsset: PrismaScreenshotAssetDelegate;
}

export class PrismaAssetRepository implements AssetRepository {
  constructor(private readonly prisma: PrismaAssetClient) {}

  async nextAssetId(): Promise<string> {
    return randomUUID();
  }

  async create(asset: NewScreenshotAsset): Promise<ScreenshotAsset> {
    const created = await this.prisma.screenshotAsset.create({
      data: {
        id: asset.id,
        projectId: asset.projectId,
        ...(asset.runId !== undefined ? { runId: asset.runId } : {}),
        ...(asset.stepId !== undefined ? { stepId: asset.stepId } : {}),
        ...(asset.checklistItemResultId !== undefined
          ? { checklistItemResultId: asset.checklistItemResultId }
          : {}),
        storageBucket: asset.storageBucket,
        storageKey: asset.storageKey,
        ...(asset.originalFilename !== undefined
          ? { originalFilename: asset.originalFilename }
          : {}),
        contentType: asset.contentType,
        byteSize: BigInt(asset.byteSize),
        ...(asset.width !== undefined ? { width: asset.width } : {}),
        ...(asset.height !== undefined ? { height: asset.height } : {}),
        ...(asset.thumbnailStorageKey !== undefined
          ? { thumbnailStorageKey: asset.thumbnailStorageKey }
          : {}),
        sha256: asset.sha256,
        status: toPrismaStatus(asset.status),
        createdAt: asset.createdAt
      }
    });

    return fromPrismaRecord(created);
  }

  async findById(assetId: string): Promise<ScreenshotAsset | null> {
    const asset = await this.prisma.screenshotAsset.findUnique({
      where: { id: assetId }
    });

    return asset === null ? null : fromPrismaRecord(asset);
  }

  async findByRunId(runId: string): Promise<ScreenshotAsset[]> {
    const assets = await this.prisma.screenshotAsset.findMany({
      where: { runId },
      orderBy: { createdAt: "asc" }
    });

    return assets.map(fromPrismaRecord);
  }

  async findByChecklistItemResultIds(
    resultIds: readonly string[]
  ): Promise<ScreenshotAsset[]> {
    if (resultIds.length === 0) {
      return [];
    }

    const assets = await this.prisma.screenshotAsset.findMany({
      where: { checklistItemResultId: { in: resultIds } },
      orderBy: { createdAt: "asc" }
    });

    return assets.map(fromPrismaRecord);
  }

  async deleteById(assetId: string): Promise<void> {
    await this.prisma.screenshotAsset.delete({ where: { id: assetId } });
  }
}

function toPrismaStatus(status: ScreenshotAsset["status"]): PrismaScreenshotAssetStatus {
  switch (status) {
    case AssetStatus.Uploaded:
      return "UPLOADED";
    case AssetStatus.Verified:
      return "VERIFIED";
    case AssetStatus.Rejected:
      return "REJECTED";
    case AssetStatus.Deleted:
      return "DELETED";
  }
}

function fromPrismaRecord(record: PrismaScreenshotAssetRecord): ScreenshotAsset {
  return {
    id: record.id,
    projectId: record.projectId,
    ...(record.runId !== null ? { runId: record.runId } : {}),
    ...(record.stepId !== null ? { stepId: record.stepId } : {}),
    ...(record.checklistItemResultId !== null
      ? { checklistItemResultId: record.checklistItemResultId }
      : {}),
    storageBucket: record.storageBucket,
    storageKey: record.storageKey,
    ...(record.originalFilename !== null
      ? { originalFilename: record.originalFilename }
      : {}),
    contentType: record.contentType,
    byteSize: Number(record.byteSize),
    ...(record.width !== null ? { width: record.width } : {}),
    ...(record.height !== null ? { height: record.height } : {}),
    ...(record.thumbnailStorageKey !== null
      ? { thumbnailStorageKey: record.thumbnailStorageKey }
      : {}),
    sha256: record.sha256,
    status: fromPrismaStatus(record.status),
    createdAt: record.createdAt
  };
}

function fromPrismaStatus(status: PrismaScreenshotAssetStatus): ScreenshotAsset["status"] {
  switch (status) {
    case "UPLOADED":
      return AssetStatus.Uploaded;
    case "VERIFIED":
      return AssetStatus.Verified;
    case "REJECTED":
      return AssetStatus.Rejected;
    case "DELETED":
      return AssetStatus.Deleted;
  }
}
