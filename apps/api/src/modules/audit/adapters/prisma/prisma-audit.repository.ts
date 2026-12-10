import { randomUUID } from "node:crypto";

import type { JsonObject } from "@verify-home/shared";

import {
  AuditActorType,
  cloneAuditLog,
  type AuditAction,
  type AuditActorType as SharedAuditActorType,
  type AuditLog,
  type NewAuditLogRecord
} from "../../domain/entities.js";
import type {
  AuditListFilter,
  AuditListResult,
  AuditRepository
} from "../../ports/repositories.js";

type PrismaAuditActorType = "USER" | "API_TOKEN" | "SYSTEM";

interface PrismaAuditLogRecord {
  readonly id: string;
  readonly projectId: string | null;
  readonly actorType: PrismaAuditActorType;
  readonly actorUserId: string | null;
  readonly actorTokenId: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string | null;
  readonly metadata: JsonObject | null;
  readonly createdAt: Date;
}

interface PrismaAuditLogCreateData {
  readonly id: string;
  readonly projectId?: string;
  readonly actorType: PrismaAuditActorType;
  readonly actorUserId?: string;
  readonly actorTokenId?: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId?: string;
  readonly metadata?: JsonObject;
  readonly createdAt: Date;
}

interface PrismaAuditLogWhere {
  readonly projectId: string;
  readonly action?: string;
  readonly resourceType?: string;
}

export interface PrismaAuditClient {
  readonly auditLog: {
    create(args: { readonly data: PrismaAuditLogCreateData }): Promise<PrismaAuditLogRecord>;
    findMany(args: {
      readonly where: PrismaAuditLogWhere;
      readonly orderBy: {
        readonly createdAt: "desc";
      };
      readonly skip: number;
      readonly take: number;
    }): Promise<PrismaAuditLogRecord[]>;
    count(args: {
      readonly where: PrismaAuditLogWhere;
    }): Promise<number>;
  };
}

export class PrismaAuditRepository implements AuditRepository {
  public constructor(private readonly prisma: PrismaAuditClient) {}

  public async nextAuditLogId(): Promise<string> {
    return randomUUID();
  }

  public async create(input: NewAuditLogRecord): Promise<AuditLog> {
    const data: Mutable<PrismaAuditLogCreateData> = {
      id: input.id,
      actorType: toPrismaActorType(input.actorType),
      action: input.action,
      resourceType: input.resourceType,
      createdAt: input.createdAt
    };

    assignDefined(data, "projectId", input.projectId);
    assignDefined(data, "actorUserId", input.actorUserId);
    assignDefined(data, "actorTokenId", input.actorTokenId);
    assignDefined(data, "resourceId", input.resourceId);
    assignDefined(data, "metadata", input.metadata);

    const created = await this.prisma.auditLog.create({
      data
    });

    return toDomainAuditLog(created);
  }

  public async listByProject(filter: AuditListFilter): Promise<AuditListResult> {
    const where: PrismaAuditLogWhere = {
      projectId: filter.projectId,
      ...(filter.action !== undefined ? { action: filter.action } : {}),
      ...(filter.resourceType !== undefined ? { resourceType: filter.resourceType } : {})
    };
    const skip = (filter.page - 1) * filter.pageSize;
    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: {
          createdAt: "desc"
        },
        skip,
        take: filter.pageSize
      }),
      this.prisma.auditLog.count({
        where
      })
    ]);

    return {
      data: logs.map(toDomainAuditLog),
      pageInfo: {
        page: filter.page,
        pageSize: filter.pageSize,
        total,
        hasNextPage: skip + logs.length < total
      }
    };
  }
}

function toDomainAuditLog(record: PrismaAuditLogRecord): AuditLog {
  const log: Mutable<AuditLog> = {
    id: record.id,
    actorType: fromPrismaActorType(record.actorType),
    action: record.action as AuditAction,
    resourceType: record.resourceType,
    createdAt: new Date(record.createdAt)
  };

  assignDefined(log, "projectId", record.projectId ?? undefined);
  assignDefined(log, "actorUserId", record.actorUserId ?? undefined);
  assignDefined(log, "actorTokenId", record.actorTokenId ?? undefined);
  assignDefined(log, "resourceId", record.resourceId ?? undefined);
  assignDefined(log, "metadata", record.metadata ?? undefined);

  return cloneAuditLog(log);
}

function toPrismaActorType(actorType: SharedAuditActorType): PrismaAuditActorType {
  switch (actorType) {
    case AuditActorType.User:
      return "USER";
    case AuditActorType.ApiToken:
      return "API_TOKEN";
    case AuditActorType.System:
      return "SYSTEM";
  }
}

function fromPrismaActorType(actorType: PrismaAuditActorType): SharedAuditActorType {
  switch (actorType) {
    case "USER":
      return AuditActorType.User;
    case "API_TOKEN":
      return AuditActorType.ApiToken;
    case "SYSTEM":
      return AuditActorType.System;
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
