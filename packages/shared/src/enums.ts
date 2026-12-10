export const UploadStatus = {
  Created: "created",
  Uploading: "uploading",
  Processing: "processing",
  Ready: "ready",
  Failed: "failed",
  Expired: "expired",
  Deleted: "deleted"
} as const;

export type UploadStatus = (typeof UploadStatus)[keyof typeof UploadStatus];

export const UploadStatusValues = [
  UploadStatus.Created,
  UploadStatus.Uploading,
  UploadStatus.Processing,
  UploadStatus.Ready,
  UploadStatus.Failed,
  UploadStatus.Expired,
  UploadStatus.Deleted
] as const satisfies readonly UploadStatus[];

export const ReviewStatus = {
  Pending: "pending",
  Approved: "approved",
  Rejected: "rejected",
  NeedsChanges: "needs_changes"
} as const;

export type ReviewStatus = (typeof ReviewStatus)[keyof typeof ReviewStatus];

export const ReviewStatusValues = [
  ReviewStatus.Pending,
  ReviewStatus.Approved,
  ReviewStatus.Rejected,
  ReviewStatus.NeedsChanges
] as const satisfies readonly ReviewStatus[];

export const Environment = {
  Dev: "dev",
  Staging: "staging",
  ProdLike: "prod_like",
  Other: "other"
} as const;

export type Environment = (typeof Environment)[keyof typeof Environment];

export const EnvironmentValues = [
  Environment.Dev,
  Environment.Staging,
  Environment.ProdLike,
  Environment.Other
] as const satisfies readonly Environment[];

export const SourceType = {
  Manual: "manual",
  Playwright: "playwright",
  Cypress: "cypress",
  AppSdk: "app_sdk",
  Other: "other"
} as const;

export type SourceType = (typeof SourceType)[keyof typeof SourceType];

export const SourceTypeValues = [
  SourceType.Manual,
  SourceType.Playwright,
  SourceType.Cypress,
  SourceType.AppSdk,
  SourceType.Other
] as const satisfies readonly SourceType[];

export const ProjectRole = {
  Owner: "owner",
  Developer: "developer",
  Reviewer: "reviewer",
  Viewer: "viewer"
} as const;

export type ProjectRole = (typeof ProjectRole)[keyof typeof ProjectRole];

export const ProjectRoleValues = [
  ProjectRole.Owner,
  ProjectRole.Developer,
  ProjectRole.Reviewer,
  ProjectRole.Viewer
] as const satisfies readonly ProjectRole[];

export const ApiTokenScope = {
  WebPreviewWrite: "web-preview:write",
  PreviewWrite: "preview:write",
  PreviewRead: "preview:read",
  ProjectRead: "project:read",
  ChecklistWrite: "checklist:write",
  ChecklistRead: "checklist:read"
} as const;

export type ApiTokenScope = (typeof ApiTokenScope)[keyof typeof ApiTokenScope];

export const ApiTokenScopeValues = [
  ApiTokenScope.WebPreviewWrite,
  ApiTokenScope.PreviewWrite,
  ApiTokenScope.PreviewRead,
  ApiTokenScope.ProjectRead,
  ApiTokenScope.ChecklistWrite,
  ApiTokenScope.ChecklistRead
] as const satisfies readonly ApiTokenScope[];

/**
 * 验收项结果四态。
 * boolean 无法区分「还没跑」和「跑了没过」，而 agent 只关心后者。
 */
export const ChecklistItemResultStatus = {
  Pending: "pending",
  Passed: "passed",
  Failed: "failed",
  Skipped: "skipped"
} as const;

export type ChecklistItemResultStatus =
  (typeof ChecklistItemResultStatus)[keyof typeof ChecklistItemResultStatus];

export const ChecklistItemResultStatusValues = [
  ChecklistItemResultStatus.Pending,
  ChecklistItemResultStatus.Passed,
  ChecklistItemResultStatus.Failed,
  ChecklistItemResultStatus.Skipped
] as const satisfies readonly ChecklistItemResultStatus[];

export const ChecklistStatus = {
  Active: "active",
  Archived: "archived"
} as const;

export type ChecklistStatus = (typeof ChecklistStatus)[keyof typeof ChecklistStatus];

export const ChecklistStatusValues = [
  ChecklistStatus.Active,
  ChecklistStatus.Archived
] as const satisfies readonly ChecklistStatus[];

/** 分组风险等级：错了要花钱或丢数据 / 边界可能误伤 / 纯观感。 */
export const ChecklistRisk = {
  Crit: "crit",
  Warn: "warn",
  Calm: "calm"
} as const;

export type ChecklistRisk = (typeof ChecklistRisk)[keyof typeof ChecklistRisk];

export const ChecklistRiskValues = [
  ChecklistRisk.Crit,
  ChecklistRisk.Warn,
  ChecklistRisk.Calm
] as const satisfies readonly ChecklistRisk[];

/** 分组展开程度：自动化覆盖不到的展开为卡片，已有 E2E 断言的降为紧凑行。 */
export const ChecklistLayout = {
  Card: "card",
  Compact: "compact"
} as const;

export type ChecklistLayout = (typeof ChecklistLayout)[keyof typeof ChecklistLayout];

export const ChecklistLayoutValues = [
  ChecklistLayout.Card,
  ChecklistLayout.Compact
] as const satisfies readonly ChecklistLayout[];

/** 条目字段的语气：期望 / 失败给我 / 普通动作。 */
export const ChecklistFieldTone = {
  Expect: "expect",
  Fail: "fail"
} as const;

export type ChecklistFieldTone =
  (typeof ChecklistFieldTone)[keyof typeof ChecklistFieldTone];

export const ChecklistFieldToneValues = [
  ChecklistFieldTone.Expect,
  ChecklistFieldTone.Fail
] as const satisfies readonly ChecklistFieldTone[];
