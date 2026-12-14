import { randomUUID } from "node:crypto";
import {
  ChecklistItemResultStatus,
  ChecklistStatus,
  type ChecklistField,
  type JsonObject
} from "@verify-home/shared";

import type {
  ChecklistDetail,
  ChecklistGroup,
  ChecklistItem,
  ChecklistItemContext,
  ChecklistItemResult
} from "../../domain/entities.js";
import type {
  ChecklistRepository,
  ImportChecklistInput,
  ImportChecklistResult,
  OrphanedScreenshot,
  UpdateResultInput
} from "../../ports/repositories.js";

type PrismaChecklistStatus = "ACTIVE" | "ARCHIVED";
type PrismaResultStatus = "PENDING" | "PASSED" | "FAILED" | "SKIPPED";

/**
 * Prisma 生成的类型太宽，这里只声明用到的部分。
 * 事务内的 client 与顶层 client 结构一致，故复用同一个接口。
 */
export interface PrismaChecklistClient {
  checklist: {
    findUnique(args: unknown): Promise<Record<string, unknown> | null>;
    findFirst(args: unknown): Promise<Record<string, unknown> | null>;
    create(args: unknown): Promise<Record<string, unknown>>;
    update(args: unknown): Promise<Record<string, unknown>>;
    updateMany(args: unknown): Promise<{ count: number }>;
  };
  checklistGroup: {
    findMany(args: unknown): Promise<Record<string, unknown>[]>;
    create(args: unknown): Promise<Record<string, unknown>>;
    update(args: unknown): Promise<Record<string, unknown>>;
    deleteMany(args: unknown): Promise<{ count: number }>;
  };
  checklistItem: {
    findMany(args: unknown): Promise<Record<string, unknown>[]>;
    findUnique(args: unknown): Promise<Record<string, unknown> | null>;
    create(args: unknown): Promise<Record<string, unknown>>;
    update(args: unknown): Promise<Record<string, unknown>>;
    deleteMany(args: unknown): Promise<{ count: number }>;
  };
  checklistItemResult: {
    findUnique(args: unknown): Promise<Record<string, unknown> | null>;
    create(args: unknown): Promise<Record<string, unknown>>;
    update(args: unknown): Promise<Record<string, unknown>>;
    updateMany(args: unknown): Promise<{ count: number }>;
  };
  screenshotAsset: {
    findMany(args: unknown): Promise<Record<string, unknown>[]>;
    updateMany(args: unknown): Promise<{ count: number }>;
  };
  $transaction<TResult>(
    operation: (tx: PrismaChecklistClient) => Promise<TResult>
  ): Promise<TResult>;
}

export class PrismaChecklistRepository implements ChecklistRepository {
  public constructor(private readonly prisma: PrismaChecklistClient) {}

  public async findDetailByProjectAndSlug(
    projectId: string,
    slug: string
  ): Promise<ChecklistDetail | null> {
    const record = await this.prisma.checklist.findUnique({
      where: { projectId_slug: { projectId, slug } },
      include: {
        groups: {
          orderBy: { groupIndex: "asc" },
          include: {
            items: {
              orderBy: { itemIndex: "asc" },
              include: {
                result: {
                  include: {
                    lastEditedByUser: { select: { displayName: true } }
                  }
                }
              }
            }
          }
        }
      }
    });

    return record === null ? null : toChecklistDetail(record);
  }

  public async findItemContext(itemId: string): Promise<ChecklistItemContext | null> {
    const item = (await this.prisma.checklistItem.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        checklistId: true,
        needsScreenshot: true,
        checklist: { select: { projectId: true } },
        result: { select: { id: true } }
      }
    })) as
      | {
          id: string;
          checklistId: string;
          needsScreenshot: boolean;
          checklist: { projectId: string };
          result: { id: string } | null;
        }
      | null;

    if (item === null || item.result === null) {
      return null;
    }

    return {
      itemId: item.id,
      resultId: item.result.id,
      checklistId: item.checklistId,
      projectId: item.checklist.projectId,
      needsScreenshot: item.needsScreenshot
    };
  }

  /**
   * 结构导入。整体在一个事务里完成，避免中途失败留下半份清单。
   *
   * 关键约束：`checklist_items` 被删时会级联删掉 `checklist_item_results` 和挂在其下的截图，
   * 所以不能「整体重建」，必须按 key 原地更新，让要保留结果的条目行活下来。
   *
   * 结果保留规则：key 相同且 contentHash 未变则原样保留；
   * contentHash 变了说明动作或期望被改写，状态重置为 pending 并标记记录已过时。
   */
  public async importChecklist(
    input: ImportChecklistInput
  ): Promise<ImportChecklistResult> {
    return this.prisma.$transaction(async (tx) => {
      const existing = (await tx.checklist.findUnique({
        where: {
          projectId_slug: { projectId: input.projectId, slug: input.payload.slug }
        },
        select: { id: true }
      })) as { id: string } | null;

      const checklistData = {
        roundId: randomUUID(),
        requirementId: input.requirementId,
        title: input.payload.title,
        eyebrow: input.payload.eyebrow ?? null,
        lede: input.payload.lede ?? null,
        tally: input.payload.tally ?? null,
        banner: input.payload.banner ?? null,
        footer: input.payload.footer ?? null,
        status: "ACTIVE" as PrismaChecklistStatus,
        // 结构变了，上一轮的「已跑完」不再成立。
        submittedAt: null,
        submittedByUserId: null,
        ...(input.createdByTokenId !== undefined
          ? { createdByTokenId: input.createdByTokenId }
          : {}),
        updatedAt: input.now
      };

      let checklistId: string;

      if (existing === null) {
        const created = (await tx.checklist.create({
          data: {
            ...checklistData,
            projectId: input.projectId,
            slug: input.payload.slug,
            createdAt: input.now
          }
        })) as { id: string };
        checklistId = created.id;
      } else {
        checklistId = existing.id;
        await tx.checklist.update({ where: { id: checklistId }, data: checklistData });
      }

      const oldGroups = (await tx.checklistGroup.findMany({
        where: { checklistId },
        select: { id: true, key: true, groupIndex: true }
      })) as { id: string; key: string; groupIndex: number }[];
      const oldItems = (await tx.checklistItem.findMany({
        where: { checklistId },
        select: {
          id: true,
          key: true,
          itemIndex: true,
          contentHash: true,
          result: { select: { id: true } }
        }
      })) as {
        id: string;
        key: string;
        itemIndex: number;
        contentHash: string;
        result: { id: string } | null;
      }[];

      const oldGroupsByKey = new Map(oldGroups.map((group) => [group.key, group]));
      const oldItemsByKey = new Map(oldItems.map((item) => [item.key, item]));

      const survivingItemKeys = new Set(
        input.payload.groups.flatMap((group) => group.items.map((item) => item.key))
      );
      const removedResultIds = oldItems
        .filter((item) => !survivingItemKeys.has(item.key) && item.result !== null)
        .map((item) => item.result!.id);
      const orphanedScreenshots = await findOrphanedScreenshots(tx, removedResultIds);

      // 先把现有的序号挪到负数区，腾出 0..n-1 给新顺序，
      // 否则重排过程中会撞上 (checklistId, groupIndex) / (groupId, itemIndex) 唯一约束。
      for (const group of oldGroups) {
        await tx.checklistGroup.update({
          where: { id: group.id },
          data: { groupIndex: -(group.groupIndex + 1) }
        });
      }
      for (const item of oldItems) {
        await tx.checklistItem.update({
          where: { id: item.id },
          data: { itemIndex: -(item.itemIndex + 1) }
        });
      }

      let itemCount = 0;
      let keptResultCount = 0;
      let resetResultCount = 0;

      for (const [groupIndex, group] of input.payload.groups.entries()) {
        const groupData = {
          groupIndex,
          title: group.title,
          risk: group.risk ?? null,
          whenLabel: group.whenLabel ?? null,
          note: group.note ?? null,
          layout: group.layout
        };
        const oldGroup = oldGroupsByKey.get(group.key);
        const groupId =
          oldGroup === undefined
            ? (
                (await tx.checklistGroup.create({
                  data: { ...groupData, checklistId, key: group.key }
                })) as { id: string }
              ).id
            : ((await tx.checklistGroup.update({
                where: { id: oldGroup.id },
                data: groupData
              })) as { id: string }).id;

        for (const [itemIndex, item] of group.items.entries()) {
          const contentHash = input.contentHashes[groupIndex]?.[itemIndex];
          if (contentHash === undefined) {
            throw new Error("contentHashes must align with payload groups and items");
          }

          const itemData = {
            groupId,
            itemIndex,
            title: item.title,
            path: item.path ?? null,
            fields: item.fields,
            needsScreenshot: item.needsScreenshot,
            contentHash
          };
          const oldItem = oldItemsByKey.get(item.key);
          itemCount += 1;

          if (oldItem === undefined) {
            const created = (await tx.checklistItem.create({
              data: { ...itemData, checklistId, key: item.key }
            })) as { id: string };
            await tx.checklistItemResult.create({
              data: {
                itemId: created.id,
                status: "PENDING" satisfies PrismaResultStatus,
                createdAt: input.now,
                updatedAt: input.now
              }
            });
            continue;
          }

          await tx.checklistItem.update({ where: { id: oldItem.id }, data: itemData });

          if (oldItem.result === null) {
            await tx.checklistItemResult.create({
              data: {
                itemId: oldItem.id,
                status: "PENDING" satisfies PrismaResultStatus,
                createdAt: input.now,
                updatedAt: input.now
              }
            });
            continue;
          }

          if (oldItem.contentHash === contentHash) {
            keptResultCount += 1;
            continue;
          }

          // 动作或期望变了，上一轮的「已通过」验的不是同一件事。
          await tx.checklistItemResult.update({
            where: { id: oldItem.result.id },
            data: {
              status: "PENDING" satisfies PrismaResultStatus,
              staleNote: true,
              version: { increment: 1 },
              updatedAt: input.now
            }
          });
          resetResultCount += 1;
        }
      }

      // 条目先搬到新分组，再删空掉的旧分组，避免级联带走要保留的条目。
      await tx.checklistItem.deleteMany({
        where: { checklistId, key: { notIn: [...survivingItemKeys] } }
      });
      await tx.checklistGroup.deleteMany({
        where: {
          checklistId,
          key: { notIn: input.payload.groups.map((group) => group.key) }
        }
      });

      return {
        checklistId,
        slug: input.payload.slug,
        created: existing === null,
        itemCount,
        keptResultCount,
        resetResultCount,
        orphanedScreenshots
      };
    });
  }

  public async updateResult(input: UpdateResultInput): Promise<ChecklistItemResult | null> {
    const result = (await this.prisma.checklistItemResult.findUnique({
      where: { itemId: input.itemId },
      select: { id: true }
    })) as { id: string } | null;

    if (result === null) {
      return null;
    }

    // 乐观锁：版本对不上说明这条记录已经被别的请求改过，拒绝覆盖。
    const updated = await this.prisma.checklistItemResult.updateMany({
      where: { id: result.id, version: input.expectedVersion },
      data: {
        ...(input.status !== undefined ? { status: toPrismaStatus(input.status) } : {}),
        ...(input.note !== undefined ? { note: input.note, staleNote: false } : {}),
        lastEditedByUserId: input.userId,
        version: { increment: 1 },
        updatedAt: input.now
      }
    });

    if (updated.count === 0) {
      return null;
    }

    return this.findResultByItemId(input.itemId);
  }

  public async findResultByItemId(itemId: string): Promise<ChecklistItemResult | null> {
    const record = await this.prisma.checklistItemResult.findUnique({
      where: { itemId },
      include: { lastEditedByUser: { select: { displayName: true } } }
    });

    return record === null ? null : toResult(record);
  }

  public async findChecklistIdByResultId(resultId: string): Promise<string | null> {
    const record = (await this.prisma.checklistItemResult.findUnique({
      where: { id: resultId },
      select: { item: { select: { checklistId: true } } }
    })) as { item: { checklistId: string } } | null;

    return record?.item.checklistId ?? null;
  }

  public async markSubmitted(
    checklistId: string,
    roundId: string,
    userId: string,
    now: Date
  ): Promise<boolean> {
    // A push can replace a round after the permission check. Compare at write time.
    const { count } = await this.prisma.checklist.updateMany({
      where: { id: checklistId, roundId },
      data: { submittedAt: now, submittedByUserId: userId, updatedAt: now }
    });
    return count === 1;
  }

  public async clearSubmission(checklistId: string, now: Date): Promise<void> {
    await this.prisma.checklist.updateMany({
      where: { id: checklistId, submittedAt: { not: null } },
      data: { submittedAt: null, submittedByUserId: null, updatedAt: now }
    });
  }
}

async function findOrphanedScreenshots(
  tx: PrismaChecklistClient,
  resultIds: readonly string[]
): Promise<OrphanedScreenshot[]> {
  if (resultIds.length === 0) {
    return [];
  }

  const assets = (await tx.screenshotAsset.findMany({
    where: { checklistItemResultId: { in: [...resultIds] } },
    select: { id: true, storageKey: true, thumbnailStorageKey: true }
  })) as {
    id: string;
    storageKey: string;
    thumbnailStorageKey: string | null;
  }[];

  return assets.map((asset) => ({
    assetId: asset.id,
    storageKey: asset.storageKey,
    ...(asset.thumbnailStorageKey !== null
      ? { thumbnailStorageKey: asset.thumbnailStorageKey }
      : {})
  }));
}

function toChecklistDetail(record: Record<string, unknown>): ChecklistDetail {
  const groups = (record.groups as Record<string, unknown>[]).map(toGroup);

  return {
    id: record.id as string,
    roundId: record.roundId as string,
    projectId: record.projectId as string,
    requirementId: record.requirementId as string,
    slug: record.slug as string,
    title: record.title as string,
    ...(record.eyebrow !== null ? { eyebrow: record.eyebrow as string } : {}),
    ...(record.lede !== null ? { lede: record.lede as string } : {}),
    ...(record.tally !== null ? { tally: record.tally as JsonObject } : {}),
    ...(record.banner !== null ? { banner: record.banner as JsonObject } : {}),
    ...(record.footer !== null ? { footer: record.footer as JsonObject } : {}),
    status:
      (record.status as PrismaChecklistStatus) === "ARCHIVED"
        ? ChecklistStatus.Archived
        : ChecklistStatus.Active,
    ...(record.submittedAt !== null ? { submittedAt: record.submittedAt as Date } : {}),
    ...(record.submittedByUserId !== null
      ? { submittedByUserId: record.submittedByUserId as string }
      : {}),
    createdAt: record.createdAt as Date,
    updatedAt: record.updatedAt as Date,
    groups
  };
}

function toGroup(record: Record<string, unknown>): ChecklistGroup {
  return {
    id: record.id as string,
    key: record.key as string,
    groupIndex: record.groupIndex as number,
    title: record.title as string,
    ...(record.risk !== null ? { risk: record.risk as string } : {}),
    ...(record.whenLabel !== null ? { whenLabel: record.whenLabel as string } : {}),
    ...(record.note !== null ? { note: record.note as string } : {}),
    layout: record.layout as string,
    items: (record.items as Record<string, unknown>[]).map(toItem)
  };
}

function toItem(record: Record<string, unknown>): ChecklistItem {
  const result = record.result as Record<string, unknown> | null;
  if (result === null) {
    throw new Error(`Checklist item ${String(record.id)} has no result row`);
  }

  return {
    id: record.id as string,
    key: record.key as string,
    itemIndex: record.itemIndex as number,
    title: record.title as string,
    ...(record.path !== null ? { path: record.path as string } : {}),
    fields: record.fields as ChecklistField[],
    needsScreenshot: record.needsScreenshot as boolean,
    contentHash: record.contentHash as string,
    result: toResult(result)
  };
}

function toResult(record: Record<string, unknown>): ChecklistItemResult {
  const editor = record.lastEditedByUser as { displayName: string } | null | undefined;

  return {
    id: record.id as string,
    itemId: record.itemId as string,
    status: fromPrismaStatus(record.status as PrismaResultStatus),
    ...(record.note !== null ? { note: record.note as string } : {}),
    staleNote: record.staleNote as boolean,
    ...(record.lastEditedByUserId !== null
      ? { lastEditedByUserId: record.lastEditedByUserId as string }
      : {}),
    ...(editor !== null && editor !== undefined
      ? { lastEditedByDisplayName: editor.displayName }
      : {}),
    version: record.version as number,
    updatedAt: record.updatedAt as Date
  };
}

function toPrismaStatus(status: ChecklistItemResultStatus): PrismaResultStatus {
  switch (status) {
    case ChecklistItemResultStatus.Pending:
      return "PENDING";
    case ChecklistItemResultStatus.Passed:
      return "PASSED";
    case ChecklistItemResultStatus.Failed:
      return "FAILED";
    case ChecklistItemResultStatus.Skipped:
      return "SKIPPED";
  }
}

function fromPrismaStatus(status: PrismaResultStatus): ChecklistItemResultStatus {
  switch (status) {
    case "PENDING":
      return ChecklistItemResultStatus.Pending;
    case "PASSED":
      return ChecklistItemResultStatus.Passed;
    case "FAILED":
      return ChecklistItemResultStatus.Failed;
    case "SKIPPED":
      return ChecklistItemResultStatus.Skipped;
  }
}
