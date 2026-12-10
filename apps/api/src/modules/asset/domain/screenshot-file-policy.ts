import { extensionFromContentType, normalizeContentType } from "@verify-home/storage";

import { AssetErrorCode, ScreenshotFileValidationError } from "./errors.js";

export const DEFAULT_MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024;

export interface ScreenshotFilePolicyOptions {
  maxBytes?: number;
}

export interface ValidateScreenshotFileInput {
  contentType: string;
  body: Uint8Array;
}

export interface ValidatedScreenshotFile {
  contentType: string;
  byteSize: number;
  extension: string;
}

export class ScreenshotFilePolicy {
  private readonly maxBytes: number;

  constructor(options: ScreenshotFilePolicyOptions = {}) {
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_SCREENSHOT_BYTES;
  }

  validate(input: ValidateScreenshotFileInput): ValidatedScreenshotFile {
    const contentType = this.validateContentType(input.contentType);
    const byteSize = this.validateSize(input.body);
    const extension = extensionFromContentType(contentType);

    this.validateMagicBytes(contentType, input.body);

    return {
      contentType,
      byteSize,
      extension
    };
  }

  private validateContentType(contentType: string): string {
    const normalized = normalizeContentType(contentType);

    try {
      extensionFromContentType(normalized);
    } catch {
      throw new ScreenshotFileValidationError(
        AssetErrorCode.UnsupportedMediaType,
        "Screenshot content type is not supported",
        { field: "contentType", detailCode: "unsupported_content_type" }
      );
    }

    return normalized;
  }

  private validateSize(body: Uint8Array): number {
    const byteSize = body.byteLength;

    if (byteSize === 0) {
      throw new ScreenshotFileValidationError(
        AssetErrorCode.ValidationError,
        "Screenshot file must not be empty",
        { field: "body", detailCode: "empty_file" }
      );
    }

    if (byteSize > this.maxBytes) {
      throw new ScreenshotFileValidationError(
        AssetErrorCode.PayloadTooLarge,
        "Screenshot file exceeds the maximum allowed size",
        { field: "body", detailCode: "file_too_large" }
      );
    }

    return byteSize;
  }

  private validateMagicBytes(contentType: string, body: Uint8Array): void {
    const matches =
      contentType === "image/png"
        ? startsWithBytes(body, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        : contentType === "image/jpeg" || contentType === "image/jpg"
          ? startsWithBytes(body, [0xff, 0xd8, 0xff])
          : contentType === "image/webp"
            ? isWebp(body)
            : contentType === "image/gif"
              ? isGif(body)
              : false;

    if (!matches) {
      throw new ScreenshotFileValidationError(
        AssetErrorCode.ValidationError,
        "Screenshot file bytes do not match the declared content type",
        { field: "body", detailCode: "magic_bytes_mismatch" }
      );
    }
  }
}

function startsWithBytes(body: Uint8Array, bytes: readonly number[]): boolean {
  if (body.byteLength < bytes.length) {
    return false;
  }

  return bytes.every((byte, index) => body[index] === byte);
}

function isWebp(body: Uint8Array): boolean {
  return (
    body.byteLength >= 12 &&
    asciiAt(body, 0, 4) === "RIFF" &&
    asciiAt(body, 8, 4) === "WEBP"
  );
}

function isGif(body: Uint8Array): boolean {
  const header = asciiAt(body, 0, 6);
  return header === "GIF87a" || header === "GIF89a";
}

function asciiAt(body: Uint8Array, start: number, length: number): string {
  if (body.byteLength < start + length) {
    return "";
  }

  return String.fromCharCode(...body.subarray(start, start + length));
}
