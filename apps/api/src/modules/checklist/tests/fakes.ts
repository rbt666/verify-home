import {
  ChecklistItemResultStatus,
  ChecklistStatus,
  type ChecklistPushInput
} from "@verify-home/shared";

import { AssetStatus, type ScreenshotAsset } from "../../asset/domain/index.js";
import type {
  SignedAssetUrl,
  StoreScreenshotInput,
  StoreScreenshotResult
} from "../../asset/application/index.js";
import { RequirementStatus, type Requirement } from "../../requirement/domain/entities.js";
import { parseRequirementKey } from "../../requirement/domain/value-objects.js";
import type { UpsertRequirementInput } from "../../requirement/ports/repositories.js";
import type {
  ChecklistDetail,
  ChecklistItemContext,
  ChecklistItemResult
} from "../domain/entities.js";
import type {
  ChecklistAssetPort,
  ProjectPermissionPort,
  RequirementWritePort
} from "../ports/external-services.js";
import {
  IdempotencyKeyStatus,
  type ChecklistIdempotencyRecord,
  type ChecklistIdempotencyRepository,
  type ChecklistRepository,
  type Clock,
  type ImportChecklistInput,
  type ImportChecklistResult,
  type MarkIdempotencySucceededInput,
  type ReserveIdempotencyInput,
  type TransactionPort,
  type UpdateResultInput
} from "../ports/repositories.js";

export class FixedClock implements Clock {
  public constructor(private readonly fixedNow = new Date("2026-08-13T08:00:00.000Z")) {}

  public now(): Date {
    return new Date(this.fixedNow);
  }
}

export class NoopTransactionPort implements TransactionPort {
  public runCount = 0;

  public async run<TResult>(operation: () => Promise<TResult>): Promise<TResult> {
    this.runCount += 1;
    return operation();
  }
}

export class FakeChecklistRepository implements ChecklistRepository {
  private readonly details = new Map<string, ChecklistDetail>();
  private nextChecklistId = 1;
  private nextGroupId = 1;
  private nextItemId = 1;
  private nextResultId = 1;
  public readonly imports: ImportChecklistInput[] = [];

  public seed(detail: ChecklistDetail): void {
    this.details.set(detailKey(detail.projectId, detail.slug), cloneDetail(detail));
  }

  public async findDetailByProjectAndSlug(
    projectId: string,
    slug: string
  ): Promise<ChecklistDetail | null> {
    const detail = this.details.get(detailKey(projectId, slug));
    return detail === undefined ? null : cloneDetail(detail);
  }

  public async findItemContext(itemId: string): Promise<ChecklistItemContext | null> {
    for (const checklist of this.details.values()) {
      for (const group of checklist.groups) {
        const item = group.items.find((candidate) => candidate.id === itemId);
        if (item !== undefined) {
          return {
            itemId,
            resultId: item.result.id,
            checklistId: checklist.id,
            projectId: checklist.projectId,
            needsScreenshot: item.needsScreenshot
          };
        }
      }
    }
    return null;
  }

  public async importChecklist(input: ImportChecklistInput): Promise<ImportChecklistResult> {
    this.imports.push(input);
    const key = detailKey(input.projectId, input.payload.slug);
    const existing = this.details.get(key);
    const checklistId = existing?.id ?? `checklist-${this.nextChecklistId++}`;
    const oldItems = new Map(
      existing?.groups.flatMap((group) => group.items).map((item) => [item.key, item]) ?? []
    );
    let keptResultCount = 0;
    let resetResultCount = 0;

    const groups = input.payload.groups.map((group, groupIndex) => ({
      id:
        existing?.groups.find((candidate) => candidate.key === group.key)?.id ??
        `group-${this.nextGroupId++}`,
      key: group.key,
      groupIndex,
      title: group.title,
      ...(group.risk !== undefined ? { risk: group.risk } : {}),
      ...(group.whenLabel !== undefined ? { whenLabel: group.whenLabel } : {}),
      ...(group.note !== undefined ? { note: group.note } : {}),
      layout: group.layout,
      items: group.items.map((item, itemIndex) => {
        const oldItem = oldItems.get(item.key);
        const contentHash = input.contentHashes[groupIndex]?.[itemIndex];
        if (contentHash === undefined) {
          throw new Error("contentHashes must align with payload groups and items");
        }

        let result: ChecklistItemResult;
        if (oldItem === undefined) {
          const itemId = `item-${this.nextItemId++}`;
          result = {
            id: `result-${this.nextResultId++}`,
            itemId,
            status: ChecklistItemResultStatus.Pending,
            staleNote: false,
            version: 0,
            updatedAt: new Date(input.now)
          };
          return {
            id: itemId,
            key: item.key,
            itemIndex,
            title: item.title,
            ...(item.path !== undefined ? { path: item.path } : {}),
            fields: item.fields,
            needsScreenshot: item.needsScreenshot,
            contentHash,
            result
          };
        }

        if (oldItem.contentHash === contentHash) {
          keptResultCount += 1;
          result = cloneResult(oldItem.result);
        } else {
          resetResultCount += 1;
          result = {
            ...cloneResult(oldItem.result),
            status: ChecklistItemResultStatus.Pending,
            staleNote: true,
            version: oldItem.result.version + 1,
            updatedAt: new Date(input.now)
          };
        }

        return {
          id: oldItem.id,
          key: item.key,
          itemIndex,
          title: item.title,
          ...(item.path !== undefined ? { path: item.path } : {}),
          fields: item.fields,
          needsScreenshot: item.needsScreenshot,
          contentHash,
          result
        };
      })
    }));

    const detail: ChecklistDetail = {
      roundId: crypto.randomUUID(),
      id: checklistId,
      projectId: input.projectId,
      requirementId: input.requirementId,
      slug: input.payload.slug,
      title: input.payload.title,
      ...(input.payload.eyebrow !== undefined ? { eyebrow: input.payload.eyebrow } : {}),
      ...(input.payload.lede !== undefined ? { lede: input.payload.lede } : {}),
      ...(input.payload.tally !== undefined ? { tally: input.payload.tally } : {}),
      ...(input.payload.banner !== undefined ? { banner: input.payload.banner } : {}),
      ...(input.payload.footer !== undefined ? { footer: input.payload.footer } : {}),
      status: ChecklistStatus.Active,
      createdAt: existing?.createdAt ?? new Date(input.now),
      updatedAt: new Date(input.now),
      groups
    };
    this.details.set(key, cloneDetail(detail));

    return {
      checklistId,
      slug: input.payload.slug,
      created: existing === undefined,
      itemCount: groups.reduce((count, group) => count + group.items.length, 0),
      keptResultCount,
      resetResultCount,
      orphanedScreenshots: []
    };
  }

  public async updateResult(input: UpdateResultInput): Promise<ChecklistItemResult | null> {
    for (const [key, checklist] of this.details) {
      for (const group of checklist.groups) {
        const itemIndex = group.items.findIndex((item) => item.id === input.itemId);
        const item = group.items[itemIndex];
        if (item === undefined) {
          continue;
        }
        if (item.result.version !== input.expectedVersion) {
          return null;
        }

        const previous = cloneResult(item.result);
        if (input.note === null) {
          delete (previous as { note?: string }).note;
        }
        const result: ChecklistItemResult = {
          ...previous,
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.note !== undefined
            ? input.note === null
              ? { staleNote: false }
              : { note: input.note, staleNote: false }
            : {}),
          lastEditedByUserId: input.userId,
          lastEditedByDisplayName: input.userId,
          version: item.result.version + 1,
          updatedAt: new Date(input.now)
        };
        const normalizedResult = removeUndefinedNote(result);
        const nextItems = [...group.items];
        nextItems[itemIndex] = { ...item, result: normalizedResult };
        const nextGroups = checklist.groups.map((candidate) =>
          candidate.id === group.id ? { ...candidate, items: nextItems } : candidate
        );
        this.details.set(key, cloneDetail({ ...checklist, groups: nextGroups }));
        return cloneResult(normalizedResult);
      }
    }
    return null;
  }

  public async findResultByItemId(itemId: string): Promise<ChecklistItemResult | null> {
    for (const checklist of this.details.values()) {
      for (const group of checklist.groups) {
        const item = group.items.find((candidate) => candidate.id === itemId);
        if (item !== undefined) {
          return cloneResult(item.result);
        }
      }
    }
    return null;
  }

  public async findChecklistIdByResultId(resultId: string): Promise<string | null> {
    for (const checklist of this.details.values()) {
      if (
        checklist.groups.some((group) =>
          group.items.some((item) => item.result.id === resultId)
        )
      ) {
        return checklist.id;
      }
    }
    return null;
  }

  public async markSubmitted(checklistId: string, roundId: string, userId: string, now: Date): Promise<boolean> {
    if (![...this.details.values()].some((row) => row.id === checklistId && row.roundId === roundId)) return false;
    this.updateChecklist(checklistId, {
      submittedAt: new Date(now),
      submittedByUserId: userId,
      updatedAt: new Date(now)
    });
    return true;
  }

  public async clearSubmission(checklistId: string, now: Date): Promise<void> {
    this.updateChecklist(checklistId, { updatedAt: new Date(now) }, true);
  }

  private updateChecklist(
    checklistId: string,
    patch: Partial<ChecklistDetail>,
    clearSubmission = false
  ): void {
    for (const [key, checklist] of this.details) {
      if (checklist.id !== checklistId) {
        continue;
      }
      const updated = {
        ...checklist,
        ...patch
      } as ChecklistDetail;
      if (clearSubmission) {
        delete (updated as { submittedAt?: Date }).submittedAt;
        delete (updated as { submittedByUserId?: string }).submittedByUserId;
      }
      this.details.set(key, cloneDetail(updated));
      return;
    }
  }
}

export class FakeChecklistIdempotencyRepository
  implements ChecklistIdempotencyRepository
{
  private readonly records = new Map<string, ChecklistIdempotencyRecord>();

  public async findByProjectAndKey(
    projectId: string,
    key: string
  ): Promise<ChecklistIdempotencyRecord | null> {
    const record = this.records.get(detailKey(projectId, key));
    return record === undefined ? null : cloneIdempotency(record);
  }

  public async reserve(input: ReserveIdempotencyInput): Promise<boolean> {
    const mapKey = detailKey(input.projectId, input.key);
    const existing = this.records.get(mapKey);

    if (existing !== undefined && !isReacquirable(existing, input.now)) {
      return false;
    }

    this.records.set(mapKey, {
      projectId: input.projectId,
      key: input.key,
      requestHash: input.requestHash,
      status: IdempotencyKeyStatus.InProgress,
      responseChecklistId: null,
      responseStatusCode: null,
      responseBody: null,
      lockOwner: input.lockOwner,
      lockedUntil: new Date(input.lockedUntil),
      expiresAt: new Date(input.expiresAt)
    });
    return true;
  }

  public async markSucceeded(
    projectId: string,
    key: string,
    input: MarkIdempotencySucceededInput
  ): Promise<boolean> {
    const mapKey = detailKey(projectId, key);
    const record = this.records.get(mapKey);
    if (record === undefined) {
      throw new Error(`Idempotency key ${key} was not reserved`);
    }
    if (
      record.status !== IdempotencyKeyStatus.InProgress ||
      record.lockOwner !== input.expectedLockOwner
    ) {
      return false;
    }
    this.records.set(mapKey, {
      ...record,
      status: IdempotencyKeyStatus.Succeeded,
      responseChecklistId: input.responseChecklistId,
      responseStatusCode: input.responseStatusCode,
      responseBody: input.responseBody,
      lockOwner: null,
      lockedUntil: null
    });
    return true;
  }

  public async markFailed(
    projectId: string,
    key: string,
    expectedLockOwner: string,
    now: Date
  ): Promise<boolean> {
    void now;
    const mapKey = detailKey(projectId, key);
    const record = this.records.get(mapKey);
    if (record === undefined) {
      return false;
    }
    if (
      record.status !== IdempotencyKeyStatus.InProgress ||
      record.lockOwner !== expectedLockOwner
    ) {
      return false;
    }
    this.records.set(mapKey, {
      ...record,
      status: IdempotencyKeyStatus.Failed,
      lockOwner: null,
      lockedUntil: null
    });
    return true;
  }
}

export class FakeRequirementWritePort implements RequirementWritePort {
  public readonly upserts: { projectId: string; input: UpsertRequirementInput }[] = [];

  public async upsertRequirement(
    projectId: string,
    input: UpsertRequirementInput
  ): Promise<Requirement> {
    this.upserts.push({ projectId, input });
    const now = new Date("2026-08-13T08:00:00.000Z");
    return {
      id: `requirement-${input.key}`,
      projectId,
      key: parseRequirementKey(input.key),
      title: input.title ?? input.key,
      description: null,
      sourceUrl: null,
      status: RequirementStatus.Active,
      createdAt: now,
      updatedAt: now
    };
  }

  public async archiveRequirement(): Promise<Requirement> {
    throw new Error("archiveRequirement is not used by ChecklistModule tests");
  }
}

export class FakeProjectPermissionPort implements ProjectPermissionPort {
  public readonly viewAssertions: { userId: string; projectId: string }[] = [];
  public readonly reviewAssertions: { userId: string; projectId: string }[] = [];
  public denied = false;

  public async assertCanViewProject(userId: string, projectId: string): Promise<void> {
    this.viewAssertions.push({ userId, projectId });
    this.assertAllowed();
  }

  public async assertCanReview(userId: string, projectId: string): Promise<void> {
    this.reviewAssertions.push({ userId, projectId });
    this.assertAllowed();
  }

  public async assertCanManageToken(): Promise<void> {
    this.assertAllowed();
  }

  private assertAllowed(): void {
    if (this.denied) {
      throw new Error("permission denied");
    }
  }
}

export class FakeChecklistAssetPort implements ChecklistAssetPort {
  private readonly assets = new Map<string, ScreenshotAsset>();
  private nextAssetId = 1;
  public readonly removedObjects: { storageKey: string; thumbnailStorageKey?: string }[] = [];

  public seed(asset: ScreenshotAsset): void {
    this.assets.set(asset.id, cloneAsset(asset));
  }

  public async storeScreenshot(input: StoreScreenshotInput): Promise<StoreScreenshotResult> {
    if (input.owner.kind !== "checklist-result") {
      throw new Error("FakeChecklistAssetPort only accepts checklist screenshots");
    }
    const assetId = `asset-${this.nextAssetId++}`;
    const asset: ScreenshotAsset = {
      id: assetId,
      projectId: input.projectId,
      checklistItemResultId: input.owner.checklistItemResultId,
      storageBucket: "test",
      storageKey: `checklists/${input.owner.checklistItemResultId}/${assetId}`,
      ...(input.originalFilename !== undefined
        ? { originalFilename: input.originalFilename }
        : {}),
      contentType: input.contentType,
      byteSize: input.body.byteLength,
      sha256: "a".repeat(64),
      status: AssetStatus.Uploaded,
      createdAt: new Date("2026-08-13T08:00:00.000Z")
    };
    this.assets.set(asset.id, cloneAsset(asset));
    return { asset: cloneAsset(asset) };
  }

  public async signAsset(asset: ScreenshotAsset): Promise<SignedAssetUrl> {
    return {
      assetId: asset.id,
      url: `https://assets.test/${asset.storageKey}`,
      originalUrl: `https://assets.test/${asset.storageKey}`,
      expiresAt: new Date("2026-08-13T09:00:00.000Z"),
      contentType: asset.contentType,
      ...(asset.width !== undefined ? { width: asset.width } : {}),
      ...(asset.height !== undefined ? { height: asset.height } : {})
    };
  }

  public async getAsset(assetId: string): Promise<ScreenshotAsset | null> {
    const asset = this.assets.get(assetId);
    return asset === undefined ? null : cloneAsset(asset);
  }

  public async getAssetsByChecklistItemResults(
    resultIds: readonly string[]
  ): Promise<ScreenshotAsset[]> {
    return this.assetsFor(resultIds);
  }

  public async deleteAsset(asset: ScreenshotAsset): Promise<void> {
    this.assets.delete(asset.id);
  }

  public async removeStoredObjects(asset: {
    storageKey: string;
    thumbnailStorageKey?: string;
  }): Promise<void> {
    this.removedObjects.push({ ...asset });
  }

  private assetsFor(resultIds: readonly string[]): ScreenshotAsset[] {
    return [...this.assets.values()]
      .filter(
        (asset) =>
          asset.checklistItemResultId !== undefined &&
          resultIds.includes(asset.checklistItemResultId)
      )
      .map(cloneAsset);
  }
}

export function checklistPayload(
  overrides: Partial<ChecklistPushInput> = {}
): ChecklistPushInput {
  return {
    slug: "release-check",
    title: "发布验收",
    requirementKey: "REQ-1",
    groups: [
      {
        key: "money",
        title: "资金与数据",
        risk: "crit",
        layout: "card",
        items: [
          {
            key: "payment",
            title: "支付只扣一次",
            needsScreenshot: true,
            fields: [
              { label: "动作", text: "提交一笔支付" },
              { label: "期望", text: "只生成一笔订单", tone: "expect" },
              { label: "失败给我", text: "订单号与截图", tone: "fail" }
            ]
          }
        ]
      }
    ],
    ...overrides
  };
}

function detailKey(projectId: string, slug: string): string {
  return `${projectId}:${slug}`;
}

function isReacquirable(record: ChecklistIdempotencyRecord, now: Date): boolean {
  if (record.status === IdempotencyKeyStatus.Failed) {
    return true;
  }
  if (record.expiresAt <= now) {
    return true;
  }
  return (
    record.status === IdempotencyKeyStatus.InProgress &&
    record.lockedUntil !== null &&
    record.lockedUntil <= now
  );
}

function cloneDetail(detail: ChecklistDetail): ChecklistDetail {
  return {
    ...detail,
    ...(detail.submittedAt !== undefined ? { submittedAt: new Date(detail.submittedAt) } : {}),
    createdAt: new Date(detail.createdAt),
    updatedAt: new Date(detail.updatedAt),
    groups: detail.groups.map((group) => ({
      ...group,
      items: group.items.map((item) => ({
        ...item,
        fields: item.fields.map((field) => ({ ...field })),
        result: cloneResult(item.result)
      }))
    }))
  };
}

function cloneResult(result: ChecklistItemResult): ChecklistItemResult {
  return { ...result, updatedAt: new Date(result.updatedAt) };
}

function removeUndefinedNote(result: ChecklistItemResult): ChecklistItemResult {
  if (result.note !== undefined) {
    return result;
  }
  const copy = { ...result };
  delete (copy as { note?: string }).note;
  return copy;
}

function cloneIdempotency(record: ChecklistIdempotencyRecord): ChecklistIdempotencyRecord {
  return {
    ...record,
    ...(record.lockedUntil !== null ? { lockedUntil: new Date(record.lockedUntil) } : {}),
    expiresAt: new Date(record.expiresAt)
  };
}

function cloneAsset(asset: ScreenshotAsset): ScreenshotAsset {
  return { ...asset, createdAt: new Date(asset.createdAt) };
}
