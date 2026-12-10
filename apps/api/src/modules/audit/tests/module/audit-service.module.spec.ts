import { describe, expect, it } from "vitest";

import {
  AuditAction,
  AuditActorType
} from "../../domain/entities.js";
import { AuditService, AuditQueryService } from "../../application/audit.service.js";
import {
  FakeAuditRepository,
  FixedClock
} from "../fakes.js";

describe("AuditService", () => {
  it("writes a redacted audit log", async () => {
    const context = newAuditContext();

    const log = await context.service.write({
      projectId: "project-1",
      actorType: AuditActorType.User,
      actorUserId: "user-1",
      action: AuditAction.ShareLinkCreated,
      resourceType: "share_link",
      resourceId: "share-link-1",
      metadata: {
        token: "plain-token",
        expiresInHours: 72
      }
    });

    expect(log).toMatchObject({
      id: "audit-1",
      projectId: "project-1",
      actorType: AuditActorType.User,
      actorUserId: "user-1",
      action: AuditAction.ShareLinkCreated,
      resourceType: "share_link",
      resourceId: "share-link-1",
      metadata: {
        token: "[REDACTED]",
        expiresInHours: 72
      },
      createdAt: new Date("2026-07-07T06:00:00.000Z")
    });
  });

  it("lists audit logs by project with filters and pagination", async () => {
    const context = newAuditContext();
    await context.service.write({
      projectId: "project-1",
      actorType: AuditActorType.ApiToken,
      actorTokenId: "token-1",
      action: AuditAction.PreviewRunUploaded,
      resourceType: "preview_run",
      resourceId: "run-1"
    });
    await context.service.write({
      projectId: "project-1",
      actorType: AuditActorType.User,
      actorUserId: "user-1",
      action: AuditAction.ReviewStatusSet,
      resourceType: "preview_run",
      resourceId: "run-1"
    });
    await context.service.write({
      projectId: "project-2",
      actorType: AuditActorType.User,
      actorUserId: "user-2",
      action: AuditAction.ShareLinkCreated,
      resourceType: "share_link",
      resourceId: "share-link-1"
    });

    const result = await context.query.listByProject({
      projectId: "project-1",
      action: AuditAction.ReviewStatusSet,
      pagination: {
        pageSize: 5
      }
    });

    expect(result.data.map((log) => log.action)).toEqual([AuditAction.ReviewStatusSet]);
    expect(result.pageInfo).toMatchObject({
      page: 1,
      pageSize: 5,
      total: 1,
      hasNextPage: false
    });
  });
});

function newAuditContext(): {
  service: AuditService;
  query: AuditQueryService;
  repository: FakeAuditRepository;
} {
  const repository = new FakeAuditRepository();
  return {
    service: new AuditService({
      auditLogs: repository,
      clock: new FixedClock()
    }),
    query: new AuditQueryService({
      auditLogs: repository
    }),
    repository
  };
}
