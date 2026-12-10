export interface ShareLink {
  readonly id: string;
  readonly projectId: string;
  readonly runId: string;
  readonly tokenHash: string;
  readonly createdByUserId?: string;
  readonly expiresAt?: Date;
  readonly revokedAt?: Date;
  readonly lastUsedAt?: Date;
  readonly createdAt: Date;
}

export type NewShareLinkRecord = ShareLink;

export function cloneShareLink(link: ShareLink): ShareLink {
  const clone: Mutable<ShareLink> = {
    id: link.id,
    projectId: link.projectId,
    runId: link.runId,
    tokenHash: link.tokenHash,
    createdAt: new Date(link.createdAt)
  };

  assignDefined(clone, "createdByUserId", link.createdByUserId);
  assignDefined(clone, "expiresAt", link.expiresAt ? new Date(link.expiresAt) : undefined);
  assignDefined(clone, "revokedAt", link.revokedAt ? new Date(link.revokedAt) : undefined);
  assignDefined(clone, "lastUsedAt", link.lastUsedAt ? new Date(link.lastUsedAt) : undefined);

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
