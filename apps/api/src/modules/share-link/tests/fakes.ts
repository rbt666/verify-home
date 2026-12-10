import { createHash } from "node:crypto";

import {
  cloneShareLink,
  type NewShareLinkRecord,
  type ShareLink
} from "../domain/entities.js";
import type { ProjectPermissionPort } from "../ports/external-services.js";
import type {
  Clock,
  PreviewRunReadPort,
  PreviewRunShareTarget,
  RandomTokenGenerator,
  ShareLinkRepository,
  TokenHasher
} from "../ports/repositories.js";

export class FixedClock implements Clock {
  public constructor(private readonly fixedNow = new Date("2026-07-07T05:00:00.000Z")) {}

  public now(): Date {
    return new Date(this.fixedNow);
  }
}

export class FakeShareLinkRepository implements ShareLinkRepository {
  private readonly links = new Map<string, ShareLink>();
  private nextId = 1;

  public async nextShareLinkId(): Promise<string> {
    const id = `share-link-${this.nextId}`;
    this.nextId += 1;
    return id;
  }

  public async create(input: NewShareLinkRecord): Promise<ShareLink> {
    const link = cloneShareLink(input);
    this.links.set(link.id, link);
    return cloneShareLink(link);
  }

  public async findByTokenHash(tokenHash: string): Promise<ShareLink | null> {
    const link = [...this.links.values()].find((candidate) => candidate.tokenHash === tokenHash);
    return link === undefined ? null : cloneShareLink(link);
  }

  public async markLastUsedAt(
    shareLinkId: string,
    lastUsedAt: Date
  ): Promise<ShareLink | null> {
    const existing = this.links.get(shareLinkId);
    if (existing === undefined) {
      return null;
    }

    const updated = cloneShareLink({
      ...existing,
      lastUsedAt
    });
    this.links.set(shareLinkId, updated);

    return cloneShareLink(updated);
  }

  public all(): readonly ShareLink[] {
    return [...this.links.values()].map(cloneShareLink);
  }
}

export class FakePreviewRunReadPort implements PreviewRunReadPort {
  private readonly targets = new Map<string, PreviewRunShareTarget>();

  public constructor(
    targets: readonly PreviewRunShareTarget[] = [
      {
        id: "run-1",
        projectId: "project-1"
      }
    ]
  ) {
    targets.forEach((target) => {
      this.targets.set(target.id, { ...target });
    });
  }

  public async getRunForShare(runId: string): Promise<PreviewRunShareTarget | null> {
    const target = this.targets.get(runId);
    return target === undefined ? null : { ...target };
  }
}

export class FakeProjectPermissionPort implements ProjectPermissionPort {
  public denied = false;
  public readonly viewAssertions: Array<{ userId: string; projectId: string }> = [];

  public async assertCanViewProject(userId: string, projectId: string): Promise<void> {
    this.viewAssertions.push({ userId, projectId });
    if (this.denied) {
      throw new Error("permission denied");
    }
  }

  public async assertCanReview(userId: string, projectId: string): Promise<void> {
    void userId;
    void projectId;
  }

  public async assertCanManageToken(userId: string, projectId: string): Promise<void> {
    void userId;
    void projectId;
  }
}

export class Sha256TokenHasher implements TokenHasher {
  public async hash(value: string): Promise<string> {
    return createHash("sha256").update(value).digest("hex");
  }
}

export class FixedRandomTokenGenerator implements RandomTokenGenerator {
  public constructor(private readonly secret = "abcdefghijklmnopqrstuvwxyz123456") {}

  public async generateSecret(byteLength: number): Promise<string> {
    void byteLength;
    return this.secret;
  }
}
