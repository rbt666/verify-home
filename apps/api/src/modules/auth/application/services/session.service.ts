import { randomBytes } from "node:crypto";

import { normalizeEmail } from "../../domain/account.js";
import { InvalidCredentialsError, TooManyLoginAttemptsError } from "../../domain/errors.js";
import type { Clock } from "../../ports/clock.js";
import type { CredentialRepository, SessionRepository } from "../../ports/repositories.js";
import type { PasswordHasher, TokenHasher } from "../../ports/security.js";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 5 * 60 * 1000;
const MAX_TRACKED_EMAILS = 10_000;

export interface IssuedSession {
  readonly token: string;
  readonly userId: string;
  readonly expiresAt: Date;
}

export interface SessionServiceDependencies {
  readonly credentials: CredentialRepository;
  readonly sessions: SessionRepository;
  readonly passwordHasher: PasswordHasher;
  readonly tokenHasher: TokenHasher;
  readonly clock: Clock;
}

export class SessionService {
  /** 单进程内的失败计数，够挡住在线猜密码；重启清零可以接受。 */
  private readonly failures = new Map<string, { count: number; resetAt: number }>();
  private decoyHash: Promise<string> | undefined;

  constructor(private readonly deps: SessionServiceDependencies) {}

  async login(emailInput: string, password: string): Promise<IssuedSession> {
    const email = normalizeEmail(emailInput);
    this.registerAttempt(email);

    const credential = await this.deps.credentials.findByEmail(email);
    // 账号不存在时也做一次等价的哈希计算，避免用响应时间探测邮箱。
    this.decoyHash ??= Promise.resolve(this.deps.passwordHasher.hash("decoy"));
    const passwordHash = credential?.passwordHash ?? (await this.decoyHash);
    const matches = await this.deps.passwordHasher.verify(password, passwordHash);
    if (credential === null || credential.passwordHash === null || !matches) {
      throw new InvalidCredentialsError();
    }

    this.failures.delete(email);
    return this.createSession(credential.userId);
  }

  async createSession(userId: string): Promise<IssuedSession> {
    const now = this.deps.clock.now();
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    await this.deps.sessions.deleteExpired(now);
    await this.deps.sessions.create({
      tokenHash: await this.deps.tokenHasher.hash(token),
      userId,
      expiresAt
    });
    return { token, userId, expiresAt };
  }

  async resolveUserId(token: string): Promise<string | undefined> {
    const session = await this.deps.sessions.findByHash(await this.deps.tokenHasher.hash(token));
    if (session === null || session.expiresAt.getTime() <= this.deps.clock.now().getTime()) {
      return undefined;
    }
    return session.userId;
  }

  async logout(token: string): Promise<void> {
    await this.deps.sessions.deleteByHash(await this.deps.tokenHasher.hash(token));
  }

  /** 在校验密码之前计数，这样并发请求也绕不过上限。 */
  private registerAttempt(email: string): void {
    const now = this.deps.clock.now().getTime();
    const current = this.failures.get(email);
    if (current === undefined || current.resetAt <= now) {
      if (this.failures.size >= MAX_TRACKED_EMAILS) {
        const oldest = this.failures.keys().next().value;
        if (oldest !== undefined) this.failures.delete(oldest);
      }
      this.failures.delete(email);
      this.failures.set(email, { count: 1, resetAt: now + FAILURE_WINDOW_MS });
      return;
    }
    if (current.count >= MAX_FAILURES) {
      throw new TooManyLoginAttemptsError();
    }
    current.count += 1;
  }
}
