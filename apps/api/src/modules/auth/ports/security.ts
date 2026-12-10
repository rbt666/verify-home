import type { MaybePromise } from "./common.js";

export interface TokenHasher {
  hash(rawToken: string): MaybePromise<string>;
  verify(rawToken: string, tokenHash: string): MaybePromise<boolean>;
}

export interface PasswordHasher {
  hash(password: string): MaybePromise<string>;
  verify(password: string, passwordHash: string): MaybePromise<boolean>;
}
