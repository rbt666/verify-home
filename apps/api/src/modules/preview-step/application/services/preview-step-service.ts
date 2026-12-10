import { assertPreviewStepRunId, PreviewStep } from "../../domain/entities.js";
import { StepScreenshotPolicy, StepSequencePolicy } from "../../domain/policies.js";
import type {
  PersistablePreviewStepInput,
  PreviewStepCreateInput,
  PreviewStepReadPort,
  PreviewStepRepository,
  PreviewStepWritePort
} from "../../ports/preview-step-repository.js";

export class PreviewStepService implements PreviewStepWritePort, PreviewStepReadPort {
  public constructor(private readonly repository: PreviewStepRepository) {}

  public async createSteps(runId: string, steps: readonly PreviewStepCreateInput[]): Promise<readonly PreviewStep[]> {
    const normalizedSteps = steps.map((step) => PreviewStep.create({ ...step, runId }));

    StepSequencePolicy.assertContinuousFromOne(normalizedSteps);
    StepScreenshotPolicy.assertEveryStepHasScreenshot(normalizedSteps);

    const sortedSteps = StepSequencePolicy.sortByStepIndex(normalizedSteps);
    const persistableSteps = sortedSteps.map(toPersistableInput);
    const createdSteps = await this.repository.createSteps(runId, persistableSteps);

    return StepSequencePolicy.sortByStepIndex(createdSteps);
  }

  public async listSteps(runId: string): Promise<readonly PreviewStep[]> {
    assertPreviewStepRunId(runId);
    return StepSequencePolicy.sortByStepIndex(await this.repository.listSteps(runId));
  }
}

function toPersistableInput(step: PreviewStep): PersistablePreviewStepInput {
  if (!step.screenshotAssetId) {
    throw new Error("screenshotAssetId must be validated before persistence.");
  }

  const input: Mutable<PersistablePreviewStepInput> = {
    stepIndex: step.stepIndex,
    screenshotAssetId: step.screenshotAssetId
  };

  assignDefined(input, "clientStepId", step.clientStepId);
  assignDefined(input, "title", step.title);
  assignDefined(input, "action", step.action);
  assignDefined(input, "description", step.description);
  assignDefined(input, "pageName", step.pageName);
  assignDefined(input, "pageUrl", step.pageUrl);
  assignDefined(input, "capturedAt", step.capturedAt ? new Date(step.capturedAt) : undefined);
  assignDefined(input, "durationMs", step.durationMs);
  assignDefined(input, "metadata", step.metadata);

  return input;
}

type Mutable<TValue> = {
  -readonly [TKey in keyof TValue]: TValue[TKey];
};

function assignDefined<TKey extends keyof PersistablePreviewStepInput>(
  target: Mutable<PersistablePreviewStepInput>,
  key: TKey,
  value: PersistablePreviewStepInput[TKey] | undefined
): void {
  if (value !== undefined) {
    target[key] = value;
  }
}
