import { parseApiTokenCredential } from "../../domain/api-token.js";
import { InvalidApiTokenError, UnauthenticatedError } from "../../domain/errors.js";
import { assertApiTokenActive, assertApiTokenScopes } from "../../domain/policies.js";
import type { ApiTokenScope } from "../../domain/scopes.js";
import type { Clock } from "../../ports/clock.js";
import type { ApiTokenRecord, ApiTokenRepository, UserRecord, UserRepository } from "../../ports/repositories.js";
import type { TokenHasher } from "../../ports/security.js";

export interface VerifyApiTokenOptions {
  readonly requiredScopes?: readonly ApiTokenScope[];
}

export interface AuthenticatedApiToken {
  readonly actorType: "api_token";
  readonly id: string;
  readonly projectId: string;
  readonly name: string;
  readonly tokenPrefix: string;
  readonly scopes: readonly string[];
  readonly expiresAt: Date | null;
  readonly authenticatedAt: Date;
}

export interface UserSession {
  readonly userId?: string | null;
}

export interface CurrentUser {
  readonly actorType: "user";
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
}

export interface AuthServiceDependencies {
  readonly userRepository: UserRepository;
  readonly apiTokenRepository: ApiTokenRepository;
  readonly tokenHasher: TokenHasher;
  readonly clock: Clock;
}

export class AuthService {
  private readonly userRepository: UserRepository;
  private readonly apiTokenRepository: ApiTokenRepository;
  private readonly tokenHasher: TokenHasher;
  private readonly clock: Clock;

  constructor(dependencies: AuthServiceDependencies) {
    this.userRepository = dependencies.userRepository;
    this.apiTokenRepository = dependencies.apiTokenRepository;
    this.tokenHasher = dependencies.tokenHasher;
    this.clock = dependencies.clock;
  }

  async verifyApiToken(credential: string, options: VerifyApiTokenOptions = {}): Promise<AuthenticatedApiToken> {
    const parsedToken = parseApiTokenCredential(credential);
    const tokenHash = await this.tokenHasher.hash(parsedToken.rawToken);
    const tokenRecord = await this.apiTokenRepository.findByHash(tokenHash);

    if (tokenRecord === null) {
      throw new InvalidApiTokenError();
    }

    const hashMatches = await this.tokenHasher.verify(parsedToken.rawToken, tokenRecord.tokenHash);
    if (!hashMatches || tokenRecord.tokenPrefix !== parsedToken.tokenPrefix) {
      throw new InvalidApiTokenError();
    }

    const now = this.clock.now();
    assertApiTokenActive(tokenRecord, now);
    assertApiTokenScopes(tokenRecord.scopes, options.requiredScopes ?? []);

    await this.apiTokenRepository.markLastUsedAt(tokenRecord.id, now);

    return this.toAuthenticatedApiToken(tokenRecord, now);
  }

  async getCurrentUser(session: UserSession | null | undefined): Promise<CurrentUser> {
    const userId = session?.userId?.trim();
    if (userId === undefined || userId.length === 0) {
      throw new UnauthenticatedError();
    }

    const user = await this.userRepository.findById(userId);
    if (user === null) {
      throw new UnauthenticatedError();
    }

    return this.toCurrentUser(user);
  }

  private toAuthenticatedApiToken(tokenRecord: ApiTokenRecord, authenticatedAt: Date): AuthenticatedApiToken {
    return {
      actorType: "api_token",
      id: tokenRecord.id,
      projectId: tokenRecord.projectId,
      name: tokenRecord.name,
      tokenPrefix: tokenRecord.tokenPrefix,
      scopes: [...tokenRecord.scopes],
      expiresAt: cloneDateOrNull(tokenRecord.expiresAt),
      authenticatedAt: new Date(authenticatedAt)
    };
  }

  private toCurrentUser(user: UserRecord): CurrentUser {
    return {
      actorType: "user",
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl
    };
  }
}

function cloneDateOrNull(value: Date | null): Date | null {
  return value === null ? null : new Date(value);
}

