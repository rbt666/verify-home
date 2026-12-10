import { beforeEach, describe, expect, it } from "vitest";

import { SESSION_TTL_MS, SessionService } from "../../application/services/session.service.js";
import { InvalidCredentialsError, TooManyLoginAttemptsError } from "../../domain/errors.js";
import type { SessionRecord } from "../../ports/repositories.js";
import { fixedNow } from "../builders.js";
import { FakeTokenHasher, FixedClock } from "../fakes.js";

describe("SessionService", () => {
  let clock: FixedClock;
  let sessions: Map<string, SessionRecord>;
  let service: SessionService;

  beforeEach(() => {
    clock = new FixedClock(fixedNow);
    sessions = new Map();
    service = new SessionService({
      clock,
      tokenHasher: new FakeTokenHasher(),
      passwordHasher: {
        hash: (password) => `hashed:${password}`,
        verify: (password, hash) => hash === `hashed:${password}`
      },
      credentials: {
        findByEmail: (email) =>
          email === "owner@example.com"
            ? { userId: "user_1", passwordHash: "hashed:secret-pass" }
            : email === "no-password@example.com"
              ? { userId: "user_2", passwordHash: null }
              : null
      },
      sessions: {
        create: (session) => void sessions.set(session.tokenHash, session),
        findByHash: (hash) => sessions.get(hash) ?? null,
        deleteByHash: (hash) => void sessions.delete(hash),
        deleteExpired: (now) => {
          for (const [hash, session] of sessions) {
            if (session.expiresAt <= now) sessions.delete(hash);
          }
        }
      }
    });
  });

  it("issues a session that resolves until logout and never stores the raw token", async () => {
    const session = await service.login(" Owner@Example.com ", "secret-pass");
    expect(await service.resolveUserId(session.token)).toBe("user_1");
    expect([...sessions.keys()]).not.toContain(session.token);

    await service.logout(session.token);
    expect(await service.resolveUserId(session.token)).toBeUndefined();
  });

  it("expires sessions", async () => {
    const session = await service.login("owner@example.com", "secret-pass");
    clock.set(new Date(fixedNow.getTime() + SESSION_TTL_MS));
    expect(await service.resolveUserId(session.token)).toBeUndefined();
  });

  it("gives the same error for a wrong password, unknown email and passwordless account", async () => {
    for (const [email, password] of [
      ["owner@example.com", "wrong"],
      ["nobody@example.com", "decoy"],
      ["no-password@example.com", "decoy"]
    ] as const) {
      await expect(service.login(email, password)).rejects.toBeInstanceOf(InvalidCredentialsError);
    }
  });

  it("throttles repeated failures, including concurrent ones, then recovers", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 15 }, () => service.login("owner@example.com", "wrong"))
    );
    const throttled = results.filter(
      (result) => result.status === "rejected" && result.reason instanceof TooManyLoginAttemptsError
    );
    expect(throttled).toHaveLength(5);
    await expect(service.login("owner@example.com", "secret-pass")).rejects.toBeInstanceOf(
      TooManyLoginAttemptsError
    );

    clock.set(new Date(fixedNow.getTime() + 6 * 60 * 1000));
    await expect(service.login("owner@example.com", "secret-pass")).resolves.toMatchObject({
      userId: "user_1"
    });
  });
});
