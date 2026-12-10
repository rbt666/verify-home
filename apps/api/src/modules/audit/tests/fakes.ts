import {
  cloneAuditLog,
  type AuditLog,
  type NewAuditLogRecord
} from "../domain/entities.js";
import type {
  AuditListFilter,
  AuditListResult,
  AuditRepository,
  Clock
} from "../ports/repositories.js";

export class FixedClock implements Clock {
  public constructor(private readonly fixedNow = new Date("2026-07-07T06:00:00.000Z")) {}

  public now(): Date {
    return new Date(this.fixedNow);
  }
}

export class FakeAuditRepository implements AuditRepository {
  private readonly logs = new Map<string, AuditLog>();
  private nextId = 1;

  public async nextAuditLogId(): Promise<string> {
    const id = `audit-${this.nextId}`;
    this.nextId += 1;
    return id;
  }

  public async create(input: NewAuditLogRecord): Promise<AuditLog> {
    const log = cloneAuditLog(input);
    this.logs.set(log.id, log);
    return cloneAuditLog(log);
  }

  public async listByProject(filter: AuditListFilter): Promise<AuditListResult> {
    const filtered = [...this.logs.values()]
      .filter((log) => log.projectId === filter.projectId)
      .filter((log) => filter.action === undefined || log.action === filter.action)
      .filter((log) => filter.resourceType === undefined || log.resourceType === filter.resourceType)
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
    const start = (filter.page - 1) * filter.pageSize;
    const data = filtered.slice(start, start + filter.pageSize).map(cloneAuditLog);

    return {
      data,
      pageInfo: {
        page: filter.page,
        pageSize: filter.pageSize,
        total: filtered.length,
        hasNextPage: start + data.length < filtered.length
      }
    };
  }

  public all(): readonly AuditLog[] {
    return [...this.logs.values()].map(cloneAuditLog);
  }
}
