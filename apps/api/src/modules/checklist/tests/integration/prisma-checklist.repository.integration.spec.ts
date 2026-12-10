import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaClient } from "@verify-home/database";
import {
  initializeTestDatabase,
  resetTestDatabase
} from "@verify-home/database/testing";
import { ChecklistItemResultStatus, type ChecklistPushInput } from "@verify-home/shared";

import { PrismaChecklistRepository } from "../../adapters/prisma/prisma-checklist.repository.js";
import { computeItemContentHash } from "../../domain/content-hash.js";

const describeWithDatabase = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeWithDatabase("PrismaChecklistRepository", () => {
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = await initializeTestDatabase();
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("keeps unchanged results, resets changed results, and cascades deleted entries", async () => {
    const fixture = await createFixture(prisma);
    const repository = new PrismaChecklistRepository(prisma as never);
    const initial = payload([
      checklistItem("keep", "保持不变"),
      checklistItem("reset", "原始内容"),
      checklistItem("remove", "即将删除")
    ]);
    const first = await repository.importChecklist(importInput(fixture, initial));
    const originalItems = await prisma.checklistItem.findMany({
      where: { checklistId: first.checklistId },
      include: { result: true }
    });
    const byKey = new Map(originalItems.map((item) => [item.key, item]));

    await prisma.checklistItemResult.updateMany({
      where: { itemId: { in: originalItems.map((item) => item.id) } },
      data: {
        status: "PASSED",
        note: "人工记录",
        lastEditedByUserId: fixture.user.id,
        version: { increment: 1 }
      }
    });
    await prisma.checklist.update({
      where: { id: first.checklistId },
      data: { submittedAt: new Date("2026-08-13T07:30:00.000Z"), submittedByUserId: fixture.user.id }
    });
    const removedResultId = byKey.get("remove")!.result!.id;
    const removedAsset = await prisma.screenshotAsset.create({
      data: {
        projectId: fixture.project.id,
        checklistItemResultId: removedResultId,
        storageBucket: "test",
        storageKey: "removed/original.png",
        thumbnailStorageKey: "removed/thumb.webp",
        contentType: "image/png",
        byteSize: 10,
        sha256: "a".repeat(64)
      }
    });

    const next = payload([
      checklistItem("keep", "保持不变"),
      checklistItem("reset", "已经改写")
    ]);
    const result = await repository.importChecklist({
      ...importInput(fixture, next),
      now: new Date("2026-08-13T08:30:00.000Z")
    });
    const detail = await repository.findDetailByProjectAndSlug(
      fixture.project.id,
      next.slug
    );
    const current = new Map(
      detail!.groups.flatMap((group) => group.items).map((item) => [item.key, item])
    );

    expect(result).toMatchObject({
      checklistId: first.checklistId,
      created: false,
      itemCount: 2,
      keptResultCount: 1,
      resetResultCount: 1,
      orphanedScreenshots: [
        {
          assetId: removedAsset.id,
          storageKey: "removed/original.png",
          thumbnailStorageKey: "removed/thumb.webp"
        }
      ]
    });
    expect(current.get("keep")).toMatchObject({
      id: byKey.get("keep")!.id,
      result: {
        id: byKey.get("keep")!.result!.id,
        status: ChecklistItemResultStatus.Passed,
        note: "人工记录",
        staleNote: false,
        version: 1
      }
    });
    expect(current.get("reset")).toMatchObject({
      id: byKey.get("reset")!.id,
      result: {
        id: byKey.get("reset")!.result!.id,
        status: ChecklistItemResultStatus.Pending,
        note: "人工记录",
        staleNote: true,
        version: 2
      }
    });
    expect(current.has("remove")).toBe(false);
    await expect(
      prisma.checklistItemResult.findUnique({ where: { id: removedResultId } })
    ).resolves.toBeNull();
    await expect(
      prisma.screenshotAsset.findUnique({ where: { id: removedAsset.id } })
    ).resolves.toBeNull();
    await expect(
      prisma.checklist.findUnique({ where: { id: first.checklistId } })
    ).resolves.toMatchObject({ submittedAt: null, submittedByUserId: null });
  });

  it("keeps the same slug isolated between projects", async () => {
    const first = await createFixture(prisma);
    const secondProject = await prisma.project.create({
      data: { slug: "other-project", name: "Other Project" }
    });
    const secondRequirement = await prisma.requirement.create({
      data: { projectId: secondProject.id, key: "REQ-1", title: "Other release" }
    });
    const repository = new PrismaChecklistRepository(prisma as never);
    const firstPayload = { ...payload([checklistItem("first", "First project")]), title: "First" };
    const secondPayload = { ...payload([checklistItem("second", "Second project")]), title: "Second" };

    await repository.importChecklist(importInput(first, firstPayload));
    await repository.importChecklist({
      projectId: secondProject.id,
      requirementId: secondRequirement.id,
      payload: secondPayload,
      contentHashes: secondPayload.groups.map((group) =>
        group.items.map(computeItemContentHash)
      ),
      now: new Date("2026-08-13T08:00:00.000Z")
    });

    await expect(
      repository.findDetailByProjectAndSlug(first.project.id, "release-check")
    ).resolves.toMatchObject({ title: "First", groups: [{ items: [{ key: "first" }] }] });
    await expect(
      repository.findDetailByProjectAndSlug(secondProject.id, "release-check")
    ).resolves.toMatchObject({ title: "Second", groups: [{ items: [{ key: "second" }] }] });
  });
});

async function createFixture(prisma: PrismaClient) {
  const user = await prisma.user.create({
    data: { email: "checklist@example.test", displayName: "验收员" }
  });
  const project = await prisma.project.create({
    data: { slug: "verify-home", name: "Verify Home" }
  });
  const requirement = await prisma.requirement.create({
    data: { projectId: project.id, key: "REQ-1", title: "发布验收" }
  });
  return { user, project, requirement };
}

function importInput(
  fixture: Awaited<ReturnType<typeof createFixture>>,
  checklist: ChecklistPushInput
) {
  return {
    projectId: fixture.project.id,
    requirementId: fixture.requirement.id,
    payload: checklist,
    contentHashes: checklist.groups.map((group) =>
      group.items.map(computeItemContentHash)
    ),
    now: new Date("2026-08-13T08:00:00.000Z")
  };
}

function payload(items: ChecklistPushInput["groups"][number]["items"]): ChecklistPushInput {
  return {
    slug: "release-check",
    title: "发布验收",
    requirementKey: "REQ-1",
    groups: [
      {
        key: "release",
        title: "发布风险",
        risk: "crit",
        layout: "card",
        items
      }
    ]
  };
}

function checklistItem(key: string, title: string) {
  return {
    key,
    title,
    needsScreenshot: false,
    fields: [
      { label: "动作", text: `执行 ${title}` },
      { label: "期望", text: `${title} 成功`, tone: "expect" as const },
      { label: "失败给我", text: "截图与日志", tone: "fail" as const }
    ]
  };
}
