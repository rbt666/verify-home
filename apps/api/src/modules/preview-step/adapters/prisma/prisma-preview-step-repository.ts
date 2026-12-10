import { PreviewStep, type PreviewStepProps } from "../../domain/entities.js";
import type { PreviewStepMetadataObject } from "../../domain/metadata.js";
import type { PersistablePreviewStepInput, PreviewStepRepository } from "../../ports/preview-step-repository.js";

export interface PrismaPreviewStepTransaction {
  readonly previewStep: PrismaPreviewStepDelegate;
}

export interface PrismaPreviewStepClient extends PrismaPreviewStepTransaction {
  $transaction<TResult>(operation: (tx: PrismaPreviewStepTransaction) => Promise<TResult>): Promise<TResult>;
}

export interface PrismaPreviewStepDelegate {
  create(args: { data: PrismaPreviewStepCreateData }): Promise<PrismaPreviewStepRecord>;
  findMany(args: PrismaPreviewStepFindManyArgs): Promise<PrismaPreviewStepRecord[]>;
}

export interface PrismaPreviewStepCreateData {
  runId: string;
  stepIndex: number;
  clientStepId?: string;
  title?: string;
  action?: string;
  description?: string;
  pageName?: string;
  pageUrl?: string;
  screenshotAssetId: string;
  capturedAt?: Date;
  durationMs?: number;
  metadata?: PreviewStepMetadataObject;
}

export interface PrismaPreviewStepFindManyArgs {
  readonly where: {
    readonly runId: string;
  };
  readonly orderBy: {
    readonly stepIndex: "asc";
  };
}

export interface PrismaPreviewStepRecord {
  readonly id: string;
  readonly runId: string;
  readonly stepIndex: number;
  readonly clientStepId: string | null;
  readonly title: string | null;
  readonly action: string | null;
  readonly description: string | null;
  readonly pageName: string | null;
  readonly pageUrl: string | null;
  readonly screenshotAssetId: string | null;
  readonly capturedAt: Date | null;
  readonly durationMs: number | null;
  readonly metadata: PreviewStepMetadataObject | null;
  readonly createdAt: Date;
}

export class PrismaPreviewStepRepository implements PreviewStepRepository {
  public constructor(private readonly prisma: PrismaPreviewStepClient) {}

  public async createSteps(
    runId: string,
    steps: readonly PersistablePreviewStepInput[]
  ): Promise<readonly PreviewStep[]> {
    if (steps.length === 0) {
      return [];
    }

    return this.prisma.$transaction(async (tx) => {
      const createdSteps: PreviewStep[] = [];

      for (const step of steps) {
        const record = await tx.previewStep.create({
          data: toPrismaCreateData(runId, step)
        });

        createdSteps.push(toPreviewStep(record));
      }

      return createdSteps;
    });
  }

  public async listSteps(runId: string): Promise<readonly PreviewStep[]> {
    const records = await this.prisma.previewStep.findMany({
      where: {
        runId
      },
      orderBy: {
        stepIndex: "asc"
      }
    });

    return records.map(toPreviewStep);
  }
}

function toPrismaCreateData(runId: string, step: PersistablePreviewStepInput): PrismaPreviewStepCreateData {
  const data: PrismaPreviewStepCreateData = {
    runId,
    stepIndex: step.stepIndex,
    screenshotAssetId: step.screenshotAssetId
  };

  assignDefined(data, "clientStepId", step.clientStepId);
  assignDefined(data, "title", step.title);
  assignDefined(data, "action", step.action);
  assignDefined(data, "description", step.description);
  assignDefined(data, "pageName", step.pageName);
  assignDefined(data, "pageUrl", step.pageUrl);
  assignDefined(data, "capturedAt", step.capturedAt ? new Date(step.capturedAt) : undefined);
  assignDefined(data, "durationMs", step.durationMs);
  assignDefined(data, "metadata", step.metadata);

  return data;
}

function toPreviewStep(record: PrismaPreviewStepRecord): PreviewStep {
  const props: Mutable<PreviewStepProps> = {
    id: record.id,
    runId: record.runId,
    stepIndex: record.stepIndex,
    createdAt: new Date(record.createdAt)
  };

  assignDefined(props, "clientStepId", optionalString(record.clientStepId));
  assignDefined(props, "title", optionalString(record.title));
  assignDefined(props, "action", optionalString(record.action));
  assignDefined(props, "description", optionalString(record.description));
  assignDefined(props, "pageName", optionalString(record.pageName));
  assignDefined(props, "pageUrl", optionalString(record.pageUrl));
  assignDefined(props, "screenshotAssetId", optionalString(record.screenshotAssetId));
  assignDefined(props, "capturedAt", record.capturedAt ? new Date(record.capturedAt) : undefined);
  assignDefined(props, "durationMs", record.durationMs ?? undefined);
  assignDefined(props, "metadata", record.metadata ?? undefined);

  return PreviewStep.fromPersistence(props);
}

function optionalString(value: string | null): string | undefined {
  return value ?? undefined;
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
