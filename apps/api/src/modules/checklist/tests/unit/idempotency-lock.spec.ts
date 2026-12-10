import { describe, expect, it } from "vitest";

import { IdempotencyKeyStatus } from "../../ports/repositories.js";
import { FakeChecklistIdempotencyRepository } from "../fakes.js";

describe("Checklist idempotency lock ownership", () => {
  it("does not let an expired lock owner mark a refreshed lock succeeded", async () => {
    const repository = new FakeChecklistIdempotencyRepository();
    const firstLock = new Date("2026-08-13T08:05:00.000Z");
    const secondLock = new Date("2026-08-13T08:11:00.000Z");

    await repository.reserve({
      projectId: "project-1",
      key: "release-2026-08-13",
      requestHash: "hash-1",
      lockOwner: "first-owner",
      lockedUntil: firstLock,
      expiresAt: new Date("2026-08-14T08:00:00.000Z"),
      now: new Date("2026-08-13T08:00:00.000Z")
    });
    await repository.reserve({
      projectId: "project-1",
      key: "release-2026-08-13",
      requestHash: "hash-1",
      lockOwner: "second-owner",
      lockedUntil: secondLock,
      expiresAt: new Date("2026-08-14T08:00:00.000Z"),
      now: new Date("2026-08-13T08:06:00.000Z")
    });

    const staleUpdate = await repository.markSucceeded("project-1", "release-2026-08-13", {
      expectedLockOwner: "first-owner",
      responseChecklistId: "checklist-stale",
      responseStatusCode: 201,
      responseBody: { id: "checklist-stale" },
      now: new Date("2026-08-13T08:07:00.000Z")
    });

    await expect(
      repository.findByProjectAndKey("project-1", "release-2026-08-13")
    ).resolves.toMatchObject({
      status: IdempotencyKeyStatus.InProgress,
      responseChecklistId: null,
      lockOwner: "second-owner",
      lockedUntil: secondLock
    });
    expect(staleUpdate).toBe(false);
  });

  it("does not let an expired lock owner mark a refreshed lock failed", async () => {
    const repository = new FakeChecklistIdempotencyRepository();
    const firstLock = new Date("2026-08-13T08:05:00.000Z");
    const secondLock = new Date("2026-08-13T08:11:00.000Z");

    await repository.reserve({
      projectId: "project-1",
      key: "release-2026-08-13",
      requestHash: "hash-1",
      lockOwner: "first-owner",
      lockedUntil: firstLock,
      expiresAt: new Date("2026-08-14T08:00:00.000Z"),
      now: new Date("2026-08-13T08:00:00.000Z")
    });
    await repository.reserve({
      projectId: "project-1",
      key: "release-2026-08-13",
      requestHash: "hash-1",
      lockOwner: "second-owner",
      lockedUntil: secondLock,
      expiresAt: new Date("2026-08-14T08:00:00.000Z"),
      now: new Date("2026-08-13T08:06:00.000Z")
    });

    const staleUpdate = await repository.markFailed(
      "project-1",
      "release-2026-08-13",
      "first-owner",
      new Date("2026-08-13T08:07:00.000Z")
    );

    await expect(
      repository.findByProjectAndKey("project-1", "release-2026-08-13")
    ).resolves.toMatchObject({
      status: IdempotencyKeyStatus.InProgress,
      lockOwner: "second-owner",
      lockedUntil: secondLock
    });
    expect(staleUpdate).toBe(false);
  });
});
