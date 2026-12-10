import type { ApiTokenScope } from "../domain/scopes.js";
import type { MaybePromise } from "./common.js";

export interface UserRecord {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
}

export interface UserRepository {
  findById(userId: string): MaybePromise<UserRecord | null>;
}

export interface ApiTokenRecord {
  readonly id: string;
  readonly projectId: string;
  readonly name: string;
  readonly tokenPrefix: string;
  readonly tokenHash: string;
  readonly scopes: readonly string[];
  readonly lastUsedAt: Date | null;
  readonly expiresAt: Date | null;
  readonly revokedAt: Date | null;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
}

export interface CreateApiTokenRepositoryInput {
  readonly projectId: string;
  readonly name: string;
  readonly tokenPrefix: string;
  readonly tokenHash: string;
  readonly scopes: readonly ApiTokenScope[];
  readonly expiresAt: Date | null;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
}

export interface ApiTokenRepository {
  create(input: CreateApiTokenRepositoryInput): MaybePromise<ApiTokenRecord>;
  findByHash(tokenHash: string): MaybePromise<ApiTokenRecord | null>;
  revoke(tokenId: string, revokedAt: Date): MaybePromise<ApiTokenRecord | null>;
  markLastUsedAt(tokenId: string, lastUsedAt: Date): MaybePromise<void>;
}

export interface CredentialRecord {
  readonly userId: string;
  readonly passwordHash: string | null;
}

export interface CredentialRepository {
  findByEmail(email: string): MaybePromise<CredentialRecord | null>;
}

export interface SessionRecord {
  readonly tokenHash: string;
  readonly userId: string;
  readonly expiresAt: Date;
}

export interface SessionRepository {
  create(session: SessionRecord): MaybePromise<void>;
  findByHash(tokenHash: string): MaybePromise<SessionRecord | null>;
  deleteByHash(tokenHash: string): MaybePromise<void>;
  deleteExpired(now: Date): MaybePromise<void>;
}
