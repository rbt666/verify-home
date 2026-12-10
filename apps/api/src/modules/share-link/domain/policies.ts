import type { ShareLink } from "./entities.js";
import {
  ShareLinkExpiredError,
  ShareLinkValidationError,
  ShareTokenInvalidError
} from "./errors.js";

export const SHARE_LINK_LIMITS = {
  defaultExpiresInHours: 72,
  maxExpiresInHours: 24 * 30,
  tokenPrefix: "vh_share_",
  tokenMaxLength: 256
} as const;

export class ShareTokenPolicy {
  public static format(secret: string): string {
    const normalizedSecret = secret.trim();
    if (normalizedSecret.length < 16) {
      throw new ShareLinkValidationError("Share token secret is too short.", [
        {
          field: "tokenSecret",
          message: "Share token secret is too short."
        }
      ]);
    }

    return `${SHARE_LINK_LIMITS.tokenPrefix}${normalizedSecret}`;
  }

  public static normalize(token: string): string {
    const normalized = token.trim();
    if (
      normalized.length === 0 ||
      normalized.length > SHARE_LINK_LIMITS.tokenMaxLength ||
      !normalized.startsWith(SHARE_LINK_LIMITS.tokenPrefix)
    ) {
      throw new ShareTokenInvalidError();
    }

    return normalized;
  }
}

export class ShareExpirationPolicy {
  public static resolveExpiresAt(input: {
    readonly now: Date;
    readonly expiresInHours?: number;
  }): Date {
    const expiresInHours = input.expiresInHours ?? SHARE_LINK_LIMITS.defaultExpiresInHours;

    if (!Number.isInteger(expiresInHours) || expiresInHours < 1) {
      throw new ShareLinkValidationError("Share link expiration must be a positive hour count.", [
        {
          field: "expiresInHours",
          message: "Share link expiration must be a positive hour count."
        }
      ]);
    }

    if (expiresInHours > SHARE_LINK_LIMITS.maxExpiresInHours) {
      throw new ShareLinkValidationError("Share link expiration is too long.", [
        {
          field: "expiresInHours",
          message: `Share link expiration must be ${SHARE_LINK_LIMITS.maxExpiresInHours} hours or fewer.`
        }
      ]);
    }

    return new Date(input.now.getTime() + expiresInHours * 60 * 60 * 1000);
  }

  public static assertActive(link: ShareLink, now: Date): void {
    if (link.revokedAt !== undefined) {
      throw new ShareTokenInvalidError();
    }

    if (link.expiresAt !== undefined && link.expiresAt <= now) {
      throw new ShareLinkExpiredError();
    }
  }
}

export class ShareLinkUrlPolicy {
  public static build(input: { readonly baseUrl: string; readonly token: string }): string {
    const baseUrl = input.baseUrl.trim().replace(/\/+$/u, "");
    if (baseUrl.length === 0) {
      throw new ShareLinkValidationError("Share base URL is required.", [
        {
          field: "shareBaseUrl",
          message: "Share base URL is required."
        }
      ]);
    }

    return `${baseUrl}/share/${encodeURIComponent(input.token)}`;
  }
}
