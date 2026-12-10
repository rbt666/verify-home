import { describe, expect, it } from "vitest";

import { SHA256_TOKEN_HASH_PREFIX, Sha256TokenHasher } from "../../adapters/sha256-token-hasher.js";
import { buildRawApiToken } from "../builders.js";

describe("Sha256TokenHasher", () => {
  it("hashes tokens without returning plaintext", async () => {
    const hasher = new Sha256TokenHasher();
    const rawToken = buildRawApiToken();

    const tokenHash = await hasher.hash(rawToken);

    expect(tokenHash).toMatch(new RegExp(`^${SHA256_TOKEN_HASH_PREFIX}`));
    expect(tokenHash).not.toBe(rawToken);
    expect(await hasher.verify(rawToken, tokenHash)).toBe(true);
  });

  it("rejects mismatched token hashes", async () => {
    const hasher = new Sha256TokenHasher();
    const rawToken = buildRawApiToken();
    const otherToken = buildRawApiToken("vhat_ffffffffffff", "b".repeat(43));

    const tokenHash = await hasher.hash(rawToken);

    expect(await hasher.verify(otherToken, tokenHash)).toBe(false);
  });
});

