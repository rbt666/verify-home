import { describe, expect, it } from "vitest";

import { StepScreenshotError } from "../../domain/errors.js";
import { StepScreenshotPolicy } from "../../domain/policies.js";
import { buildPreviewStepCreateInput } from "../builders.js";

describe("StepScreenshotPolicy", () => {
  it("accepts steps with screenshotAssetId", () => {
    expect(() =>
      StepScreenshotPolicy.assertEveryStepHasScreenshot([
        buildPreviewStepCreateInput({
          stepIndex: 1,
          screenshotAssetId: "22222222-2222-2222-2222-222222222222"
        }),
        buildPreviewStepCreateInput({
          stepIndex: 2,
          screenshotAssetId: "33333333-3333-3333-3333-333333333333"
        })
      ])
    ).not.toThrow();
  });

  it("rejects a step with a missing screenshotAssetId", () => {
    const stepWithMissingScreenshot = buildPreviewStepCreateInput({
      stepIndex: 2,
      screenshotAssetId: ""
    });

    expect(() => StepScreenshotPolicy.assertEveryStepHasScreenshot([stepWithMissingScreenshot])).toThrowError(
      StepScreenshotError
    );

    try {
      StepScreenshotPolicy.assertEveryStepHasScreenshot([stepWithMissingScreenshot]);
    } catch (error) {
      expect(error).toMatchObject({
        code: "PREVIEW_STEP_SCREENSHOT_REQUIRED",
        details: [
          {
            field: "screenshotAssetId",
            stepIndex: 2
          }
        ]
      });
    }
  });
});
