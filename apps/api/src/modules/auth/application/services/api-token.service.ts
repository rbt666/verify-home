import { generateApiToken } from "../../domain/api-token.js";
import { ApiTokenNotFoundError, AuthValidationError } from "../../domain/errors.js";
import { normalizeApiTokenScopes } from "../../domain/policies.js";
import type { ApiTokenScope } from "../../domain/scopes.js";
import type { Clock } from "../../ports/clock.js";
import type { ApiTokenRecord, ApiTokenRepository } from "../../ports/repositories.js";
import type { TokenHasher } from "../../ports/security.js";

export interface CreateApiTokenInput {
  readonly name: string;
  readonly scopes: readonly ApiTokenScope[];
  readonly expiresAt?: Date | null;
  readonly createdByUserId?: string | null;
}

export interface CreatedApiToken {
  readonly id: string;
  readonly projectId: string;
  readonly name: string;
  readonly token: string;
  readonly tokenPrefix: string;
  readonly scopes: readonly string[];
  readonly expiresAt: Date | null;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
}

export interface RevokedApiToken {
  readonly id: string;
  readonly projectId: string;
  readonly name: string;
  readonly tokenPrefix: string;
  readonly revokedAt: Date | null;
}

export interface ApiTokenServiceDependencies {
  readonly apiTokenRepository: ApiTokenRepository;
  readonly tokenHasher: TokenHasher;
  readonly clock: Clock;
}

export class ApiTokenService {
  private readonly apiTokenRepository: ApiTokenRepository;
  private readonly tokenHasher: TokenHasher;
  private readonly clock: Clock;

  constructor(dependencies: ApiTokenServiceDependencies) {
    this.apiTokenRepository = dependencies.apiTokenRepository;
    this.tokenHasher = dependencies.tokenHasher;
    this.clock = dependencies.clock;
  }

  async createToken(projectId: string, input: CreateApiTokenInput): Promise<CreatedApiToken> {
    const normalizedProjectId = normalizeRequiredText(projectId, "projectId");
    const name = normalizeRequiredText(input.name, "name");
    const scopes = normalizeApiTokenScopes(input.scopes);
    const now = this.clock.now();
    const expiresAt = input.expiresAt ?? null;

    if (expiresAt !== null && expiresAt.getTime() <= now.getTime()) {
      throw new AuthValidationError("expiresAt must be in the future.");
    }

    const parsedToken = generateApiToken();
    const tokenHash = await this.tokenHasher.hash(parsedToken.rawToken);
    const tokenRecord = await this.apiTokenRepository.create({
      projectId: normalizedProjectId,
      name,
      tokenPrefix: parsedToken.tokenPrefix,
      tokenHash,
      scopes,
      expiresAt: cloneDateOrNull(expiresAt),
      createdByUserId: input.createdByUserId ?? null,
      createdAt: now
    });

    return {
      ...this.toCreatedApiToken(tokenRecord),
      token: parsedToken.rawToken
    };
  }

  async revokeToken(tokenId: string): Promise<RevokedApiToken> {
    const normalizedTokenId = normalizeRequiredText(tokenId, "tokenId");
    const tokenRecord = await this.apiTokenRepository.revoke(normalizedTokenId, this.clock.now());

    if (tokenRecord === null) {
      throw new ApiTokenNotFoundError();
    }

    return {
      id: tokenRecord.id,
      projectId: tokenRecord.projectId,
      name: tokenRecord.name,
      tokenPrefix: tokenRecord.tokenPrefix,
      revokedAt: cloneDateOrNull(tokenRecord.revokedAt)
    };
  }

  private toCreatedApiToken(tokenRecord: ApiTokenRecord): Omit<CreatedApiToken, "token"> {
    return {
      id: tokenRecord.id,
      projectId: tokenRecord.projectId,
      name: tokenRecord.name,
      tokenPrefix: tokenRecord.tokenPrefix,
      scopes: [...tokenRecord.scopes],
      expiresAt: cloneDateOrNull(tokenRecord.expiresAt),
      createdByUserId: tokenRecord.createdByUserId,
      createdAt: new Date(tokenRecord.createdAt)
    };
  }
}

function normalizeRequiredText(value: string, fieldName: string): string {
  const normalized = value.trim();

  if (normalized.length === 0) {
    throw new AuthValidationError(`${fieldName} is required.`);
  }

  return normalized;
}

function cloneDateOrNull(value: Date | null): Date | null {
  return value === null ? null : new Date(value);
}

