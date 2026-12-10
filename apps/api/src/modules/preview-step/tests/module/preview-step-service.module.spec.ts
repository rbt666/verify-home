import { describe, expect, it } from "vitest";

import { PreviewStepService } from "../../application/services/preview-step-service.js";
import { StepSequenceError, StepScreenshotError } from "../../domain/errors.js";
import { buildPreviewStepCreateInput, defaultRunId } from "../builders.js";
import { FakePreviewStepRepository } from "../fakes/fake-preview-step-repository.js";

describe("PreviewStepService", () => {
  it("creates a batch of steps and returns them sorted by stepIndex", async () => {
    const service = new PreviewStepService(new FakePreviewStepRepository());

    const createdSteps = await service.createSteps(defaultRunId, [
      buildPreviewStepCreateInput({
        stepIndex: 2,
        screenshotAssetId: "33333333-3333-3333-3333-333333333333",
        title: "Submit credentials"
      }),
      buildPreviewStepCreateInput({
        stepIndex: 1,
        screenshotAssetId: "22222222-2222-2222-2222-222222222222",
        title: "Open login page"
      })
    ]);

    expect(createdSteps.map((step) => step.stepIndex)).toEqual([1, 2]);
    expect(createdSteps.map((step) => step.title)).toEqual(["Open login page", "Submit credentials"]);
    expect(createdSteps.every((step) => step.id !== undefined)).toBe(true);
  });

  it("lists steps for a run sorted by stepIndex", async () => {
    const repository = new FakePreviewStepRepository();
    const service = new PreviewStepService(repository);

    await service.createSteps(defaultRunId, [
      buildPreviewStepCreateInput({
        stepIndex: 1,
        screenshotAssetId: "22222222-2222-2222-2222-222222222222",
        title: "Open login page"
      }),
      buildPreviewStepCreateInput({
        stepIndex: 2,
        screenshotAssetId: "33333333-3333-3333-3333-333333333333",
        title: "Submit credentials"
      })
    ]);

    const listedSteps = await service.listSteps(defaultRunId);

    expect(listedSteps.map((step) => step.stepIndex)).toEqual([1, 2]);
    expect(listedSteps.map((step) => step.screenshotAssetId)).toEqual([
      "22222222-2222-2222-2222-222222222222",
      "33333333-3333-3333-3333-333333333333"
    ]);
  });

  it("rejects duplicate stepIndex values before writing to the repository", async () => {
    const service = new PreviewStepService(new FakePreviewStepRepository());

    await expect(
      service.createSteps(defaultRunId, [
        buildPreviewStepCreateInput({
          stepIndex: 1
        }),
        buildPreviewStepCreateInput({
          stepIndex: 1,
          screenshotAssetId: "33333333-3333-3333-3333-333333333333"
        })
      ])
    ).rejects.toMatchObject({
      code: "PREVIEW_STEP_INDEX_DUPLICATE"
    } satisfies Partial<StepSequenceError>);
  });

  it("rejects missing screenshotAssetId before writing to the repository", async () => {
    const service = new PreviewStepService(new FakePreviewStepRepository());

    await expect(
      service.createSteps(defaultRunId, [
        buildPreviewStepCreateInput({
          stepIndex: 1,
          screenshotAssetId: ""
        })
      ])
    ).rejects.toMatchObject({
      code: "PREVIEW_STEP_SCREENSHOT_REQUIRED"
    } satisfies Partial<StepScreenshotError>);
  });
});
