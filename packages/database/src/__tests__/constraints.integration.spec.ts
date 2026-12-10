import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaClient } from "@prisma/client";

import { initializeTestDatabase, resetTestDatabase } from "../testing/database.js";

const describeWithDatabase = process.env.TEST_DATABASE_URL ? describe : describe.skip;
const missingUuid = "00000000-0000-0000-0000-000000000000";

describeWithDatabase("database constraints", () => {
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

  it("enforces unique project slugs", async () => {
    await prisma.project.create({
      data: {
        slug: "verify-home",
        name: "Verify Home"
      }
    });

    await expectPrismaCode(
      prisma.project.create({
        data: {
          slug: "verify-home",
          name: "Duplicate"
        }
      }),
      "P2002"
    );
  });

  it("enforces unique requirement keys within a project", async () => {
    const { project } = await createBaseFixture(prisma);

    await prisma.requirement.create({
      data: {
        projectId: project.id,
        key: "REQ-001",
        title: "First requirement"
      }
    });

    await expectPrismaCode(
      prisma.requirement.create({
        data: {
          projectId: project.id,
          key: "REQ-001",
          title: "Duplicate requirement"
        }
      }),
      "P2002"
    );
  });

  it("enforces unique step indexes within a preview run", async () => {
    const { run } = await createRunFixture(prisma);

    await prisma.previewStep.create({
      data: {
        runId: run.id,
        stepIndex: 1,
        title: "Open page"
      }
    });

    await expectPrismaCode(
      prisma.previewStep.create({
        data: {
          runId: run.id,
          stepIndex: 1,
          title: "Duplicate step"
        }
      }),
      "P2002"
    );
  });

  it("enforces unique share link token hashes", async () => {
    const { project, run, user } = await createRunFixture(prisma);

    await prisma.shareLink.create({
      data: {
        projectId: project.id,
        runId: run.id,
        tokenHash: "hash:shared-token",
        createdByUserId: user.id
      }
    });

    await expectPrismaCode(
      prisma.shareLink.create({
        data: {
          projectId: project.id,
          runId: run.id,
          tokenHash: "hash:shared-token",
          createdByUserId: user.id
        }
      }),
      "P2002"
    );
  });

  it("enforces unique idempotency keys within a project", async () => {
    const { project } = await createBaseFixture(prisma);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.idempotencyKey.create({
      data: {
        projectId: project.id,
        key: "upload-001",
        expiresAt
      }
    });

    await expectPrismaCode(
      prisma.idempotencyKey.create({
        data: {
          projectId: project.id,
          key: "upload-001",
          expiresAt
        }
      }),
      "P2002"
    );
  });

  it("requires screenshot assets to have exactly one business owner", async () => {
    const { project, run } = await createRunFixture(prisma);
    const { result } = await createChecklistFixture(prisma, project.id, "owner-check");
    const base = {
      projectId: project.id,
      storageBucket: "test",
      contentType: "image/png",
      byteSize: 10,
      sha256: "a".repeat(64)
    };

    await expect(
      prisma.screenshotAsset.create({
        data: { ...base, storageKey: "screenshots/no-owner.png" }
      })
    ).rejects.toBeTruthy();

    await expect(
      prisma.screenshotAsset.create({
        data: {
          ...base,
          runId: run.id,
          checklistItemResultId: result.id,
          storageKey: "screenshots/two-owners.png"
        }
      })
    ).rejects.toBeTruthy();
  });

  it("enforces unique item keys within a checklist", async () => {
    const { project } = await createBaseFixture(prisma);
    const { checklist, group } = await createChecklistFixture(
      prisma,
      project.id,
      "unique-item-key"
    );

    await expectPrismaCode(
      prisma.checklistItem.create({
        data: {
          checklistId: checklist.id,
          groupId: group.id,
          itemIndex: 1,
          key: "item-1",
          title: "Duplicate key",
          fields: [{ label: "动作", text: "再次执行" }],
          contentHash: "b".repeat(64)
        }
      }),
      "P2002"
    );
  });

  it("rejects checklist items whose group belongs to another checklist", async () => {
    const { project } = await createBaseFixture(prisma);
    const first = await createChecklistFixture(prisma, project.id, "first-checklist");
    const second = await createChecklistFixture(prisma, project.id, "second-checklist");

    await expectPrismaCode(
      prisma.checklistItem.create({
        data: {
          checklistId: second.checklist.id,
          groupId: first.group.id,
          itemIndex: 1,
          key: "cross-checklist",
          title: "Cross checklist item",
          fields: [{ label: "动作", text: "执行" }],
          contentHash: "c".repeat(64)
        }
      }),
      "P2003"
    );
  });

  it("enforces foreign keys", async () => {
    await expectPrismaCode(
      prisma.requirement.create({
        data: {
          projectId: missingUuid,
          key: "REQ-MISSING",
          title: "Missing project"
        }
      }),
      "P2003"
    );

    const { project } = await createBaseFixture(prisma);

    await expectPrismaCode(
      prisma.previewRun.create({
        data: {
          projectId: project.id,
          requirementId: missingUuid,
          runNo: 1,
          title: "Missing requirement"
        }
      }),
      "P2003"
    );

    await expectPrismaCode(
      prisma.previewStep.create({
        data: {
          runId: missingUuid,
          stepIndex: 1,
          title: "Missing run"
        }
      }),
      "P2003"
    );
  });
});

async function createBaseFixture(prisma: PrismaClient) {
  const user = await prisma.user.create({
    data: {
      email: "demo@verify-home.local",
      displayName: "Demo User"
    }
  });

  const project = await prisma.project.create({
    data: {
      slug: "verify-home",
      name: "Verify Home"
    }
  });

  await prisma.projectMember.create({
    data: {
      projectId: project.id,
      userId: user.id,
      role: "OWNER"
    }
  });

  return {
    user,
    project
  };
}

async function createRunFixture(prisma: PrismaClient) {
  const base = await createBaseFixture(prisma);
  const requirement = await prisma.requirement.create({
    data: {
      projectId: base.project.id,
      key: "REQ-001",
      title: "Demo requirement"
    }
  });

  const run = await prisma.previewRun.create({
    data: {
      projectId: base.project.id,
      requirementId: requirement.id,
      runNo: 1,
      title: "Preview run",
      uploadStatus: "READY",
      reviewStatus: "PENDING",
      sourceType: "PLAYWRIGHT"
    }
  });

  return {
    ...base,
    requirement,
    run
  };
}

async function createChecklistFixture(
  prisma: PrismaClient,
  projectId: string,
  slug: string
) {
  const requirement = await prisma.requirement.create({
    data: {
      projectId,
      key: `REQ-${slug}`,
      title: `Requirement ${slug}`
    }
  });
  const checklist = await prisma.checklist.create({
    data: {
      projectId,
      requirementId: requirement.id,
      slug,
      title: `Checklist ${slug}`
    }
  });
  const group = await prisma.checklistGroup.create({
    data: {
      checklistId: checklist.id,
      groupIndex: 0,
      key: "group-1",
      title: "Group 1"
    }
  });
  const item = await prisma.checklistItem.create({
    data: {
      checklistId: checklist.id,
      groupId: group.id,
      itemIndex: 0,
      key: "item-1",
      title: "Item 1",
      fields: [{ label: "动作", text: "执行" }],
      contentHash: "a".repeat(64)
    }
  });
  const result = await prisma.checklistItemResult.create({
    data: { itemId: item.id }
  });
  return { requirement, checklist, group, item, result };
}

async function expectPrismaCode(promise: Promise<unknown>, code: string): Promise<void> {
  await expect(promise).rejects.toMatchObject({
    code
  });
}
