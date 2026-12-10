import { randomBytes } from "node:crypto";

import { InvalidApiTokenFormatError } from "./errors.js";

export const API_TOKEN_PREFIX_MARKER = "vhat";
export const API_TOKEN_PREFIX_RANDOM_BYTES = 6;
export const API_TOKEN_SECRET_BYTES = 32;
export const API_TOKEN_PREFIX_LENGTH = API_TOKEN_PREFIX_MARKER.length + 1 + API_TOKEN_PREFIX_RANDOM_BYTES * 2;
export const API_TOKEN_SECRET_LENGTH = 43;

const API_TOKEN_PATTERN = new RegExp(
  `^(${API_TOKEN_PREFIX_MARKER}_[0-9a-f]{${API_TOKEN_PREFIX_RANDOM_BYTES * 2}})_([A-Za-z0-9_-]{${API_TOKEN_SECRET_LENGTH}})$`
);

export interface ParsedApiToken {
  readonly rawToken: string;
  readonly tokenPrefix: string;
  readonly secret: string;
}

export type ApiTokenParseResult =
  | {
      readonly success: true;
      readonly token: ParsedApiToken;
    }
  | {
      readonly success: false;
      readonly error: InvalidApiTokenFormatError;
    };

export function normalizeApiTokenCredential(credential: string): string {
  const trimmed = credential.trim();
  if (trimmed.length === 0) {
    throw new InvalidApiTokenFormatError();
  }

  const bearerMatch = /^Bearer\s+(.+)$/i.exec(trimmed);
  const token = bearerMatch?.[1]?.trim() ?? trimmed;

  if (token.length === 0 || /\s/.test(token)) {
    throw new InvalidApiTokenFormatError();
  }

  return token;
}

export function parseApiTokenCredential(credential: string): ParsedApiToken {
  return parseApiToken(normalizeApiTokenCredential(credential));
}

export function parseApiToken(rawToken: string): ParsedApiToken {
  const match = API_TOKEN_PATTERN.exec(rawToken);
  const tokenPrefix = match?.[1];
  const secret = match?.[2];

  if (tokenPrefix === undefined || secret === undefined) {
    throw new InvalidApiTokenFormatError();
  }

  return {
    rawToken,
    tokenPrefix,
    secret
  };
}

export function safeParseApiToken(rawToken: string): ApiTokenParseResult {
  try {
    return {
      success: true,
      token: parseApiToken(rawToken)
    };
  } catch (error) {
    if (error instanceof InvalidApiTokenFormatError) {
      return {
        success: false,
        error
      };
    }

    throw error;
  }
}

export function generateApiToken(): ParsedApiToken {
  const tokenPrefix = `${API_TOKEN_PREFIX_MARKER}_${randomBytes(API_TOKEN_PREFIX_RANDOM_BYTES).toString("hex")}`;
  const secret = randomBytes(API_TOKEN_SECRET_BYTES).toString("base64url");

  return parseApiToken(`${tokenPrefix}_${secret}`);
}

