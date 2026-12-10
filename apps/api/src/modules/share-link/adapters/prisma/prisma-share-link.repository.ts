import { randomUUID } from "node:crypto";

import {
  cloneShareLink,
  type NewShareLinkRecord,
  type ShareLink
} from "../../domain/entities.js";
import type {
  PreviewRunReadPort,
  PreviewRunShareTarget,
  ShareLinkRepository
} from "../../ports/repositories.js";

interface PrismaShareLinkRecord {
  readonly id: string;
  readonly projectId: string;
  readonly runId: string;
  readonly tokenHash: string;
  readonly createdByUserId: string | null;
  readonly expiresAt: Date | null;
  readonly revokedAt: Date | null;
  readonly lastUsedAt: Date | null;
  readonly createdAt: Date;
}

interface PrismaShareLinkCreateData {
  readonly id: string;
  readonly projectId: string;
  readonly runId: string;
  readonly tokenHash: string;
  readonly createdByUserId?: string;
  readonly expiresAt?: Date;
  readonly createdAt: Date;
}

interface PrismaPreviewRunShareRecord {
  readonly id: string;
  readonly projectId: string;
}

export interface PrismaShareLinkClient {
  readonly shareLink: {
    create(args: { readonly data: PrismaShareLinkCreateData }): Promise<PrismaShareLinkRecord>;
    findUnique(args: {
      readonly where: {
        readonly tokenHash: string;
      };
    }): Promise<PrismaShareLinkRecord | null>;
    update(args: {
      readonly where: {
        readonly id: string;
      };
      readonly data: {
        readonly lastUsedAt: Date;
      };
    }): Promise<PrismaShareLinkRecord>;
  };
}

export interface PrismaPreviewRunShareClient {
  readonly previewRun: {
    findUnique(args: {
      readonly where: {
        readonly id: string;
      };
      readonly select: {
        readonly id: true;
        readonly projectId: true;
      };
    }): Promise<PrismaPreviewRunShareRecord | null>;
  };
}

export class PrismaShareLinkRepository implements ShareLinkRepository {
  public constructor(private readonly prisma: PrismaShareLinkClient) {}

  public async nextShareLinkId(): Promise<string> {
    return randomUUID();
  }

  public async create(input: NewShareLinkRecord): Promise<ShareLink> {
    const data: Mutable<PrismaShareLinkCreateData> = {
      id: input.id,
      projectId: input.projectId,
      runId: input.runId,
      tokenHash: input.tokenHash,
      createdAt: input.createdAt
    };

    assignDefined(data, "createdByUserId", input.createdByUserId);
    assignDefined(data, "expiresAt", input.expiresAt);

    const created = await this.prisma.shareLink.create({
      data
    });

    return toDomainShareLink(created);
  }

  public async findByTokenHash(tokenHash: string): Promise<ShareLink | null> {
    const link = await this.prisma.shareLink.findUnique({
      where: {
        tokenHash
      }
    });

    return link === null ? null : toDomainShareLink(link);
  }

  public async markLastUsedAt(
    shareLinkId: string,
    lastUsedAt: Date
  ): Promise<ShareLink | null> {
    try {
      const updated = await this.prisma.shareLink.update({
        where: {
          id: shareLinkId
        },
        data: {
          lastUsedAt
        }
      });

      return toDomainShareLink(updated);
    } catch {
      return null;
    }
  }
}

export class PrismaPreviewRunSharePort implements PreviewRunReadPort {
  public constructor(private readonly prisma: PrismaPreviewRunShareClient) {}

  public async getRunForShare(runId: string): Promise<PreviewRunShareTarget | null> {
    const run = await this.prisma.previewRun.findUnique({
      where: {
        id: runId
      },
      select: {
        id: true,
        projectId: true
      }
    });

    return run === null
      ? null
      : {
          id: run.id,
          projectId: run.projectId
        };
  }
}

function toDomainShareLink(record: PrismaShareLinkRecord): ShareLink {
  const link: Mutable<ShareLink> = {
    id: record.id,
    projectId: record.projectId,
    runId: record.runId,
    tokenHash: record.tokenHash,
    createdAt: new Date(record.createdAt)
  };

  assignDefined(link, "createdByUserId", record.createdByUserId ?? undefined);
  assignDefined(link, "expiresAt", record.expiresAt ? new Date(record.expiresAt) : undefined);
  assignDefined(link, "revokedAt", record.revokedAt ? new Date(record.revokedAt) : undefined);
  assignDefined(link, "lastUsedAt", record.lastUsedAt ? new Date(record.lastUsedAt) : undefined);

  return cloneShareLink(link);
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
