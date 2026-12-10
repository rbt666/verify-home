import { createHash } from "node:crypto";

import type { HashService } from "../../ports/hash-service.js";

export class CryptoHashService implements HashService {
  async sha256(input: Uint8Array): Promise<string> {
    return createHash("sha256").update(input).digest("hex");
  }
}
