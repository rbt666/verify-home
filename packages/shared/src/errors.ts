import { z } from "zod";

export const ApiErrorCode = {
  Unauthorized: "UNAUTHORIZED",
  Forbidden: "FORBIDDEN",
  TokenExpired: "TOKEN_EXPIRED",
  ValidationError: "VALIDATION_ERROR",
  PayloadTooLarge: "PAYLOAD_TOO_LARGE",
  UnsupportedMediaType: "UNSUPPORTED_MEDIA_TYPE",
  NotFound: "NOT_FOUND",
  ProjectNotFound: "PROJECT_NOT_FOUND",
  RequirementNotFound: "REQUIREMENT_NOT_FOUND",
  Conflict: "CONFLICT",
  IdempotencyConflict: "IDEMPOTENCY_CONFLICT",
  StorageUploadFailed: "STORAGE_UPLOAD_FAILED",
  ShareLinkExpired: "SHARE_LINK_EXPIRED",
  RateLimited: "RATE_LIMITED",
  InternalError: "INTERNAL_ERROR"
} as const;

export type ApiErrorCode = (typeof ApiErrorCode)[keyof typeof ApiErrorCode];

export const ApiErrorCodeValues = [
  ApiErrorCode.Unauthorized,
  ApiErrorCode.Forbidden,
  ApiErrorCode.TokenExpired,
  ApiErrorCode.ValidationError,
  ApiErrorCode.PayloadTooLarge,
  ApiErrorCode.UnsupportedMediaType,
  ApiErrorCode.NotFound,
  ApiErrorCode.ProjectNotFound,
  ApiErrorCode.RequirementNotFound,
  ApiErrorCode.Conflict,
  ApiErrorCode.IdempotencyConflict,
  ApiErrorCode.StorageUploadFailed,
  ApiErrorCode.ShareLinkExpired,
  ApiErrorCode.RateLimited,
  ApiErrorCode.InternalError
] as const satisfies readonly ApiErrorCode[];

export const apiErrorDetailSchema = z
  .object({
    field: z.string().min(1).max(200).optional(),
    message: z.string().min(1).max(500),
    code: z.string().min(1).max(100).optional()
  })
  .strict();

export const apiErrorResponseSchema = z
  .object({
    error: z
      .object({
        code: z.enum(ApiErrorCodeValues),
        message: z.string().min(1).max(500),
        details: z.array(apiErrorDetailSchema).optional(),
        requestId: z.string().min(1).max(128).optional()
      })
      .strict()
  })
  .strict();

export type ApiErrorDetail = z.infer<typeof apiErrorDetailSchema>;
export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;
