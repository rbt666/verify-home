import {
  extensionFromContentType,
  normalizeSafeObjectExtension
} from "./content-type.js";

export class InvalidStorageKeyInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidStorageKeyInputError";
  }
}

export interface BuildStepAssetStorageKeyInput {
  projectId: string;
  runId: string;
  stepIndex: number;
  assetId: string;
  extension: string;
}

export interface BuildStepAssetStorageKeyFromContentTypeInput {
  projectId: string;
  runId: string;
  stepIndex: number;
  assetId: string;
  contentType: string;
}

export interface BuildStepAssetThumbnailStorageKeyInput {
  projectId: string;
  runId: string;
  stepIndex: number;
  assetId: string;
}

export function buildStepAssetStorageKey(
  input: BuildStepAssetStorageKeyInput
): string {
  const extension = normalizeSafeObjectExtension(input.extension);

  return [
    "projects",
    encodeStorageKeySegment(input.projectId, "projectId"),
    "runs",
    encodeStorageKeySegment(input.runId, "runId"),
    "steps",
    formatStepIndex(input.stepIndex),
    `${encodeStorageKeySegment(input.assetId, "assetId")}.${extension}`
  ].join("/");
}

export function buildStepAssetStorageKeyFromContentType(
  input: BuildStepAssetStorageKeyFromContentTypeInput
): string {
  return buildStepAssetStorageKey({
    projectId: input.projectId,
    runId: input.runId,
    stepIndex: input.stepIndex,
    assetId: input.assetId,
    extension: extensionFromContentType(input.contentType)
  });
}

export function buildStepAssetThumbnailStorageKey(
  input: BuildStepAssetThumbnailStorageKeyInput
): string {
  return [
    "projects",
    encodeStorageKeySegment(input.projectId, "projectId"),
    "runs",
    encodeStorageKeySegment(input.runId, "runId"),
    "steps",
    formatStepIndex(input.stepIndex),
    `${encodeStorageKeySegment(input.assetId, "assetId")}_thumb.webp`
  ].join("/");
}

export interface BuildChecklistAssetStorageKeyInput {
  projectId: string;
  checklistItemResultId: string;
  assetId: string;
  extension: string;
}

export interface BuildChecklistAssetStorageKeyFromContentTypeInput {
  projectId: string;
  checklistItemResultId: string;
  assetId: string;
  contentType: string;
}

export interface BuildChecklistAssetThumbnailStorageKeyInput {
  projectId: string;
  checklistItemResultId: string;
  assetId: string;
}

/**
 * 验收截图挂在检查项结果下，与 PreviewRun 的 run/step 路径完全分开，
 * 便于按归属批量清理，也避免两类资产混在同一前缀里。
 */
export function buildChecklistAssetStorageKey(
  input: BuildChecklistAssetStorageKeyInput
): string {
  const extension = normalizeSafeObjectExtension(input.extension);

  return [
    "projects",
    encodeStorageKeySegment(input.projectId, "projectId"),
    "checklist-results",
    encodeStorageKeySegment(input.checklistItemResultId, "checklistItemResultId"),
    `${encodeStorageKeySegment(input.assetId, "assetId")}.${extension}`
  ].join("/");
}

export function buildChecklistAssetStorageKeyFromContentType(
  input: BuildChecklistAssetStorageKeyFromContentTypeInput
): string {
  return buildChecklistAssetStorageKey({
    projectId: input.projectId,
    checklistItemResultId: input.checklistItemResultId,
    assetId: input.assetId,
    extension: extensionFromContentType(input.contentType)
  });
}

export function buildChecklistAssetThumbnailStorageKey(
  input: BuildChecklistAssetThumbnailStorageKeyInput
): string {
  return [
    "projects",
    encodeStorageKeySegment(input.projectId, "projectId"),
    "checklist-results",
    encodeStorageKeySegment(input.checklistItemResultId, "checklistItemResultId"),
    `${encodeStorageKeySegment(input.assetId, "assetId")}_thumb.webp`
  ].join("/");
}

export function encodeStorageKeySegment(value: string, fieldName = "segment"): string {
  if (typeof value !== "string") {
    throw new InvalidStorageKeyInputError(`${fieldName} must be a string`);
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new InvalidStorageKeyInputError(`${fieldName} must not be empty`);
  }

  if (/[\u0000-\u001f\u007f]/u.test(trimmed)) {
    throw new InvalidStorageKeyInputError(
      `${fieldName} must not contain control characters`
    );
  }

  return encodeURIComponent(trimmed).replace(/[!'()*]/gu, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function formatStepIndex(stepIndex: number): string {
  if (!Number.isInteger(stepIndex) || stepIndex < 0) {
    throw new InvalidStorageKeyInputError(
      "stepIndex must be a non-negative integer"
    );
  }

  return String(stepIndex);
}
