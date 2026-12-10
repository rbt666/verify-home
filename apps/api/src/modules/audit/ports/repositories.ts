import type { PageInfo } from "@verify-home/shared";

import type {
  AuditAction,
  AuditLog,
  NewAuditLogRecord
} from "../domain/entities.js";

export interface AuditListFilter {
  readonly projectId: string;
  readonly action?: AuditAction;
  readonly resourceType?: string;
  readonly page: number;
  readonly pageSize: number;
}

export interface AuditListResult {
  readonly data: readonly AuditLog[];
  readonly pageInfo: PageInfo;
}

export interface AuditRepository {
  nextAuditLogId(): Promise<string>;
  create(input: NewAuditLogRecord): Promise<AuditLog>;
  listByProject(filter: AuditListFilter): Promise<AuditListResult>;
}

export interface Clock {
  now(): Date;
}

export interface AuditWritePort {
  write(event: AuditWriteInput): Promise<AuditLog>;
}

export type AuditWriteInput = Omit<NewAuditLogRecord, "id" | "createdAt">;
