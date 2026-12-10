import type { PrismaClient } from "@verify-home/database";

import type {
  CredentialRecord,
  CredentialRepository,
  SessionRecord,
  SessionRepository
} from "../../ports/repositories.js";

export class PrismaCredentialRepository implements CredentialRepository {
  constructor(private readonly prisma: Pick<PrismaClient, "user">) {}

  async findByEmail(email: string): Promise<CredentialRecord | null> {
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: escapeLike(email), mode: "insensitive" } },
      orderBy: { createdAt: "asc" },
      select: { id: true, passwordHash: true }
    });
    return user === null ? null : { userId: user.id, passwordHash: user.passwordHash };
  }
}

export class PrismaSessionRepository implements SessionRepository {
  constructor(private readonly prisma: Pick<PrismaClient, "userSession">) {}

  async create(session: SessionRecord): Promise<void> {
    await this.prisma.userSession.create({ data: session });
  }

  async findByHash(tokenHash: string): Promise<SessionRecord | null> {
    return this.prisma.userSession.findUnique({
      where: { tokenHash },
      select: { tokenHash: true, userId: true, expiresAt: true }
    });
  }

  async deleteByHash(tokenHash: string): Promise<void> {
    await this.prisma.userSession.deleteMany({ where: { tokenHash } });
  }

  async deleteExpired(now: Date): Promise<void> {
    await this.prisma.userSession.deleteMany({ where: { expiresAt: { lte: now } } });
  }
}

/** Prisma 的 insensitive equals 在 PostgreSQL 上编译成 ILIKE，需要转义通配符。 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/gu, "\\$&");
}
