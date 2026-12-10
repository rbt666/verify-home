import { PreviewStep, type PreviewStepProps } from "../../domain/entities.js";
import { StepSequencePolicy } from "../../domain/policies.js";
import type { PersistablePreviewStepInput, PreviewStepRepository } from "../../ports/preview-step-repository.js";

export class FakePreviewStepRepository implements PreviewStepRepository {
  private readonly stepsByRunId = new Map<string, PreviewStep[]>();
  private nextId = 1;

  public constructor(private readonly baseCreatedAt = new Date("2026-07-07T00:00:00.000Z")) {}

  public async createSteps(
    runId: string,
    steps: readonly PersistablePreviewStepInput[]
  ): Promise<readonly PreviewStep[]> {
    const existingSteps = this.stepsByRunId.get(runId) ?? [];
    const existingStepIndexes = new Set(existingSteps.map((step) => step.stepIndex));

    for (const step of steps) {
      if (existingStepIndexes.has(step.stepIndex)) {
        throw new Error(`duplicate stepIndex ${step.stepIndex} for run ${runId}`);
      }

      existingStepIndexes.add(step.stepIndex);
    }

    const createdSteps = steps.map((step) => this.createPersistedStep(runId, step));
    const allSteps = StepSequencePolicy.sortByStepIndex([...existingSteps, ...createdSteps]);
    this.stepsByRunId.set(runId, allSteps);

    return createdSteps;
  }

  public async listSteps(runId: string): Promise<readonly PreviewStep[]> {
    return StepSequencePolicy.sortByStepIndex(this.stepsByRunId.get(runId) ?? []);
  }

  public clear(): void {
    this.stepsByRunId.clear();
    this.nextId = 1;
  }

  private createPersistedStep(runId: string, step: PersistablePreviewStepInput): PreviewStep {
    const idNumber = this.nextId;
    this.nextId += 1;

    const props: Mutable<PreviewStepProps> = {
      id: `preview-step-${idNumber}`,
      runId,
      stepIndex: step.stepIndex,
      screenshotAssetId: step.screenshotAssetId,
      createdAt: new Date(this.baseCreatedAt.getTime() + idNumber)
    };

    assignDefined(props, "clientStepId", step.clientStepId);
    assignDefined(props, "title", step.title);
    assignDefined(props, "action", step.action);
    assignDefined(props, "description", step.description);
    assignDefined(props, "pageName", step.pageName);
    assignDefined(props, "pageUrl", step.pageUrl);
    assignDefined(props, "capturedAt", step.capturedAt ? new Date(step.capturedAt) : undefined);
    assignDefined(props, "durationMs", step.durationMs);
    assignDefined(props, "metadata", step.metadata);

    return PreviewStep.fromPersistence(props);
  }
}

type Mutable<TValue> = {
  -readonly [TKey in keyof TValue]: TValue[TKey];
};

function assignDefined<TTarget, TKey extends keyof TTarget>(
  target: TTarget,
  key: TKey,
  value: TTarget[TKey] | undefined
): void {
  if (value !== undefined) {
    target[key] = value;
  }
}
