import { describe, expect, it } from "vitest";

import { ScryptPasswordHasher } from "../../adapters/scrypt-password-hasher.js";

describe("ScryptPasswordHasher", () => {
  const hasher = new ScryptPasswordHasher();

  it("verifies the right password and rejects others", async () => {
    const hash = await hasher.hash("correct horse");
    expect(hash).not.toContain("correct horse");
    expect(await hasher.verify("correct horse", hash)).toBe(true);
    expect(await hasher.verify("wrong horse", hash)).toBe(false);
  });

  it("salts every hash and rejects unknown formats", async () => {
    expect(await hasher.hash("same")).not.toBe(await hasher.hash("same"));
    expect(await hasher.verify("same", "plain-text")).toBe(false);
  });
});
