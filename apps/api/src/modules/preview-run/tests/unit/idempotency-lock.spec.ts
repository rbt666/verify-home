import { describe, expect, it } from "vitest";

import { IdempotencyKeyStatus } from "../../ports/repositories.js";
import { FakeIdempotencyRepository } from "../fakes.js";

describe("Idempotency lock ownership", () => {
  it("does not let an expired lock owner mark a refreshed lock succeeded", async () => {
    const repository = new FakeIdempotencyRepository();
    const firstLock = new Date("2026-07-07T01:05:00.000Z");
    const secondLock = new Date(firstLock);

    const firstReservation = await repository.createInProgress({
      projectId: "project-1",
      key: "upload-1",
      requestHash: "hash-1",
      lockedUntil: firstLock,
      expiresAt: new Date("2026-07-08T01:00:00.000Z"),
      createdAt: new Date("2026-07-07T01:00:00.000Z"),
      updatedAt: new Date("2026-07-07T01:00:00.000Z")
    });
    const secondReservation = await repository.updateInProgress({
      projectId: "project-1",
      key: "upload-1",
      requestHash: "hash-1",
      lockedUntil: secondLock,
      expiresAt: new Date("2026-07-08T01:00:00.000Z"),
      createdAt: new Date("2026-07-07T01:06:00.000Z"),
      updatedAt: new Date("2026-07-07T01:06:00.000Z")
    });

    const staleUpdate = await repository.markSucceeded("project-1", "upload-1", {
      expectedLockOwner: firstReservation.lockOwner ?? "",
      responseRunId: "run-stale",
      responseStatusCode: 201,
      responseBody: {
        id: "run-stale"
      },
      updatedAt: new Date("2026-07-07T01:07:00.000Z")
    });

    expect(staleUpdate).toBeNull();
    expect(repository.all()[0]).toMatchObject({
      status: IdempotencyKeyStatus.InProgress,
      lockedUntil: secondLock,
      lockOwner: secondReservation.lockOwner,
      responseRunId: null
    });
  });

  it("does not let an expired lock owner mark a refreshed lock failed", async () => {
    const repository = new FakeIdempotencyRepository();
    const firstLock = new Date("2026-07-07T01:05:00.000Z");
    const secondLock = new Date(firstLock);

    const firstReservation = await repository.createInProgress({
      projectId: "project-1",
      key: "upload-1",
      requestHash: "hash-1",
      lockedUntil: firstLock,
      expiresAt: new Date("2026-07-08T01:00:00.000Z"),
      createdAt: new Date("2026-07-07T01:00:00.000Z"),
      updatedAt: new Date("2026-07-07T01:00:00.000Z")
    });
    const secondReservation = await repository.updateInProgress({
      projectId: "project-1",
      key: "upload-1",
      requestHash: "hash-1",
      lockedUntil: secondLock,
      expiresAt: new Date("2026-07-08T01:00:00.000Z"),
      createdAt: new Date("2026-07-07T01:06:00.000Z"),
      updatedAt: new Date("2026-07-07T01:06:00.000Z")
    });

    const staleUpdate = await repository.markFailed("project-1", "upload-1", {
      expectedLockOwner: firstReservation.lockOwner ?? "",
      updatedAt: new Date("2026-07-07T01:07:00.000Z")
    });

    expect(staleUpdate).toBeNull();
    expect(repository.all()[0]).toMatchObject({
      status: IdempotencyKeyStatus.InProgress,
      lockedUntil: secondLock,
      lockOwner: secondReservation.lockOwner
    });
  });
});
