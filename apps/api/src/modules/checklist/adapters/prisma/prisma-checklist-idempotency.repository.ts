import { randomUUID } from "node:crypto";

import type { JsonObject } from "@verify-home/shared";

import {
  IdempotencyKeyStatus,
  type ChecklistIdempotencyRecord,
  type ChecklistIdempotencyRepository,
  type MarkIdempotencySucceededInput,
  type ReserveIdempotencyInput
} from "../../ports/repositories.js";

type PrismaIdempotencyStatus = "IN_PROGRESS" | "SUCCEEDED" | "FAILED";

interface PrismaChecklistIdempotencyRecord {
  projectId: string;
  key: string;
  requestHash: string | null;
  status: PrismaIdempotencyStatus;
  responseChecklistId: string | null;
  responseStatusCode: number | null;
  responseBody: unknown;
  lockedBy: string | null;
  lockedUntil: Date | null;
  expiresAt: Date;
}

export interface PrismaChecklistIdempotencyClient {
  checklistIdempotencyKey: {
    findUnique(args: unknown): Promise<PrismaChecklistIdempotencyRecord | null>;
    create(args: unknown): Promise<PrismaChecklistIdempotencyRecord>;
    updateMany(args: unknown): Promise<{ count: number }>;
    update(args: unknown): Promise<PrismaChecklistIdempotencyRecord>;
  };
}

export class PrismaChecklistIdempotencyRepository
  implements ChecklistIdempotencyRepository
{
  public constructor(private readonly prisma: PrismaChecklistIdempotencyClient) {}

  public async findByProjectAndKey(
    projectId: string,
    key: string
  ): Promise<ChecklistIdempotencyRecord | null> {
    const record = await this.prisma.checklistIdempotencyKey.findUnique({
      where: { projectId_key: { projectId, key } }
    });

    return record === null ? null : toDomain(record);
  }

  public async reserve(input: ReserveIdempotencyInput): Promise<boolean> {
    const data = {
      requestHash: input.requestHash,
      status: "IN_PROGRESS" satisfies PrismaIdempotencyStatus,
      responseChecklistId: null,
      responseStatusCode: null,
      responseBody: null,
      lockedBy: input.lockOwner,
      lockedUntil: input.lockedUntil,
      expiresAt: input.expiresAt,
      updatedAt: input.now
    };

    try {
      await this.prisma.checklistIdempotencyKey.create({
        data: {
          ...data,
          id: randomUUID(),
          projectId: input.projectId,
          key: input.key,
          createdAt: input.now
        }
      });
      return true;
    } catch (error) {
      if (!isUniqueConstraintViolation(error)) {
        throw error;
      }
    }

    // 记录已存在：只有失败、过期、锁超时的才允许被新请求抢占，
    // updateMany 的条件过滤保证持锁者不会被并发请求顶掉。
    const updated = await this.prisma.checklistIdempotencyKey.updateMany({
      where: {
        projectId: input.projectId,
        key: input.key,
        OR: [
          { status: "FAILED" },
          { expiresAt: { lte: input.now } },
          { status: "IN_PROGRESS", lockedUntil: { lte: input.now } }
        ]
      },
      data
    });

    return updated.count > 0;
  }

  public async markSucceeded(
    projectId: string,
    key: string,
    input: MarkIdempotencySucceededInput
  ): Promise<boolean> {
    const updated = await this.prisma.checklistIdempotencyKey.updateMany({
      where: {
        projectId,
        key,
        status: "IN_PROGRESS" satisfies PrismaIdempotencyStatus,
        lockedBy: input.expectedLockOwner
      },
      data: {
        status: "SUCCEEDED" satisfies PrismaIdempotencyStatus,
        responseChecklistId: input.responseChecklistId,
        responseStatusCode: input.responseStatusCode,
        responseBody: input.responseBody,
        lockedBy: null,
        lockedUntil: null,
        updatedAt: input.now
      }
    });

    return updated.count > 0;
  }

  public async markFailed(
    projectId: string,
    key: string,
    expectedLockOwner: string,
    now: Date
  ): Promise<boolean> {
    const updated = await this.prisma.checklistIdempotencyKey.updateMany({
      where: {
        projectId,
        key,
        status: "IN_PROGRESS" satisfies PrismaIdempotencyStatus,
        lockedBy: expectedLockOwner
      },
      data: {
        status: "FAILED" satisfies PrismaIdempotencyStatus,
        lockedBy: null,
        lockedUntil: null,
        updatedAt: now
      }
    });

    return updated.count > 0;
  }
}

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function toDomain(
  record: PrismaChecklistIdempotencyRecord
): ChecklistIdempotencyRecord {
  return {
    projectId: record.projectId,
    key: record.key,
    requestHash: record.requestHash,
    status: fromPrismaStatus(record.status),
    responseChecklistId: record.responseChecklistId,
    responseStatusCode: record.responseStatusCode,
    responseBody: (record.responseBody ?? null) as JsonObject | null,
    lockOwner: record.lockedBy,
    lockedUntil: record.lockedUntil,
    expiresAt: record.expiresAt
  };
}

function fromPrismaStatus(status: PrismaIdempotencyStatus): IdempotencyKeyStatus {
  switch (status) {
    case "IN_PROGRESS":
      return IdempotencyKeyStatus.InProgress;
    case "SUCCEEDED":
      return IdempotencyKeyStatus.Succeeded;
    case "FAILED":
      return IdempotencyKeyStatus.Failed;
  }
}
