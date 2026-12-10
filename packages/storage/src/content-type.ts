export const SAFE_CONTENT_TYPE_TO_EXTENSION = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif"
} as const;

export const SUPPORTED_SAFE_EXTENSIONS = ["gif", "jpg", "png", "webp"] as const;

export type SafeObjectExtension = (typeof SUPPORTED_SAFE_EXTENSIONS)[number];
export type SupportedContentType = keyof typeof SAFE_CONTENT_TYPE_TO_EXTENSION;

const SAFE_EXTENSION_SET = new Set<string>(SUPPORTED_SAFE_EXTENSIONS);

export class UnsupportedContentTypeError extends Error {
  constructor(contentType: string) {
    super(`Unsupported object content type: ${contentType}`);
    this.name = "UnsupportedContentTypeError";
  }
}

export class UnsafeObjectExtensionError extends Error {
  constructor(extension: string) {
    super(`Unsafe object extension: ${extension}`);
    this.name = "UnsafeObjectExtensionError";
  }
}

export function normalizeContentType(contentType: string): string {
  return contentType.split(";")[0]?.trim().toLowerCase() ?? "";
}

export function extensionFromContentType(contentType: string): SafeObjectExtension {
  const normalized = normalizeContentType(contentType);
  const extension =
    SAFE_CONTENT_TYPE_TO_EXTENSION[normalized as SupportedContentType];

  if (extension === undefined) {
    throw new UnsupportedContentTypeError(contentType);
  }

  return extension;
}

export function normalizeSafeObjectExtension(extension: string): SafeObjectExtension {
  const normalized = extension.trim().toLowerCase();

  if (!isSafeObjectExtension(normalized)) {
    throw new UnsafeObjectExtensionError(extension);
  }

  return normalized;
}

export function assertSafeObjectExtension(
  extension: string
): asserts extension is SafeObjectExtension {
  if (!isSafeObjectExtension(extension)) {
    throw new UnsafeObjectExtensionError(extension);
  }
}

export function isSafeObjectExtension(
  extension: string
): extension is SafeObjectExtension {
  return SAFE_EXTENSION_SET.has(extension);
}
