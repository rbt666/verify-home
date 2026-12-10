import { paginationRequestSchema, type NormalizedPaginationRequest } from "@verify-home/shared";

import type { AuditLog } from "../domain/entities.js";
import {
  AuditEventPolicy,
  SensitiveFieldRedactionPolicy
} from "../domain/policies.js";
import type {
  AuditAction,
  AuditActorType
} from "../domain/entities.js";
import type {
  AuditListResult,
  AuditRepository,
  AuditWriteInput,
  AuditWritePort,
  Clock
} from "../ports/repositories.js";

export interface AuditServiceDependencies {
  readonly auditLogs: AuditRepository;
  readonly clock: Clock;
}

export interface AuditQueryInput {
  readonly projectId: string;
  readonly action?: AuditAction;
  readonly resourceType?: string;
  readonly pagination?: Partial<NormalizedPaginationRequest>;
}

export class AuditService implements AuditWritePort {
  private readonly auditLogs: AuditRepository;
  private readonly clock: Clock;

  public constructor(dependencies: AuditServiceDependencies) {
    this.auditLogs = dependencies.auditLogs;
    this.clock = dependencies.clock;
  }

  public async write(event: AuditWriteInput): Promise<AuditLog> {
    AuditEventPolicy.assertValidAction(event.action);
    AuditEventPolicy.assertResourceType(event.resourceType);

    const log: Mutable<AuditLog> = {
      id: await this.auditLogs.nextAuditLogId(),
      actorType: event.actorType,
      action: event.action,
      resourceType: event.resourceType.trim(),
      createdAt: this.clock.now()
    };

    assignDefined(log, "projectId", normalizeOptionalString(event.projectId));
    assignDefined(log, "actorUserId", normalizeOptionalString(event.actorUserId));
    assignDefined(log, "actorTokenId", normalizeOptionalString(event.actorTokenId));
    assignDefined(log, "resourceId", normalizeOptionalString(event.resourceId));
    assignDefined(log, "metadata", SensitiveFieldRedactionPolicy.redact(event.metadata));

    return this.auditLogs.create(log);
  }
}

export class AuditQueryService {
  private readonly auditLogs: AuditRepository;

  public constructor(dependencies: Pick<AuditServiceDependencies, "auditLogs">) {
    this.auditLogs = dependencies.auditLogs;
  }

  public async listByProject(input: AuditQueryInput): Promise<AuditListResult> {
    const pagination = paginationRequestSchema.parse({
      page: input.pagination?.page,
      pageSize: input.pagination?.pageSize,
      cursor: input.pagination?.cursor
    });

    return this.auditLogs.listByProject({
      projectId: input.projectId,
      ...(input.action !== undefined ? { action: input.action } : {}),
      ...(input.resourceType !== undefined ? { resourceType: input.resourceType } : {}),
      page: pagination.page,
      pageSize: pagination.pageSize
    });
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

function normalizeOptionalString(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
}

export type { AuditActorType, AuditAction };
