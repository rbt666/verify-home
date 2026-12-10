import { describe, expect, it } from "vitest";

import { CryptoHashService } from "../../adapters/hash/crypto-hash-service.js";

describe("CryptoHashService", () => {
  it("calculates sha256 as lowercase hex", async () => {
    const hashService = new CryptoHashService();

    await expect(hashService.sha256(new TextEncoder().encode("hello"))).resolves.toBe(
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
    );
  });
});
