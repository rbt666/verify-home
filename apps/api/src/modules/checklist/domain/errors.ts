export const ChecklistErrorCode = {
  ValidationError: "CHECKLIST_VALIDATION_ERROR",
  NotFound: "CHECKLIST_NOT_FOUND",
  ItemNotFound: "CHECKLIST_ITEM_NOT_FOUND",
  ScreenshotNotFound: "CHECKLIST_SCREENSHOT_NOT_FOUND",
  VersionConflict: "CHECKLIST_VERSION_CONFLICT",
  IdempotencyConflict: "IDEMPOTENCY_CONFLICT",
  IdempotencyInProgress: "IDEMPOTENCY_IN_PROGRESS"
} as const;

export type ChecklistErrorCode =
  (typeof ChecklistErrorCode)[keyof typeof ChecklistErrorCode];

export interface ChecklistErrorDetail {
  readonly field?: string;
  readonly message: string;
  readonly [key: string]: unknown;
}

export class ChecklistError extends Error {
  public readonly code: ChecklistErrorCode;
  public readonly details: readonly ChecklistErrorDetail[];

  public constructor(
    code: ChecklistErrorCode,
    message: string,
    details: readonly ChecklistErrorDetail[] = []
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.details = details;
  }
}

export class ChecklistValidationError extends ChecklistError {
  public constructor(message: string, details: readonly ChecklistErrorDetail[] = []) {
    super(ChecklistErrorCode.ValidationError, message, details);
  }
}

export class ChecklistNotFoundError extends ChecklistError {
  public constructor(slug: string) {
    super(ChecklistErrorCode.NotFound, `Checklist ${slug} was not found.`, [
      { field: "slug", message: "Checklist was not found.", slug }
    ]);
  }
}

export class ChecklistItemNotFoundError extends ChecklistError {
  public constructor(itemId: string) {
    super(ChecklistErrorCode.ItemNotFound, `Checklist item ${itemId} was not found.`, [
      { field: "itemId", message: "Checklist item was not found.", itemId }
    ]);
  }
}

export class ChecklistScreenshotNotFoundError extends ChecklistError {
  public constructor(assetId: string) {
    super(
      ChecklistErrorCode.ScreenshotNotFound,
      `Checklist screenshot ${assetId} was not found.`,
      [{ field: "assetId", message: "Checklist screenshot was not found.", assetId }]
    );
  }
}

/**
 * 记录框是防抖提交的，网络乱序会让旧内容盖掉新内容。
 * 冲突时把服务端当前值一并回吐，前端据此刷新并提示，而不是静默覆盖。
 */
export class ChecklistVersionConflictError extends ChecklistError {
  public constructor(
    itemId: string,
    public readonly currentVersion: number
  ) {
    super(
      ChecklistErrorCode.VersionConflict,
      "Checklist item result was modified by someone else.",
      [
        {
          field: "version",
          message: "Result version is stale.",
          itemId,
          currentVersion
        }
      ]
    );
  }
}

export class ChecklistIdempotencyConflictError extends ChecklistError {
  public constructor(key: string) {
    super(
      ChecklistErrorCode.IdempotencyConflict,
      "Idempotency key was already used with a different payload.",
      [{ field: "Idempotency-Key", message: "Payload does not match.", key }]
    );
  }
}

export class ChecklistIdempotencyInProgressError extends ChecklistError {
  public constructor(key: string) {
    super(
      ChecklistErrorCode.IdempotencyInProgress,
      "A checklist push with this idempotency key is still in progress.",
      [{ field: "Idempotency-Key", message: "Request is in progress.", key }]
    );
  }
}
