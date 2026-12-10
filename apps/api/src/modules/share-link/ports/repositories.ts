import type { NewShareLinkRecord, ShareLink } from "../domain/entities.js";

export interface ShareLinkRepository {
  nextShareLinkId(): Promise<string>;
  create(input: NewShareLinkRecord): Promise<ShareLink>;
  findByTokenHash(tokenHash: string): Promise<ShareLink | null>;
  markLastUsedAt(shareLinkId: string, lastUsedAt: Date): Promise<ShareLink | null>;
}

export interface PreviewRunShareTarget {
  readonly id: string;
  readonly projectId: string;
}

export interface PreviewRunReadPort {
  getRunForShare(runId: string): Promise<PreviewRunShareTarget | null>;
}

export interface TokenHasher {
  hash(value: string): Promise<string>;
}

export interface RandomTokenGenerator {
  generateSecret(byteLength: number): Promise<string>;
}

export interface Clock {
  now(): Date;
}
