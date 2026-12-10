import { createHash } from "node:crypto";

import {
  ReviewStatus,
  UploadStatus,
  type UploadMetadata
} from "@verify-home/shared";

import {
  IdempotencyConflictError,
  PreviewRunValidationError,
  UploadStatusTransitionError
} from "./errors.js";

export interface PreviewRunUrlInput {
  readonly baseUrl: string;
  readonly projectSlug: string;
  readonly requirementKey: string;
  readonly runId: string;
}

export interface UploadHashFile {
  readonly filename: string;
  readonly contentType: string;
  readonly body: Uint8Array | ArrayBuffer;
}

const allowedTransitions: Record<UploadStatus, ReadonlySet<UploadStatus>> = {
  [UploadStatus.Created]: new Set([
    UploadStatus.Uploading,
    UploadStatus.Processing,
    UploadStatus.Ready,
    UploadStatus.Failed,
    UploadStatus.Deleted
  ]),
  [UploadStatus.Uploading]: new Set([
    UploadStatus.Processing,
    UploadStatus.Ready,
    UploadStatus.Failed,
    UploadStatus.Deleted
  ]),
  [UploadStatus.Processing]: new Set([
    UploadStatus.Ready,
    UploadStatus.Failed,
    UploadStatus.Deleted
  ]),
  [UploadStatus.Ready]: new Set([UploadStatus.Expired, UploadStatus.Deleted]),
  [UploadStatus.Failed]: new Set([UploadStatus.Deleted]),
  [UploadStatus.Expired]: new Set([UploadStatus.Deleted]),
  [UploadStatus.Deleted]: new Set()
};

export class UploadStatusPolicy {
  public static assertCanTransition(fromStatus: UploadStatus, toStatus: UploadStatus): void {
    if (fromStatus === toStatus) {
      return;
    }

    const allowedTargets = allowedTransitions[fromStatus];
    if (!allowedTargets.has(toStatus)) {
      throw new UploadStatusTransitionError(fromStatus, toStatus);
    }
  }
}

export class ReviewStatusPolicy {
  public static defaultStatus(): ReviewStatus {
    return ReviewStatus.Pending;
  }
}

export type PreviewRunReportAccess = "visible" | "locked";

/**
 * 实现报告正文只对登录用户可见。匿名只读、分享链接、API token 一律 locked ——
 * resolveViewer 把这四种 viewer 编码成互斥的形状，只有会话用户带 userId。
 */
export class PreviewRunReportPolicy {
  public static accessFor(viewer: { readonly userId?: string }): PreviewRunReportAccess {
    return viewer.userId !== undefined ? "visible" : "locked";
  }
}

export class IdempotencyPolicy {
  public static normalizeKey(key: string | undefined): string | undefined {
    if (key === undefined) {
      return undefined;
    }

    const normalized = key.trim();
    if (normalized.length === 0) {
      return undefined;
    }

    if (normalized.length > 160) {
      throw new PreviewRunValidationError("Idempotency key is too long.", [
        {
          field: "idempotencyKey",
          message: "Idempotency key must be 160 characters or fewer."
        }
      ]);
    }

    return normalized;
  }

  public static hashUploadPayload(metadata: UploadMetadata, files: readonly UploadHashFile[]): string {
    const fileDigests = files
      .map((file) => ({
        filename: file.filename,
        contentType: file.contentType,
        sha256: sha256Hex(toBytes(file.body))
      }))
      .sort((left, right) => left.filename.localeCompare(right.filename));

    return sha256Hex(
      stableStringify({
        metadata,
        files: fileDigests
      })
    );
  }

  public static assertRequestHashMatches(
    existingHash: string | null | undefined,
    nextHash: string,
    key: string
  ): void {
    if (existingHash !== undefined && existingHash !== null && existingHash !== nextHash) {
      throw new IdempotencyConflictError(key);
    }
  }
}

export class PreviewRunUrlPolicy {
  public static build(input: PreviewRunUrlInput): string {
    const baseUrl = input.baseUrl.trim().replace(/\/+$/u, "");
    if (baseUrl.length === 0) {
      throw new PreviewRunValidationError("Preview base URL is required.", [
        {
          field: "previewBaseUrl",
          message: "Preview base URL is required."
        }
      ]);
    }

    return [
      baseUrl,
      "projects",
      encodeURIComponent(input.projectSlug),
      "requirements",
      encodeURIComponent(input.requirementKey),
      "runs",
      encodeURIComponent(input.runId)
    ].join("/");
  }
}

export function resolveDefaultPreviewRunTitle(input: {
  readonly requirementTitle: string;
  readonly environment: string;
  readonly createdAt: Date;
}): string {
  return `${input.requirementTitle} - ${input.environment} - ${input.createdAt.toISOString()}`;
}

function sha256Hex(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

function toBytes(body: Uint8Array | ArrayBuffer): Uint8Array {
  if (body instanceof ArrayBuffer) {
    return new Uint8Array(body);
  }

  return new Uint8Array(body);
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  const entries = Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`);

  return `{${entries.join(",")}}`;
}
