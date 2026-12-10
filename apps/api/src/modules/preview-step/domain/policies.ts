import { StepScreenshotError, StepSequenceError } from "./errors.js";

export interface StepSequenceItem {
  readonly stepIndex: number;
}

export interface StepScreenshotItem extends StepSequenceItem {
  readonly screenshotAssetId?: string | undefined;
}

export class StepSequencePolicy {
  public static sortByStepIndex<TStep extends StepSequenceItem>(steps: readonly TStep[]): TStep[] {
    return [...steps].sort((left, right) => left.stepIndex - right.stepIndex);
  }

  public static assertContinuousFromOne(steps: readonly StepSequenceItem[]): void {
    if (steps.length === 0) {
      throw new StepSequenceError("PREVIEW_STEP_SEQUENCE_EMPTY", "at least one preview step is required", [
        {
          field: "steps",
          message: "at least one preview step is required"
        }
      ]);
    }

    const sortedSteps = StepSequencePolicy.sortByStepIndex(steps);
    const seenStepIndexes = new Set<number>();

    for (const step of sortedSteps) {
      if (!Number.isInteger(step.stepIndex) || step.stepIndex < 1) {
        throw new StepSequenceError("PREVIEW_STEP_INDEX_INVALID", "stepIndex must be a positive integer", [
          {
            field: "stepIndex",
            message: "stepIndex must be a positive integer",
            actualStepIndex: step.stepIndex
          }
        ]);
      }

      if (seenStepIndexes.has(step.stepIndex)) {
        throw new StepSequenceError("PREVIEW_STEP_INDEX_DUPLICATE", "stepIndex must be unique within a run", [
          {
            field: "stepIndex",
            message: "stepIndex must be unique within a run",
            stepIndex: step.stepIndex
          }
        ]);
      }

      seenStepIndexes.add(step.stepIndex);
    }

    sortedSteps.forEach((step, index) => {
      const expectedStepIndex = index + 1;

      if (step.stepIndex !== expectedStepIndex) {
        throw new StepSequenceError("PREVIEW_STEP_INDEX_NOT_CONTINUOUS", "stepIndex must be continuous from 1", [
          {
            field: "stepIndex",
            message: "stepIndex must be continuous from 1",
            expectedStepIndex,
            actualStepIndex: step.stepIndex
          }
        ]);
      }
    });
  }
}

export class StepScreenshotPolicy {
  public static assertEveryStepHasScreenshot(steps: readonly StepScreenshotItem[]): void {
    const missingScreenshot = steps.find((step) => {
      const screenshotAssetId = step.screenshotAssetId?.trim();
      return screenshotAssetId === undefined || screenshotAssetId.length === 0;
    });

    if (missingScreenshot) {
      throw new StepScreenshotError(
        "PREVIEW_STEP_SCREENSHOT_REQUIRED",
        "screenshotAssetId is required for every preview step",
        [
          {
            field: "screenshotAssetId",
            message: "screenshotAssetId is required for every preview step",
            stepIndex: missingScreenshot.stepIndex
          }
        ]
      );
    }
  }
}
