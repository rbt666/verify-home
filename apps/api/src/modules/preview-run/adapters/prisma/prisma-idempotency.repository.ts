import { randomUUID } from "node:crypto";

import type { JsonObject } from "@verify-home/shared";

import {
  IdempotencyKeyStatus,
  type CreateIdempotencyRecordInput,
  type IdempotencyRecord,
  type IdempotencyRepository,
  type MarkIdempotencyFailedInput,
  type MarkIdempotencySucceededInput
} from "../../ports/repositories.js";

type PrismaIdempotencyKeyStatus = "IN_PROGRESS" | "SUCCEEDED" | "FAILED";

interface PrismaIdempotencyRecord {
  readonly id: string;
  readonly projectId: string;
  readonly key: string;
  readonly requestHash: string | null;
  readonly status: PrismaIdempotencyKeyStatus;
  readonly responseRunId: string | null;
  readonly responseStatusCode: number | null;
  readonly responseBody: JsonObject | null;
  readonly lockedBy: string | null;
  readonly lockedUntil: Date | null;
  readonly expiresAt: Date;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

interface PrismaIdempotencyCreateData {
  readonly id: string;
  readonly projectId: string;
  readonly key: string;
  readonly requestHash: string;
  readonly status: PrismaIdempotencyKeyStatus;
  readonly lockedBy: string;
  readonly lockedUntil: Date;
  readonly expiresAt: Date;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

interface PrismaIdempotencyUpdateData {
  readonly requestHash?: string;
  readonly status?: PrismaIdempotencyKeyStatus;
  readonly responseRunId?: string | null;
  readonly responseStatusCode?: number | null;
  readonly responseBody?: JsonObject | null;
  readonly lockedBy?: string | null;
  readonly lockedUntil?: Date | null;
  readonly expiresAt?: Date;
  readonly updatedAt: Date;
}

export interface PrismaIdempotencyClient {
  readonly idempotencyKey: {
    findUnique(args: {
      readonly where: {
        readonly projectId_key: {
          readonly projectId: string;
          readonly key: string;
        };
      };
    }): Promise<PrismaIdempotencyRecord | null>;
    create(args: {
      readonly data: PrismaIdempotencyCreateData;
    }): Promise<PrismaIdempotencyRecord>;
    update(args: {
      readonly where: {
        readonly projectId_key: {
          readonly projectId: string;
          readonly key: string;
        };
        readonly status?: PrismaIdempotencyKeyStatus;
        readonly lockedBy?: string;
      };
      readonly data: PrismaIdempotencyUpdateData;
    }): Promise<PrismaIdempotencyRecord>;
  };
}

export class PrismaIdempotencyRepository implements IdempotencyRepository {
  public constructor(private readonly prisma: PrismaIdempotencyClient) {}

  public async findByProjectAndKey(
    projectId: string,
    key: string
  ): Promise<IdempotencyRecord | null> {
    const record = await this.prisma.idempotencyKey.findUnique({
      where: {
        projectId_key: {
          projectId,
          key
        }
      }
    });

    return record === null ? null : toDomain(record);
  }

  public async createInProgress(
    input: CreateIdempotencyRecordInput
  ): Promise<IdempotencyRecord> {
    const record = await this.prisma.idempotencyKey.create({
      data: {
        id: randomUUID(),
        projectId: input.projectId,
        key: input.key,
        requestHash: input.requestHash,
        status: "IN_PROGRESS",
        lockedBy: randomUUID(),
        lockedUntil: input.lockedUntil,
        expiresAt: input.expiresAt,
        createdAt: input.createdAt,
        updatedAt: input.updatedAt
      }
    });

    return toDomain(record);
  }

  public async updateInProgress(
    input: CreateIdempotencyRecordInput
  ): Promise<IdempotencyRecord> {
    const record = await this.prisma.idempotencyKey.update({
      where: {
        projectId_key: {
          projectId: input.projectId,
          key: input.key
        }
      },
      data: {
        requestHash: input.requestHash,
        status: "IN_PROGRESS",
        responseRunId: null,
        responseStatusCode: null,
        responseBody: null,
        lockedBy: randomUUID(),
        lockedUntil: input.lockedUntil,
        expiresAt: input.expiresAt,
        updatedAt: input.updatedAt
      }
    });

    return toDomain(record);
  }

  public async markSucceeded(
    projectId: string,
    key: string,
    input: MarkIdempotencySucceededInput
  ): Promise<IdempotencyRecord | null> {
    try {
      const record = await this.prisma.idempotencyKey.update({
        where: {
          projectId_key: {
            projectId,
            key
          },
          status: "IN_PROGRESS",
          lockedBy: input.expectedLockOwner
        },
        data: {
          status: "SUCCEEDED",
          responseRunId: input.responseRunId,
          responseStatusCode: input.responseStatusCode,
          responseBody: input.responseBody,
          lockedBy: null,
          lockedUntil: null,
          updatedAt: input.updatedAt
        }
      });

      return toDomain(record);
    } catch (error) {
      if (isRecordNotFoundError(error)) {
        return null;
      }

      throw error;
    }
  }

  public async markFailed(
    projectId: string,
    key: string,
    input: MarkIdempotencyFailedInput
  ): Promise<IdempotencyRecord | null> {
    try {
      const record = await this.prisma.idempotencyKey.update({
        where: {
          projectId_key: {
            projectId,
            key
          },
          status: "IN_PROGRESS",
          lockedBy: input.expectedLockOwner
        },
        data: {
          status: "FAILED",
          lockedBy: null,
          lockedUntil: null,
          updatedAt: input.updatedAt
        }
      });

      return toDomain(record);
    } catch (error) {
      if (isRecordNotFoundError(error)) {
        return null;
      }

      throw error;
    }
  }
}

function toDomain(record: PrismaIdempotencyRecord): IdempotencyRecord {
  const mapped: Mutable<IdempotencyRecord> = {
    id: record.id,
    projectId: record.projectId,
    key: record.key,
    requestHash: record.requestHash,
    status: fromPrismaStatus(record.status),
    responseRunId: record.responseRunId,
    responseStatusCode: record.responseStatusCode,
    lockOwner: record.lockedBy,
    lockedUntil: record.lockedUntil === null ? null : new Date(record.lockedUntil),
    expiresAt: new Date(record.expiresAt),
    createdAt: new Date(record.createdAt),
    updatedAt: new Date(record.updatedAt)
  };

  assignDefined(mapped, "responseBody", record.responseBody ?? undefined);

  return mapped;
}

function fromPrismaStatus(status: PrismaIdempotencyKeyStatus): IdempotencyKeyStatus {
  switch (status) {
    case "IN_PROGRESS":
      return IdempotencyKeyStatus.InProgress;
    case "SUCCEEDED":
      return IdempotencyKeyStatus.Succeeded;
    case "FAILED":
      return IdempotencyKeyStatus.Failed;
  }
}

type Mutable<TValue> = {
  -readonly [TKey in keyof TValue]: TValue[TKey];
};

function assignDefined<TTarget, TKey extends keyof TTarget>(
  target: TTarget,
  key: TKey,
  value: TTarget[TKey] | undefined
): void {
  if (value !== undefined) {
    target[key] = value;
  }
}

function isRecordNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2025"
  );
}
