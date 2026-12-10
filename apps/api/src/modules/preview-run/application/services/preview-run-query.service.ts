import {
  paginationRequestSchema,
  type NormalizedPaginationRequest,
  type ReviewStatus
} from "@verify-home/shared";

import type { ScreenshotAsset } from "../../../asset/domain/index.js";
import type { SignedAssetUrl } from "../../../asset/application/index.js";
import type { PreviewStep } from "../../../preview-step/domain/entities.js";
import type { PreviewRun, PreviewRunListItem } from "../../domain/entities.js";
import { PreviewRunForbiddenError, PreviewRunNotFoundError } from "../../domain/errors.js";
import { PreviewRunReportPolicy } from "../../domain/policies.js";
import type {
  AssetReadPort,
  PreviewStepReadPort,
  ProjectPermissionPort
} from "../../ports/external-services.js";
import type {
  PreviewRunListResult,
  PreviewRunRepository
} from "../../ports/repositories.js";

export interface PreviewRunViewer {
  readonly userId?: string;
  readonly tokenId?: string;
  readonly projectId?: string;
  readonly shareLinkId?: string;
}

export interface GetPreviewRunDetailInput {
  readonly runId: string;
  readonly viewer: PreviewRunViewer;
}

export interface ListPreviewRunsInput {
  readonly projectId: string;
  readonly requirementId?: string;
  readonly reviewStatus?: ReviewStatus;
  readonly pagination?: Partial<NormalizedPaginationRequest>;
  readonly viewer: PreviewRunViewer;
}

export interface PreviewRunStepDetail {
  readonly step: PreviewStep;
  readonly screenshotAsset?: ScreenshotAsset;
  readonly signedUrl?: SignedAssetUrl;
}

export type PreviewRunReportView =
  | { readonly status: "visible"; readonly markdown: string }
  | { readonly status: "locked" };

export interface PreviewRunDetail {
  /** run 上的 reportMarkdown 已被剥离：正文只可能出现在 report 里。 */
  readonly run: PreviewRun;
  readonly steps: readonly PreviewRunStepDetail[];
  readonly assets: readonly ScreenshotAsset[];
  readonly report?: PreviewRunReportView;
}

export interface PreviewRunQueryServiceDependencies {
  readonly previewRuns: PreviewRunRepository;
  readonly steps: PreviewStepReadPort;
  readonly assets: AssetReadPort;
  readonly permissions: ProjectPermissionPort;
}

export class PreviewRunQueryService {
  private readonly previewRuns: PreviewRunRepository;
  private readonly steps: PreviewStepReadPort;
  private readonly assets: AssetReadPort;
  private readonly permissions: ProjectPermissionPort;

  public constructor(dependencies: PreviewRunQueryServiceDependencies) {
    this.previewRuns = dependencies.previewRuns;
    this.steps = dependencies.steps;
    this.assets = dependencies.assets;
    this.permissions = dependencies.permissions;
  }

  public async getRunDetail(input: GetPreviewRunDetailInput): Promise<PreviewRunDetail> {
    const run = await this.previewRuns.findById(input.runId);
    if (run === null) {
      throw new PreviewRunNotFoundError(input.runId);
    }

    await this.assertCanViewRun(input.viewer, run.projectId);

    const [steps, assets] = await Promise.all([
      this.steps.listSteps(run.id),
      this.assets.getAssetsByRun(run.id)
    ]);
    const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
    const stepDetails: PreviewRunStepDetail[] = [];

    for (const step of steps) {
      const asset =
        step.screenshotAssetId === undefined ? undefined : assetsById.get(step.screenshotAssetId);
      const signedUrl =
        asset === undefined
          ? undefined
          : await this.assets.getSignedUrl(asset.id, toAssetViewerContext(input.viewer));

      stepDetails.push({
        step,
        ...(asset !== undefined ? { screenshotAsset: asset } : {}),
        ...(signedUrl !== undefined ? { signedUrl } : {})
      });
    }

    const report = toReportView(run, input.viewer);

    return {
      run: withoutReportMarkdown(run),
      steps: stepDetails,
      assets,
      ...(report !== undefined ? { report } : {})
    };
  }

  public async listRuns(input: ListPreviewRunsInput): Promise<PreviewRunListResult> {
    await this.assertCanViewRun(input.viewer, input.projectId);

    const pagination = paginationRequestSchema.parse({
      page: input.pagination?.page,
      pageSize: input.pagination?.pageSize,
      cursor: input.pagination?.cursor
    });

    const result = await this.previewRuns.list({
      projectId: input.projectId,
      ...(input.requirementId !== undefined ? { requirementId: input.requirementId } : {}),
      ...(input.reviewStatus !== undefined ? { reviewStatus: input.reviewStatus } : {}),
      page: pagination.page,
      pageSize: pagination.pageSize
    });

    return {
      data: result.data.map(cloneListItem),
      pageInfo: result.pageInfo
    };
  }

  private async assertCanViewRun(viewer: PreviewRunViewer, projectId: string): Promise<void> {
    if (viewer.shareLinkId !== undefined) {
      return;
    }

    if (viewer.userId !== undefined) {
      await this.permissions.assertCanViewProject(viewer.userId, projectId);
      return;
    }

    if (viewer.tokenId !== undefined && viewer.projectId === projectId) {
      return;
    }

    throw new PreviewRunForbiddenError();
  }
}

function toReportView(run: PreviewRun, viewer: PreviewRunViewer): PreviewRunReportView | undefined {
  if (run.reportMarkdown === undefined) {
    return undefined;
  }

  return PreviewRunReportPolicy.accessFor(viewer) === "visible"
    ? { status: "visible", markdown: run.reportMarkdown }
    : { status: "locked" };
}

function withoutReportMarkdown(run: PreviewRun): PreviewRun {
  if (run.reportMarkdown === undefined) {
    return run;
  }

  const stripped: Mutable<PreviewRun> = { ...run };
  delete stripped.reportMarkdown;

  return stripped;
}

type Mutable<TValue> = {
  -readonly [TKey in keyof TValue]: TValue[TKey];
};

function cloneListItem(item: PreviewRunListItem): PreviewRunListItem {
  return {
    ...item,
    createdAt: new Date(item.createdAt),
    updatedAt: new Date(item.updatedAt)
  };
}

function toAssetViewerContext(viewer: PreviewRunViewer): {
  userId?: string;
  tokenId?: string;
  projectId?: string;
  shareLinkId?: string;
} {
  const context: {
    userId?: string;
    tokenId?: string;
    projectId?: string;
    shareLinkId?: string;
  } = {};

  assignDefined(context, "userId", viewer.userId);
  assignDefined(context, "tokenId", viewer.tokenId);
  assignDefined(context, "projectId", viewer.projectId);
  assignDefined(context, "shareLinkId", viewer.shareLinkId);

  return context;
}

function assignDefined<TTarget, TKey extends keyof TTarget>(
  target: TTarget,
  key: TKey,
  value: TTarget[TKey] | undefined
): void {
  if (value !== undefined) {
    target[key] = value;
  }
}
