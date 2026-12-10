import { createHash } from "node:crypto";

import type { Clock } from "../ports/clock.js";
import type {
  ApiTokenRecord,
  ApiTokenRepository,
  CreateApiTokenRepositoryInput,
  UserRecord,
  UserRepository
} from "../ports/repositories.js";
import type { TokenHasher } from "../ports/security.js";

export class FixedClock implements Clock {
  private currentTime: Date;

  constructor(now: Date) {
    this.currentTime = new Date(now);
  }

  now(): Date {
    return new Date(this.currentTime);
  }

  set(now: Date): void {
    this.currentTime = new Date(now);
  }
}

export class FakeTokenHasher implements TokenHasher {
  hash(rawToken: string): string {
    const digest = createHash("sha256").update(rawToken, "utf8").digest("base64url");
    return `fake-sha256:${digest}`;
  }

  verify(rawToken: string, tokenHash: string): boolean {
    return this.hash(rawToken) === tokenHash;
  }
}

export class FakeUserRepository implements UserRepository {
  private readonly users = new Map<string, UserRecord>();

  seed(user: UserRecord): void {
    this.users.set(user.id, cloneUser(user));
  }

  async findById(userId: string): Promise<UserRecord | null> {
    const user = this.users.get(userId);
    return user === undefined ? null : cloneUser(user);
  }
}

export class FakeApiTokenRepository implements ApiTokenRepository {
  private readonly tokens = new Map<string, ApiTokenRecord>();
  private nextId = 1;

  seed(token: ApiTokenRecord): void {
    this.tokens.set(token.id, cloneApiToken(token));
  }

  getById(tokenId: string): ApiTokenRecord | null {
    const token = this.tokens.get(tokenId);
    return token === undefined ? null : cloneApiToken(token);
  }

  async create(input: CreateApiTokenRepositoryInput): Promise<ApiTokenRecord> {
    const token: ApiTokenRecord = {
      id: `api_token_${this.nextId}`,
      projectId: input.projectId,
      name: input.name,
      tokenPrefix: input.tokenPrefix,
      tokenHash: input.tokenHash,
      scopes: [...input.scopes],
      lastUsedAt: null,
      expiresAt: cloneDateOrNull(input.expiresAt),
      revokedAt: null,
      createdByUserId: input.createdByUserId,
      createdAt: new Date(input.createdAt)
    };

    this.nextId += 1;
    this.tokens.set(token.id, cloneApiToken(token));
    return cloneApiToken(token);
  }

  async findByHash(tokenHash: string): Promise<ApiTokenRecord | null> {
    for (const token of this.tokens.values()) {
      if (token.tokenHash === tokenHash) {
        return cloneApiToken(token);
      }
    }

    return null;
  }

  async revoke(tokenId: string, revokedAt: Date): Promise<ApiTokenRecord | null> {
    const token = this.tokens.get(tokenId);
    if (token === undefined) {
      return null;
    }

    const revokedToken: ApiTokenRecord = {
      ...token,
      scopes: [...token.scopes],
      lastUsedAt: cloneDateOrNull(token.lastUsedAt),
      expiresAt: cloneDateOrNull(token.expiresAt),
      revokedAt: token.revokedAt === null ? new Date(revokedAt) : new Date(token.revokedAt),
      createdAt: new Date(token.createdAt)
    };

    this.tokens.set(tokenId, cloneApiToken(revokedToken));
    return cloneApiToken(revokedToken);
  }

  async markLastUsedAt(tokenId: string, lastUsedAt: Date): Promise<void> {
    const token = this.tokens.get(tokenId);
    if (token === undefined) {
      return;
    }

    this.tokens.set(tokenId, {
      ...token,
      scopes: [...token.scopes],
      lastUsedAt: new Date(lastUsedAt),
      expiresAt: cloneDateOrNull(token.expiresAt),
      revokedAt: cloneDateOrNull(token.revokedAt),
      createdAt: new Date(token.createdAt)
    });
  }
}

function cloneApiToken(token: ApiTokenRecord): ApiTokenRecord {
  return {
    id: token.id,
    projectId: token.projectId,
    name: token.name,
    tokenPrefix: token.tokenPrefix,
    tokenHash: token.tokenHash,
    scopes: [...token.scopes],
    lastUsedAt: cloneDateOrNull(token.lastUsedAt),
    expiresAt: cloneDateOrNull(token.expiresAt),
    revokedAt: cloneDateOrNull(token.revokedAt),
    createdByUserId: token.createdByUserId,
    createdAt: new Date(token.createdAt)
  };
}

function cloneUser(user: UserRecord): UserRecord {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl
  };
}

function cloneDateOrNull(value: Date | null): Date | null {
  return value === null ? null : new Date(value);
}

