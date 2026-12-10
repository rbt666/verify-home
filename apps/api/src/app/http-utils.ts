import type { IncomingMessage, ServerResponse } from "node:http";

import { ApiErrorCode } from "@verify-home/shared";

import type { ApiRuntimeConfig } from "./config.js";

export class HttpError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details?: readonly Record<string, unknown>[] | undefined;

  constructor(input: {
    readonly status: number;
    readonly code: ApiErrorCode;
    readonly message: string;
    readonly details?: readonly Record<string, unknown>[];
  }) {
    super(input.message);
    this.name = "HttpError";
    this.status = input.status;
    this.code = input.code;
    this.details = input.details;
  }
}

export function applyCors(response: ServerResponse, config: ApiRuntimeConfig): void {
  response.setHeader("Access-Control-Allow-Origin", config.corsOrigin);
  response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key, X-Bootstrap-Token, X-User-Id, X-Share-Token, X-Request-Id");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  response.setHeader("Access-Control-Expose-Headers", "X-Request-Id");
}

export function sendJson(
  response: ServerResponse,
  status: number,
  body: unknown,
  requestId?: string
): void {
  if (requestId !== undefined) {
    response.setHeader("X-Request-Id", requestId);
  }
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.end(JSON.stringify(body));
}

export function sendNoContent(response: ServerResponse, requestId?: string): void {
  if (requestId !== undefined) {
    response.setHeader("X-Request-Id", requestId);
  }
  response.statusCode = 204;
  response.end();
}

export function sendError(
  response: ServerResponse,
  error: unknown,
  requestId?: string
): void {
  const normalized = normalizeError(error);
  sendJson(
    response,
    normalized.status,
    {
      error: {
        code: normalized.code,
        message: normalized.message,
        ...(normalized.details !== undefined ? { details: normalized.details } : {}),
        ...(requestId !== undefined ? { requestId } : {})
      }
    },
    requestId
  );
}

export async function readJsonBody(request: IncomingMessage, maxBytes = 1024 * 1024): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > maxBytes) {
      throw new HttpError({
        status: 413,
        code: ApiErrorCode.PayloadTooLarge,
        message: "Request body is too large"
      });
    }
    chunks.push(buffer);
  }

  if (chunks.length === 0) {
    return {};
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: "Request body must be valid JSON"
    });
  }
}

export function requestIdFrom(request: IncomingMessage): string | undefined {
  const value = request.headers["x-request-id"];
  return Array.isArray(value) ? value[0] : value;
}

export function getBearerToken(request: IncomingMessage): string | undefined {
  const authorization = request.headers.authorization;
  if (authorization === undefined) {
    return undefined;
  }
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  return match?.[1]?.trim();
}

export function getHeader(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

function normalizeError(error: unknown): {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly message: string;
  readonly details?: readonly Record<string, unknown>[];
} {
  if (error instanceof HttpError) {
    return {
      status: error.status,
      code: error.code,
      message: error.message,
      ...(error.details !== undefined ? { details: error.details } : {})
    };
  }

  const domain = readDomainError(error);
  if (domain !== undefined) {
    return domain;
  }

  return {
    status: 500,
    code: ApiErrorCode.InternalError,
    message: error instanceof Error ? error.message : "Internal server error"
  };
}

function readDomainError(error: unknown):
  | {
      readonly status: number;
      readonly code: ApiErrorCode;
      readonly message: string;
      readonly details?: readonly Record<string, unknown>[];
    }
  | undefined {
  if (error === null || typeof error !== "object") {
    return undefined;
  }

  const candidate = error as {
    code?: unknown;
    apiErrorCode?: unknown;
    details?: unknown;
    message?: unknown;
  };
  // checklist 用 `code`，preview-run / share-link / audit / review 用 `apiErrorCode`。
  // 只读前者的话，后四个模块的领域错误会全部掉进 500 分支。
  const rawCodeCandidate = candidate.code ?? candidate.apiErrorCode;
  const rawCode = typeof rawCodeCandidate === "string" ? rawCodeCandidate : undefined;
  const message = typeof candidate.message === "string" ? candidate.message : "Request failed";
  const details = Array.isArray(candidate.details)
    ? (candidate.details as readonly Record<string, unknown>[])
    : undefined;

  switch (rawCode) {
    case "UNAUTHENTICATED":
    case "UNAUTHORIZED":
    case "INVALID_API_TOKEN":
    case "INVALID_API_TOKEN_FORMAT":
      return { status: 401, code: ApiErrorCode.Unauthorized, message, ...(details ? { details } : {}) };
    case "API_TOKEN_EXPIRED":
    case "TOKEN_EXPIRED":
      return { status: 401, code: ApiErrorCode.TokenExpired, message, ...(details ? { details } : {}) };
    case "FORBIDDEN":
    case "PROJECT_PERMISSION_DENIED":
    case "PREVIEW_RUN_FORBIDDEN":
      return { status: 403, code: ApiErrorCode.Forbidden, message, ...(details ? { details } : {}) };
    case "PROJECT_NOT_FOUND":
      return { status: 404, code: ApiErrorCode.ProjectNotFound, message, ...(details ? { details } : {}) };
    case "REQUIREMENT_NOT_FOUND":
      return { status: 404, code: ApiErrorCode.RequirementNotFound, message, ...(details ? { details } : {}) };
    case "CHECKLIST_NOT_FOUND":
    case "CHECKLIST_ITEM_NOT_FOUND":
    case "CHECKLIST_SCREENSHOT_NOT_FOUND":
      return { status: 404, code: ApiErrorCode.NotFound, message, ...(details ? { details } : {}) };
    case "CHECKLIST_VERSION_CONFLICT":
      return { status: 409, code: ApiErrorCode.Conflict, message, ...(details ? { details } : {}) };
    case "SHARE_LINK_EXPIRED":
      return { status: 401, code: ApiErrorCode.ShareLinkExpired, message, ...(details ? { details } : {}) };
    case "SHARE_TOKEN_INVALID":
      return { status: 403, code: ApiErrorCode.Forbidden, message, ...(details ? { details } : {}) };
    case "RATE_LIMITED":
      return { status: 429, code: ApiErrorCode.RateLimited, message, ...(details ? { details } : {}) };
    case "IDEMPOTENCY_CONFLICT":
    case "IDEMPOTENCY_IN_PROGRESS":
      return { status: 409, code: ApiErrorCode.IdempotencyConflict, message, ...(details ? { details } : {}) };
    case "UNSUPPORTED_MEDIA_TYPE":
      return { status: 415, code: ApiErrorCode.UnsupportedMediaType, message, ...(details ? { details } : {}) };
    case "PAYLOAD_TOO_LARGE":
      return { status: 413, code: ApiErrorCode.PayloadTooLarge, message, ...(details ? { details } : {}) };
    default:
      if (rawCode !== undefined && /VALIDATION|INVALID/u.test(rawCode)) {
        return { status: 400, code: ApiErrorCode.ValidationError, message, ...(details ? { details } : {}) };
      }
      return undefined;
  }
}
