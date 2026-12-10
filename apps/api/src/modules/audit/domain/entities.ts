import type { JsonObject } from "@verify-home/shared";

export const AuditActorType = {
  User: "user",
  ApiToken: "api_token",
  System: "system"
} as const;

export type AuditActorType = (typeof AuditActorType)[keyof typeof AuditActorType];

export const AuditAction = {
  ApiTokenCreated: "api_token.created",
  ApiTokenRevoked: "api_token.revoked",
  PreviewRunUploaded: "preview_run.uploaded",
  PreviewRunDeleted: "preview_run.deleted",
  ReviewStatusSet: "preview_run.review_status_set",
  ShareLinkCreated: "share_link.created"
} as const;

export type AuditAction = (typeof AuditAction)[keyof typeof AuditAction];

export const AuditActionValues = [
  AuditAction.ApiTokenCreated,
  AuditAction.ApiTokenRevoked,
  AuditAction.PreviewRunUploaded,
  AuditAction.PreviewRunDeleted,
  AuditAction.ReviewStatusSet,
  AuditAction.ShareLinkCreated
] as const satisfies readonly AuditAction[];

export interface AuditLog {
  readonly id: string;
  readonly projectId?: string;
  readonly actorType: AuditActorType;
  readonly actorUserId?: string;
  readonly actorTokenId?: string;
  readonly action: AuditAction;
  readonly resourceType: string;
  readonly resourceId?: string;
  readonly metadata?: JsonObject;
  readonly createdAt: Date;
}

export type NewAuditLogRecord = AuditLog;

export function cloneAuditLog(log: AuditLog): AuditLog {
  const clone: Mutable<AuditLog> = {
    id: log.id,
    actorType: log.actorType,
    action: log.action,
    resourceType: log.resourceType,
    createdAt: new Date(log.createdAt)
  };

  assignDefined(clone, "projectId", log.projectId);
  assignDefined(clone, "actorUserId", log.actorUserId);
  assignDefined(clone, "actorTokenId", log.actorTokenId);
  assignDefined(clone, "resourceId", log.resourceId);
  assignDefined(clone, "metadata", log.metadata);

  return clone;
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
