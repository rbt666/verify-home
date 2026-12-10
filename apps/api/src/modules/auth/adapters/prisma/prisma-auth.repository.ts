import type {
  ApiTokenRecord,
  ApiTokenRepository,
  CreateApiTokenRepositoryInput,
  UserRecord,
  UserRepository
} from "../../ports/repositories.js";

interface PrismaApiTokenRow {
  readonly id: string;
  readonly projectId: string;
  readonly name: string;
  readonly tokenPrefix: string;
  readonly tokenHash: string;
  readonly scopes: readonly string[];
  readonly lastUsedAt: Date | null;
  readonly expiresAt: Date | null;
  readonly revokedAt: Date | null;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
}

interface PrismaUserRow {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
}

export interface PrismaAuthClient {
  readonly apiToken: {
    findUnique(args: { readonly where: { readonly tokenHash: string } | { readonly id: string } }): Promise<PrismaApiTokenRow | null>;
    create(args: { readonly data: CreateApiTokenRepositoryInput }): Promise<PrismaApiTokenRow>;
    update(args: {
      readonly where: { readonly id: string };
      readonly data: { readonly revokedAt?: Date; readonly lastUsedAt?: Date };
    }): Promise<PrismaApiTokenRow>;
  };
  readonly user: {
    findUnique(args: {
      readonly where: { readonly id: string };
      readonly select: { readonly id: true; readonly email: true; readonly displayName: true; readonly avatarUrl: true };
    }): Promise<PrismaUserRow | null>;
  };
}

export class PrismaApiTokenRepository implements ApiTokenRepository {
  private readonly prisma: Pick<PrismaAuthClient, "apiToken">;

  constructor(prisma: Pick<PrismaAuthClient, "apiToken">) {
    this.prisma = prisma;
  }

  async create(input: CreateApiTokenRepositoryInput): Promise<ApiTokenRecord> {
    const token = await this.prisma.apiToken.create({
      data: {
        ...input,
        scopes: [...input.scopes],
        expiresAt: cloneDateOrNull(input.expiresAt),
        createdAt: new Date(input.createdAt)
      }
    });

    return mapApiToken(token);
  }

  async findByHash(tokenHash: string): Promise<ApiTokenRecord | null> {
    const token = await this.prisma.apiToken.findUnique({
      where: {
        tokenHash
      }
    });

    return token === null ? null : mapApiToken(token);
  }

  async revoke(tokenId: string, revokedAt: Date): Promise<ApiTokenRecord | null> {
    const existingToken = await this.prisma.apiToken.findUnique({
      where: {
        id: tokenId
      }
    });

    if (existingToken === null) {
      return null;
    }

    if (existingToken.revokedAt !== null) {
      return mapApiToken(existingToken);
    }

    const token = await this.prisma.apiToken.update({
      where: {
        id: tokenId
      },
      data: {
        revokedAt
      }
    });

    return mapApiToken(token);
  }

  async markLastUsedAt(tokenId: string, lastUsedAt: Date): Promise<void> {
    await this.prisma.apiToken.update({
      where: {
        id: tokenId
      },
      data: {
        lastUsedAt
      }
    });
  }
}

export class PrismaUserRepository implements UserRepository {
  private readonly prisma: Pick<PrismaAuthClient, "user">;

  constructor(prisma: Pick<PrismaAuthClient, "user">) {
    this.prisma = prisma;
  }

  async findById(userId: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true
      }
    });

    return user === null
      ? null
      : {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl
        };
  }
}

function mapApiToken(token: PrismaApiTokenRow): ApiTokenRecord {
  return {
    id: token.id,
    projectId: token.projectId,
    name: token.name,
    tokenPrefix: token.tokenPrefix,
    tokenHash: token.tokenHash,
    scopes: [...token.scopes],
    lastUsedAt: cloneDateOrNull(token.lastUsedAt),
    expiresAt: cloneDateOrNull(token.expiresAt),
    revokedAt: cloneDateOrNull(token.revokedAt),
    createdByUserId: token.createdByUserId,
    createdAt: new Date(token.createdAt)
  };
}

function cloneDateOrNull(value: Date | null): Date | null {
  return value === null ? null : new Date(value);
}

