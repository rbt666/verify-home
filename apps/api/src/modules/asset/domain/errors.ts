export const AssetErrorCode = {
  ValidationError: "VALIDATION_ERROR",
  PayloadTooLarge: "PAYLOAD_TOO_LARGE",
  UnsupportedMediaType: "UNSUPPORTED_MEDIA_TYPE",
  StorageUploadFailed: "STORAGE_UPLOAD_FAILED",
  AssetNotFound: "ASSET_NOT_FOUND"
} as const;

export type AssetErrorCode = (typeof AssetErrorCode)[keyof typeof AssetErrorCode];

export interface AssetErrorDetail {
  field?: string;
  message: string;
  code?: string;
}

export class AssetError extends Error {
  readonly code: AssetErrorCode;
  readonly details: AssetErrorDetail[];

  constructor(
    code: AssetErrorCode,
    message: string,
    options: { details?: AssetErrorDetail[]; cause?: unknown } = {}
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "AssetError";
    this.code = code;
    this.details = options.details ?? [];
  }
}

export class ScreenshotFileValidationError extends AssetError {
  constructor(
    code: AssetErrorCode,
    message: string,
    options: { field?: string; detailCode?: string } = {}
  ) {
    super(code, message, {
      details: [
        {
          ...(options.field !== undefined ? { field: options.field } : {}),
          message,
          ...(options.detailCode !== undefined ? { code: options.detailCode } : {})
        }
      ]
    });
    this.name = "ScreenshotFileValidationError";
  }
}

export class AssetStorageUploadFailedError extends AssetError {
  constructor(cause: unknown) {
    super(AssetErrorCode.StorageUploadFailed, "Failed to upload screenshot to object storage", {
      cause
    });
    this.name = "AssetStorageUploadFailedError";
  }
}

export class AssetNotFoundError extends AssetError {
  constructor(assetId: string) {
    super(AssetErrorCode.AssetNotFound, "Screenshot asset was not found", {
      details: [
        {
          field: "assetId",
          message: `Asset ${assetId} was not found`,
          code: "not_found"
        }
      ]
    });
    this.name = "AssetNotFoundError";
  }
}
