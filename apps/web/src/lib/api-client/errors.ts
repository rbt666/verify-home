import {
  ApiErrorCode,
  apiErrorResponseSchema,
  type ApiErrorDetail
} from "@verify-home/shared";
import { translate } from "../locale";

/**
 * 统一的 API 错误对象。前端所有对后端错误的展示与判断都基于它，
 * 保证 code 一定是 shared 里定义的稳定错误码。
 */
export interface ApiErrorInit {
  code: ApiErrorCode;
  message: string;
  status: number;
  details?: readonly ApiErrorDetail[];
  requestId?: string;
}

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly details?: readonly ApiErrorDetail[];
  readonly requestId?: string;

  constructor(init: ApiErrorInit) {
    super(init.message);
    this.name = "ApiError";
    this.code = init.code;
    this.status = init.status;
    if (init.details !== undefined) {
      this.details = init.details;
    }
    if (init.requestId !== undefined) {
      this.requestId = init.requestId;
    }
  }
}

export interface ParseApiErrorInput {
  status: number;
  body: unknown;
  /** 兜底 requestId：当响应体不含结构化错误时，用请求侧或响应头的 requestId。 */
  requestId?: string;
}

// 响应体不符合结构化错误格式时，按 HTTP 状态码兜底到一个稳定错误码。
const STATUS_FALLBACK_CODE: Readonly<Record<number, ApiErrorCode>> = {
  400: ApiErrorCode.ValidationError,
  401: ApiErrorCode.Unauthorized,
  403: ApiErrorCode.Forbidden,
  413: ApiErrorCode.PayloadTooLarge,
  415: ApiErrorCode.UnsupportedMediaType
};

/**
 * 统一错误解析：优先用 shared 的 apiErrorResponseSchema 解析
 * `{ error: { code, message, details, requestId } }`，失败则按状态码兜底。
 */
export function parseApiError(input: ParseApiErrorInput): ApiError {
  const parsed = apiErrorResponseSchema.safeParse(input.body);
  if (parsed.success) {
    const { error } = parsed.data;
    const requestId = error.requestId ?? input.requestId;
    return new ApiError({
      code: error.code,
      message: error.message,
      status: input.status,
      ...(error.details ? { details: error.details } : {}),
      ...(requestId ? { requestId } : {})
    });
  }

  const code = STATUS_FALLBACK_CODE[input.status] ?? ApiErrorCode.InternalError;
  return new ApiError({
    code,
    message: translate(`请求失败 (HTTP ${input.status})`, `Request failed (HTTP ${input.status})`),
    status: input.status,
    ...(input.requestId ? { requestId: input.requestId } : {})
  });
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

function hasCode(error: unknown, code: ApiErrorCode): boolean {
  return isApiError(error) && error.code === code;
}

export const isUnauthorizedError = (error: unknown): boolean =>
  hasCode(error, ApiErrorCode.Unauthorized);
export const isForbiddenError = (error: unknown): boolean =>
  hasCode(error, ApiErrorCode.Forbidden);
export const isTokenExpiredError = (error: unknown): boolean =>
  hasCode(error, ApiErrorCode.TokenExpired);
export const isShareLinkExpiredError = (error: unknown): boolean =>
  hasCode(error, ApiErrorCode.ShareLinkExpired);

/**
 * 把任意异常归一化为可展示的结构，供 ErrorState 等组件使用，
 * 避免各组件各自散落 error 解读逻辑。
 */
export interface DisplayError {
  message: string;
  code?: ApiErrorCode;
  requestId?: string;
  details?: readonly ApiErrorDetail[];
}

export function toDisplayError(error: unknown): DisplayError {
  if (isApiError(error)) {
    return {
      message: error.message,
      code: error.code,
      ...(error.requestId ? { requestId: error.requestId } : {}),
      ...(error.details ? { details: error.details } : {})
    };
  }
  if (error instanceof Error && error.message) {
    return { message: error.message };
  }
  if (typeof error === "string" && error.length > 0) {
    return { message: error };
  }
  return { message: translate("未知错误", "Unknown error") };
}
