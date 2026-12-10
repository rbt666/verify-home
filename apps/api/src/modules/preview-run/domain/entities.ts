import type {
  Environment,
  JsonObject,
  ReviewStatus,
  SourceType,
  UploadStatus
} from "@verify-home/shared";

export interface PreviewRun {
  readonly id: string;
  readonly projectId: string;
  readonly requirementId: string;
  readonly runNo: number;
  readonly title: string;
  readonly uploadStatus: UploadStatus;
  readonly reviewStatus: ReviewStatus;
  readonly environment?: Environment;
  readonly sourceType: SourceType;
  readonly sourceName?: string;
  readonly branch?: string;
  readonly commitSha?: string;
  readonly buildNumber?: string;
  readonly appVersion?: string;
  readonly deviceInfo?: JsonObject;
  readonly extraMetadata?: JsonObject;
  readonly summary?: string;
  readonly reportMarkdown?: string;
  readonly coverAssetId?: string;
  readonly stepCount: number;
  readonly createdByUserId?: string;
  readonly createdByTokenId?: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type NewPreviewRunRecord = PreviewRun;

export interface PreviewRunListItem {
  readonly id: string;
  readonly projectId: string;
  readonly requirementId: string;
  readonly runNo: number;
  readonly title: string;
  readonly uploadStatus: UploadStatus;
  readonly reviewStatus: ReviewStatus;
  readonly environment?: Environment;
  readonly sourceType: SourceType;
  readonly branch?: string;
  readonly commitSha?: string;
  readonly buildNumber?: string;
  readonly appVersion?: string;
  readonly coverAssetId?: string;
  readonly stepCount: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export function toPreviewRunListItem(run: PreviewRun): PreviewRunListItem {
  const item: Mutable<PreviewRunListItem> = {
    id: run.id,
    projectId: run.projectId,
    requirementId: run.requirementId,
    runNo: run.runNo,
    title: run.title,
    uploadStatus: run.uploadStatus,
    reviewStatus: run.reviewStatus,
    sourceType: run.sourceType,
    stepCount: run.stepCount,
    createdAt: new Date(run.createdAt),
    updatedAt: new Date(run.updatedAt)
  };

  assignDefined(item, "environment", run.environment);
  assignDefined(item, "branch", run.branch);
  assignDefined(item, "commitSha", run.commitSha);
  assignDefined(item, "buildNumber", run.buildNumber);
  assignDefined(item, "appVersion", run.appVersion);
  assignDefined(item, "coverAssetId", run.coverAssetId);

  return item;
}

export function clonePreviewRun(run: PreviewRun): PreviewRun {
  const clone: Mutable<PreviewRun> = {
    id: run.id,
    projectId: run.projectId,
    requirementId: run.requirementId,
    runNo: run.runNo,
    title: run.title,
    uploadStatus: run.uploadStatus,
    reviewStatus: run.reviewStatus,
    sourceType: run.sourceType,
    stepCount: run.stepCount,
    createdAt: new Date(run.createdAt),
    updatedAt: new Date(run.updatedAt)
  };

  assignDefined(clone, "environment", run.environment);
  assignDefined(clone, "sourceName", run.sourceName);
  assignDefined(clone, "branch", run.branch);
  assignDefined(clone, "commitSha", run.commitSha);
  assignDefined(clone, "buildNumber", run.buildNumber);
  assignDefined(clone, "appVersion", run.appVersion);
  assignDefined(clone, "deviceInfo", run.deviceInfo);
  assignDefined(clone, "extraMetadata", run.extraMetadata);
  assignDefined(clone, "summary", run.summary);
  assignDefined(clone, "reportMarkdown", run.reportMarkdown);
  assignDefined(clone, "coverAssetId", run.coverAssetId);
  assignDefined(clone, "createdByUserId", run.createdByUserId);
  assignDefined(clone, "createdByTokenId", run.createdByTokenId);

  return clone;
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
