export type PreviewStepErrorCode =
  | "PREVIEW_STEP_VALIDATION_FAILED"
  | "PREVIEW_STEP_SEQUENCE_EMPTY"
  | "PREVIEW_STEP_INDEX_INVALID"
  | "PREVIEW_STEP_INDEX_DUPLICATE"
  | "PREVIEW_STEP_INDEX_NOT_CONTINUOUS"
  | "PREVIEW_STEP_SCREENSHOT_REQUIRED";

export interface PreviewStepErrorDetail {
  readonly field?: string;
  readonly message: string;
  readonly stepIndex?: number;
  readonly expectedStepIndex?: number;
  readonly actualStepIndex?: number;
}

export class PreviewStepDomainError extends Error {
  public readonly name: string = "PreviewStepDomainError";

  public constructor(
    public readonly code: PreviewStepErrorCode,
    message: string,
    public readonly details: readonly PreviewStepErrorDetail[] = []
  ) {
    super(message);
  }
}

export class StepSequenceError extends PreviewStepDomainError {
  public readonly name = "StepSequenceError";
}

export class StepScreenshotError extends PreviewStepDomainError {
  public readonly name = "StepScreenshotError";
}
