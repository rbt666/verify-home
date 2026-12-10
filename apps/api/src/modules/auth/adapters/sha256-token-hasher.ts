import { createHash, timingSafeEqual } from "node:crypto";

import type { TokenHasher } from "../ports/security.js";

export const SHA256_TOKEN_HASH_PREFIX = "sha256:";

export class Sha256TokenHasher implements TokenHasher {
  hash(rawToken: string): string {
    const digest = createHash("sha256").update(rawToken, "utf8").digest("base64url");
    return `${SHA256_TOKEN_HASH_PREFIX}${digest}`;
  }

  verify(rawToken: string, tokenHash: string): boolean {
    return constantTimeEqual(this.hash(rawToken), tokenHash);
  }
}

export const defaultTokenHasher = new Sha256TokenHasher();

function constantTimeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, "utf8");
  const rightBuffer = Buffer.from(right, "utf8");

  if (leftBuffer.length !== rightBuffer.length) {
    timingSafeEqual(leftBuffer, leftBuffer);
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

