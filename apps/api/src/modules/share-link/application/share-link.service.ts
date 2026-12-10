import type { ShareLink } from "../domain/entities.js";
import { ShareLinkRunNotFoundError, ShareTokenInvalidError } from "../domain/errors.js";
import {
  ShareExpirationPolicy,
  ShareLinkUrlPolicy,
  ShareTokenPolicy
} from "../domain/policies.js";
import type { ProjectPermissionPort } from "../ports/external-services.js";
import type {
  Clock,
  PreviewRunReadPort,
  RandomTokenGenerator,
  ShareLinkRepository,
  TokenHasher
} from "../ports/repositories.js";

export interface ShareLinkActor {
  readonly userId: string;
}

export interface CreateShareLinkInput {
  readonly expiresInHours?: number;
}

export interface CreatedShareLink {
  readonly shareLink: ShareLink;
  readonly token: string;
  readonly url: string;
}

export interface ResolvedShareLinkAuthorization {
  readonly shareLinkId: string;
  readonly projectId: string;
  readonly runId: string;
  readonly readonly: true;
}

export interface ResolvedShareLink {
  readonly shareLink: ShareLink;
  readonly authorization: ResolvedShareLinkAuthorization;
}

export interface ShareLinkServiceDependencies {
  readonly shareLinks: ShareLinkRepository;
  readonly previewRuns: PreviewRunReadPort;
  readonly permissions: ProjectPermissionPort;
  readonly tokenHasher: TokenHasher;
  readonly randomTokenGenerator: RandomTokenGenerator;
  readonly clock: Clock;
  readonly shareBaseUrl: string;
}

export class ShareLinkService {
  private readonly shareLinks: ShareLinkRepository;
  private readonly previewRuns: PreviewRunReadPort;
  private readonly permissions: ProjectPermissionPort;
  private readonly tokenHasher: TokenHasher;
  private readonly randomTokenGenerator: RandomTokenGenerator;
  private readonly clock: Clock;
  private readonly shareBaseUrl: string;

  public constructor(dependencies: ShareLinkServiceDependencies) {
    this.shareLinks = dependencies.shareLinks;
    this.previewRuns = dependencies.previewRuns;
    this.permissions = dependencies.permissions;
    this.tokenHasher = dependencies.tokenHasher;
    this.randomTokenGenerator = dependencies.randomTokenGenerator;
    this.clock = dependencies.clock;
    this.shareBaseUrl = dependencies.shareBaseUrl;
  }

  public async createShareLink(
    runId: string,
    actor: ShareLinkActor,
    input: CreateShareLinkInput = {}
  ): Promise<CreatedShareLink> {
    const target = await this.previewRuns.getRunForShare(runId);
    if (target === null) {
      throw new ShareLinkRunNotFoundError(runId);
    }

    await this.permissions.assertCanViewProject(actor.userId, target.projectId);

    const now = this.clock.now();
    const expirationInput: {
      now: Date;
      expiresInHours?: number;
    } = {
      now
    };
    if (input.expiresInHours !== undefined) {
      expirationInput.expiresInHours = input.expiresInHours;
    }
    const expiresAt = ShareExpirationPolicy.resolveExpiresAt(expirationInput);
    const token = ShareTokenPolicy.format(
      await this.randomTokenGenerator.generateSecret(32)
    );
    const tokenHash = await this.tokenHasher.hash(token);
    const shareLink = await this.shareLinks.create({
      id: await this.shareLinks.nextShareLinkId(),
      projectId: target.projectId,
      runId: target.id,
      tokenHash,
      createdByUserId: actor.userId,
      expiresAt,
      createdAt: now
    });

    return {
      shareLink,
      token,
      url: ShareLinkUrlPolicy.build({
        baseUrl: this.shareBaseUrl,
        token
      })
    };
  }

  public async resolveShareToken(token: string): Promise<ResolvedShareLink> {
    const normalizedToken = ShareTokenPolicy.normalize(token);
    const tokenHash = await this.tokenHasher.hash(normalizedToken);
    const link = await this.shareLinks.findByTokenHash(tokenHash);

    if (link === null) {
      throw new ShareTokenInvalidError();
    }

    ShareExpirationPolicy.assertActive(link, this.clock.now());

    const updatedLink =
      (await this.shareLinks.markLastUsedAt(link.id, this.clock.now())) ?? link;

    return {
      shareLink: updatedLink,
      authorization: {
        shareLinkId: updatedLink.id,
        projectId: updatedLink.projectId,
        runId: updatedLink.runId,
        readonly: true
      }
    };
  }
}
