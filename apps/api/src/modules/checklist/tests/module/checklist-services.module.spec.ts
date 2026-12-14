import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { ChecklistItemResultStatus, checklistPushSchema } from "@verify-home/shared";

import { ChecklistImportService } from "../../application/checklist-import.service.js";
import { ChecklistService } from "../../application/checklist.service.js";
import {
  ChecklistErrorCode,
  ChecklistVersionConflictError
} from "../../domain/errors.js";
import { computeItemContentHash } from "../../domain/content-hash.js";
import {
  FakeChecklistAssetPort,
  FakeChecklistIdempotencyRepository,
  FakeChecklistRepository,
  NoopTransactionPort,
  FakeProjectPermissionPort,
  FakeRequirementWritePort,
  FixedClock,
  checklistPayload
} from "../fakes.js";

describe("ChecklistModule services", () => {
  it("returns the first response for a repeated idempotency key without importing twice", async () => {
    const context = newContext();
    const command = {
      actor: { projectId: "project-1", projectSlug: "verify-home", tokenId: "token-1" },
      payload: checklistPayload(),
      idempotencyKey: "release-2026-08-13"
    } as const;

    const first = await context.importService.importChecklist(command);
    const second = await context.importService.importChecklist(command);

    expect(second).toEqual(first);
    expect(context.checklists.imports).toHaveLength(1);
    expect(context.requirements.upserts).toHaveLength(1);
  });

  it("rejects a concurrent push while another request holds the idempotency lock", async () => {
    const context = newContext();
    const payload = checklistPayload();
    await context.idempotency.reserve({
      projectId: "project-1",
      key: "release-2026-08-13",
      requestHash: hashPayload(payload),
      lockOwner: "existing-lock-owner",
      lockedUntil: new Date("2026-08-13T08:05:00.000Z"),
      expiresAt: new Date("2026-08-14T08:00:00.000Z"),
      now: new Date("2026-08-13T08:00:00.000Z")
    });

    const error = await context.importService
      .importChecklist({
        actor: actor(),
        payload,
        idempotencyKey: "release-2026-08-13"
      })
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: ChecklistErrorCode.IdempotencyInProgress });
    expect(context.checklists.imports).toHaveLength(0);
  });

  it("re-acquires an idempotency key whose in-progress lock timed out", async () => {
    const context = newContext();
    const payload = checklistPayload();
    await context.idempotency.reserve({
      projectId: "project-1",
      key: "release-2026-08-13",
      requestHash: hashPayload(payload),
      lockOwner: "expired-lock-owner",
      lockedUntil: new Date("2026-08-13T07:55:00.000Z"),
      expiresAt: new Date("2026-08-14T08:00:00.000Z"),
      now: new Date("2026-08-13T07:50:00.000Z")
    });

    const response = await context.importService.importChecklist({
      actor: actor(),
      payload,
      idempotencyKey: "release-2026-08-13"
    });

    expect(response.created).toBe(true);
    expect(context.checklists.imports).toHaveLength(1);
  });

  it("keeps unchanged results, resets changed results, and removes missing item keys", async () => {
    const context = newContext();
    const initial = checklistPayload({
      groups: [
        {
          key: "release",
          title: "发布风险",
          risk: "crit",
          layout: "card",
          items: [
            item("keep", "保持不变"),
            item("reset", "会被改写"),
            item("remove", "会被删除")
          ]
        }
      ]
    });
    await context.importService.importChecklist({ actor: actor(), payload: initial });
    const first = await context.checklists.findDetailByProjectAndSlug(
      "project-1",
      "release-check"
    );
    expect(first).not.toBeNull();
    for (const entry of first!.groups[0]!.items) {
      await context.checklists.updateResult({
        itemId: entry.id,
        expectedVersion: 0,
        status: ChecklistItemResultStatus.Passed,
        note: `${entry.key} note`,
        userId: "reviewer-1",
        now: new Date("2026-08-13T07:00:00.000Z")
      });
    }

    const updatedPayload = checklistPayload({
      groups: [
        {
          key: "release",
          title: "发布风险",
          risk: "crit",
          layout: "card",
          items: [item("keep", "保持不变"), item("reset", "内容已经变化")]
        }
      ]
    });
    const response = await context.importService.importChecklist({
      actor: actor(),
      payload: updatedPayload
    });
    const updated = await context.checklists.findDetailByProjectAndSlug(
      "project-1",
      "release-check"
    );
    const results = new Map(
      updated!.groups.flatMap((group) => group.items).map((entry) => [entry.key, entry.result])
    );

    expect(response).toMatchObject({ keptResultCount: 1, resetResultCount: 1, itemCount: 2 });
    expect(results.get("keep")).toMatchObject({
      status: ChecklistItemResultStatus.Passed,
      note: "keep note",
      staleNote: false,
      version: 1
    });
    expect(results.get("reset")).toMatchObject({
      status: ChecklistItemResultStatus.Pending,
      note: "reset note",
      staleNote: true,
      version: 2
    });
    expect(results.has("remove")).toBe(false);
  });

  it("rejects a stale version and reports the current server version", async () => {
    const context = newContext();
    await context.importService.importChecklist({ actor: actor(), payload: checklistPayload() });
    const detail = await context.checklists.findDetailByProjectAndSlug(
      "project-1",
      "release-check"
    );
    const itemId = detail!.groups[0]!.items[0]!.id;

    await context.checklistService.updateResult({
      itemId,
      viewer: { userId: "reviewer-1" },
      version: 0,
      status: ChecklistItemResultStatus.Failed,
      note: "第一次保存"
    });

    const conflict = await context.checklistService
      .updateResult({
        itemId,
        viewer: { userId: "reviewer-2" },
        version: 0,
        note: "迟到的旧请求"
      })
      .catch((error: unknown) => error);

    expect(conflict).toBeInstanceOf(ChecklistVersionConflictError);
    expect(conflict).toMatchObject({
      code: ChecklistErrorCode.VersionConflict,
      currentVersion: 1,
      details: [expect.objectContaining({ currentVersion: 1 })]
    });
    await expect(context.checklists.findResultByItemId(itemId)).resolves.toMatchObject({
      note: "第一次保存",
      version: 1
    });
  });

  it("checks membership before a review write", async () => {
    const context = newContext();
    await context.importService.importChecklist({ actor: actor(), payload: checklistPayload() });
    const detail = await context.checklists.findDetailByProjectAndSlug(
      "project-1",
      "release-check"
    );
    const itemId = detail!.groups[0]!.items[0]!.id;
    context.permissions.denied = true;

    await expect(
      context.checklistService.updateResult({
        itemId,
        viewer: { userId: "outsider" },
        version: 0,
        status: ChecklistItemResultStatus.Passed
      })
    ).rejects.toThrow("permission denied");
    expect(context.permissions.reviewAssertions).toEqual([
      { userId: "outsider", projectId: "project-1" }
    ]);
    await expect(context.checklists.findResultByItemId(itemId)).resolves.toMatchObject({
      status: ChecklistItemResultStatus.Pending,
      version: 0
    });
  });

  it("cannot hand back a newer round from a stale page even with identical content", async () => {
    const context = newContext();
    const push = () => context.importService.importChecklist({ actor: actor(), payload: checklistPayload() });
    const read = () => context.checklists.findDetailByProjectAndSlug("project-1", "release-check");
    await push();
    const first = await read();
    await push();
    expect((await read())!.roundId).not.toBe(first!.roundId);
    await expect(context.checklistService.submit(
      "project-1", "release-check", { userId: "reviewer-1" }, first!.roundId
    )).rejects.toMatchObject({ code: ChecklistErrorCode.VersionConflict });
    expect(await read()).not.toHaveProperty("submittedAt");
  });

  it("runs result updates and submission clearing through the transaction port", async () => {
    const context = newContext();
    await context.importService.importChecklist({ actor: actor(), payload: checklistPayload() });
    const detail = await context.checklists.findDetailByProjectAndSlug(
      "project-1",
      "release-check"
    );
    const itemId = detail!.groups[0]!.items[0]!.id;
    await context.checklistService.submit("project-1", "release-check", { userId: "reviewer-1" }, detail!.roundId);

    await context.checklistService.updateResult({
      itemId,
      viewer: { userId: "reviewer-1" },
      version: 0,
      status: ChecklistItemResultStatus.Passed
    });

    const updated = await context.checklists.findDetailByProjectAndSlug(
      "project-1",
      "release-check"
    );
    expect(context.transaction.runCount).toBe(1);
    expect(updated).not.toHaveProperty("submittedAt");
    expect(updated).not.toHaveProperty("submittedByUserId");
  });

  it("keeps a passed result with screenshot evidence even without a note", async () => {
    const context = newContext();
    await context.importService.importChecklist({ actor: actor(), payload: checklistPayload() });
    const detail = await context.checklists.findDetailByProjectAndSlug("project-1", "release-check");
    const itemId = detail!.groups[0]!.items[0]!.id;
    const viewer = { userId: "reviewer-1" };
    const feedback = () => context.checklistService.getFeedback("project-1", "release-check", { tokenId: "token-1" });
    await context.checklistService.updateResult({ itemId, viewer, version: 0, status: ChecklistItemResultStatus.Passed });
    expect((await feedback()).items).toEqual([]);
    await context.checklistService.uploadScreenshot({ itemId, viewer, contentType: "image/png", body: new Uint8Array([1]) });
    expect(await feedback()).toMatchObject({
      counts: { passed: 1 }, items: [{ key: "payment", status: "passed", screenshots: [{ id: "asset-1" }] }]
    });
  });

  it("runs screenshot uploads and submission clearing through the transaction port", async () => {
    const context = newContext();
    await context.importService.importChecklist({ actor: actor(), payload: checklistPayload() });
    const detail = await context.checklists.findDetailByProjectAndSlug(
      "project-1",
      "release-check"
    );
    const itemId = detail!.groups[0]!.items[0]!.id;

    await context.checklistService.submit("project-1", "release-check", { userId: "reviewer-1" }, detail!.roundId);
    const screenshot = await context.checklistService.uploadScreenshot({
      itemId,
      viewer: { userId: "reviewer-1" },
      originalFilename: "proof.png",
      contentType: "image/png",
      body: new Uint8Array([1, 2, 3])
    });

    const updated = await context.checklists.findDetailByProjectAndSlug(
      "project-1",
      "release-check"
    );
    expect(screenshot).toMatchObject({ id: "asset-1", contentType: "image/png" });
    expect(context.transaction.runCount).toBe(1);
    expect(updated).not.toHaveProperty("submittedAt");
    expect(updated).not.toHaveProperty("submittedByUserId");
  });
});

function newContext() {
  const checklists = new FakeChecklistRepository();
  const idempotency = new FakeChecklistIdempotencyRepository();
  const requirements = new FakeRequirementWritePort();
  const assets = new FakeChecklistAssetPort();
  const permissions = new FakeProjectPermissionPort();
  const clock = new FixedClock();
  const transaction = new NoopTransactionPort();
  return {
    checklists,
    idempotency,
    requirements,
    assets,
    permissions,
    transaction,
    importService: new ChecklistImportService({
      checklists,
      idempotency,
      requirements,
      assets,
      clock,
      webBaseUrl: "https://verify.example.test",
      apiBaseUrl: "https://api.example.test"
    }),
    checklistService: new ChecklistService({
      checklists,
      assets,
      permissions,
      clock,
      transaction
    })
  };
}

function actor() {
  return { projectId: "project-1", projectSlug: "verify-home", tokenId: "token-1" };
}

function hashPayload(payload: unknown): string {
  const parsed = checklistPushSchema.parse(payload);
  return createHash("sha256").update(JSON.stringify(parsed), "utf8").digest("hex");
}

function item(key: string, title: string) {
  const value = {
    key,
    title,
    needsScreenshot: false,
    fields: [
      { label: "动作", text: `执行 ${title}` },
      { label: "期望", text: `${title} 成功`, tone: "expect" as const },
      { label: "失败给我", text: "截图与日志", tone: "fail" as const }
    ]
  };
  // 让测试数据和生产导入使用同一内容指纹定义。
  void computeItemContentHash(value);
  return value;
}
