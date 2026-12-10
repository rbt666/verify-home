import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

import type { PasswordHasher } from "../ports/security.js";

const KEY_LENGTH = 32;
const PARAMETERS = { N: 2 ** 15, r: 8, p: 1 } as const;

/** 存储格式：`scrypt$N$r$p$salt$hash`，参数随哈希保存，日后可以调高而不影响旧密码。 */
export class ScryptPasswordHasher implements PasswordHasher {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(16);
    const { N, r, p } = PARAMETERS;
    const key = await derive(password, salt, KEY_LENGTH, { N, r, p });
    return ["scrypt", N, r, p, salt.toString("base64url"), key.toString("base64url")].join("$");
  }

  async verify(password: string, passwordHash: string): Promise<boolean> {
    const [scheme, n, r, p, salt, expected] = passwordHash.split("$");
    if (scheme !== "scrypt" || salt === undefined || expected === undefined) {
      return false;
    }
    const expectedKey = Buffer.from(expected, "base64url");
    const key = await derive(password, Buffer.from(salt, "base64url"), expectedKey.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p)
    });
    return timingSafeEqual(key, expectedKey);
  }
}

function derive(
  password: string,
  salt: Buffer,
  length: number,
  options: ScryptOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, length, { ...options, maxmem: 128 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key)
    );
  });
}
