import type { PrismaClient } from "@verify-home/database";
import type { PageInfo } from "@verify-home/shared";

import type { SignedAssetUrl } from "../modules/asset/application/index.js";
import type { ScreenshotAsset } from "../modules/asset/domain/index.js";
import type {
  PreviewRunDetail,
  PreviewRunReportView,
  PreviewRunStepDetail
} from "../modules/preview-run/application/services/index.js";
import type {
  ChecklistDetailView,
  ChecklistFeedback,
  ChecklistScreenshotView
} from "../modules/checklist/application/checklist.service.js";
import type { ChecklistItemResult } from "../modules/checklist/domain/entities.js";
import type { PreviewRunListItem } from "../modules/preview-run/domain/entities.js";
import type { Review } from "../modules/review/domain/entities.js";

export async function serializePreviewRunDetail(
  prisma: PrismaClient,
  detail: PreviewRunDetail
): Promise<Record<string, unknown>> {
  const [project, requirement] = await Promise.all([
    prisma.project.findUnique({ where: { id: detail.run.projectId } }),
    prisma.requirement.findUnique({ where: { id: detail.run.requirementId } })
  ]);

  return {
    id: detail.run.id,
    title: detail.run.title,
    project: {
      id: detail.run.projectId,
      slug: project?.slug ?? detail.run.projectId,
      name: project?.name ?? detail.run.projectId
    },
    requirement: {
      id: detail.run.requirementId,
      key: requirement?.key ?? detail.run.requirementId,
      title: requirement?.title ?? detail.run.requirementId,
      ...(requirement?.sourceUrl !== null && requirement?.sourceUrl !== undefined
        ? { sourceUrl: requirement.sourceUrl }
        : {})
    },
    uploadStatus: detail.run.uploadStatus,
    reviewStatus: detail.run.reviewStatus,
    ...(detail.run.environment !== undefined ? { environment: detail.run.environment } : {}),
    sourceType: detail.run.sourceType,
    ...(detail.run.sourceName !== undefined ? { sourceName: detail.run.sourceName } : {}),
    ...(detail.run.branch !== undefined ? { branch: detail.run.branch } : {}),
    ...(detail.run.commitSha !== undefined ? { commitSha: detail.run.commitSha } : {}),
    ...(detail.run.buildNumber !== undefined ? { buildNumber: detail.run.buildNumber } : {}),
    ...(detail.run.appVersion !== undefined ? { appVersion: detail.run.appVersion } : {}),
    ...(detail.run.deviceInfo !== undefined ? { deviceInfo: detail.run.deviceInfo } : {}),
    ...(detail.run.extraMetadata !== undefined ? { extraMetadata: detail.run.extraMetadata } : {}),
    ...(detail.run.summary !== undefined ? { summary: detail.run.summary } : {}),
    ...(detail.report !== undefined ? { report: serializePreviewRunReport(detail.report) } : {}),
    createdAt: detail.run.createdAt.toISOString(),
    updatedAt: detail.run.updatedAt.toISOString(),
    steps: detail.steps.map(serializeStepDetail)
  };
}

export async function serializePreviewRunList(
  prisma: PrismaClient,
  projectId: string,
  data: readonly PreviewRunListItem[],
  pageInfo: PageInfo,
  coverScreenshots: ReadonlyMap<string, Record<string, unknown>> = new Map()
): Promise<Record<string, unknown>> {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  const requirementIds = [...new Set(data.map((item) => item.requirementId))];
  const requirements = await prisma.requirement.findMany({
    where: { id: { in: requirementIds } }
  });
  const requirementsById = new Map(requirements.map((requirement) => [requirement.id, requirement]));

  return {
    data: data.map((item) => {
      const requirement = requirementsById.get(item.requirementId);
      return {
        id: item.id,
        title: item.title,
        project: {
          id: item.projectId,
          slug: project?.slug ?? item.projectId,
          name: project?.name ?? item.projectId
        },
        requirement: {
          id: item.requirementId,
          key: requirement?.key ?? item.requirementId,
          title: requirement?.title ?? item.requirementId,
          ...(requirement?.sourceUrl !== null && requirement?.sourceUrl !== undefined
            ? { sourceUrl: requirement.sourceUrl }
            : {})
        },
        uploadStatus: item.uploadStatus,
        reviewStatus: item.reviewStatus,
        ...(item.environment !== undefined ? { environment: item.environment } : {}),
        sourceType: item.sourceType,
        ...(item.branch !== undefined ? { branch: item.branch } : {}),
        ...(item.commitSha !== undefined ? { commitSha: item.commitSha } : {}),
        ...(item.buildNumber !== undefined ? { buildNumber: item.buildNumber } : {}),
        ...(item.appVersion !== undefined ? { appVersion: item.appVersion } : {}),
        stepCount: item.stepCount,
        ...(coverScreenshots.get(item.id) !== undefined
          ? { coverScreenshot: coverScreenshots.get(item.id) }
          : {}),
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString()
      };
    }),
    pageInfo
  };
}

export function serializeReview(review: Review | null): Record<string, unknown> | null {
  if (review === null) {
    return null;
  }

  return {
    id: review.id,
    runId: review.runId,
    reviewerUserId: review.reviewerUserId,
    status: review.status,
    ...(review.comment !== undefined ? { comment: review.comment } : {}),
    createdAt: review.createdAt.toISOString()
  };
}

function serializePreviewRunReport(report: PreviewRunReportView): Record<string, unknown> {
  return report.status === "visible"
    ? { status: report.status, markdown: report.markdown }
    : { status: report.status };
}

function serializeStepDetail(detail: PreviewRunStepDetail): Record<string, unknown> {
  const step = detail.step.toSnapshot();
  return {
    id: step.id ?? `${step.runId}-${step.stepIndex}`,
    stepIndex: step.stepIndex,
    ...(step.clientStepId !== undefined ? { clientStepId: step.clientStepId } : {}),
    title: step.title ?? `Step ${step.stepIndex}`,
    ...(step.action !== undefined ? { action: step.action } : {}),
    ...(step.description !== undefined ? { description: step.description } : {}),
    ...(step.pageName !== undefined ? { pageName: step.pageName } : {}),
    ...(step.pageUrl !== undefined ? { pageUrl: step.pageUrl } : {}),
    ...(step.capturedAt !== undefined ? { capturedAt: step.capturedAt.toISOString() } : {}),
    ...(step.durationMs !== undefined ? { durationMs: step.durationMs } : {}),
    ...(step.metadata !== undefined ? { metadata: step.metadata } : {}),
    ...(detail.screenshotAsset !== undefined && detail.signedUrl !== undefined
      ? { screenshot: serializeScreenshot(detail.screenshotAsset, detail.signedUrl) }
      : {})
  };
}

function serializeScreenshot(
  asset: ScreenshotAsset,
  signedUrl: SignedAssetUrl
): Record<string, unknown> {
  return {
    id: asset.id,
    url: signedUrl.url,
    originalUrl: signedUrl.originalUrl,
    ...(signedUrl.width !== undefined ? { width: signedUrl.width } : {}),
    ...(signedUrl.height !== undefined ? { height: signedUrl.height } : {}),
    byteSize: asset.byteSize,
    contentType: signedUrl.contentType,
    expiresAt: signedUrl.expiresAt.toISOString()
  };
}

export function serializeChecklistDetail(
  view: ChecklistDetailView
): Record<string, unknown> {
  const { checklist, screenshots } = view;

  return {
    id: checklist.id,
    roundId: checklist.roundId,
    slug: checklist.slug,
    title: checklist.title,
    ...(checklist.eyebrow !== undefined ? { eyebrow: checklist.eyebrow } : {}),
    ...(checklist.lede !== undefined ? { lede: checklist.lede } : {}),
    ...(checklist.tally !== undefined ? { tally: checklist.tally } : {}),
    ...(checklist.banner !== undefined ? { banner: checklist.banner } : {}),
    ...(checklist.footer !== undefined ? { footer: checklist.footer } : {}),
    status: checklist.status,
    ...(checklist.submittedAt !== undefined
      ? { submittedAt: checklist.submittedAt.toISOString() }
      : {}),
    updatedAt: checklist.updatedAt.toISOString(),
    groups: checklist.groups.map((group) => ({
      id: group.id,
      key: group.key,
      title: group.title,
      ...(group.risk !== undefined ? { risk: group.risk } : {}),
      ...(group.whenLabel !== undefined ? { whenLabel: group.whenLabel } : {}),
      ...(group.note !== undefined ? { note: group.note } : {}),
      layout: group.layout,
      items: group.items.map((item) => ({
        id: item.id,
        key: item.key,
        title: item.title,
        ...(item.path !== undefined ? { path: item.path } : {}),
        fields: item.fields,
        needsScreenshot: item.needsScreenshot,
        result: serializeChecklistResult(item.result),
        screenshots: (screenshots.get(item.result.id) ?? []).map(serializeChecklistScreenshot)
      }))
    }))
  };
}

export function serializeChecklistResult(
  result: ChecklistItemResult
): Record<string, unknown> {
  return {
    status: result.status,
    ...(result.note !== undefined ? { note: result.note } : {}),
    staleNote: result.staleNote,
    ...(result.lastEditedByDisplayName !== undefined
      ? { lastEditedBy: result.lastEditedByDisplayName }
      : {}),
    version: result.version,
    updatedAt: result.updatedAt.toISOString()
  };
}

export function serializeChecklistFeedback(
  feedback: ChecklistFeedback
): Record<string, unknown> {
  return {
    slug: feedback.slug,
    title: feedback.title,
    // submittedAt 为空说明人还没跑完，agent 不应据此改代码。
    submittedAt: feedback.submittedAt?.toISOString() ?? null,
    counts: feedback.counts,
    items: feedback.items.map((item) => ({
      groupKey: item.groupKey,
      groupTitle: item.groupTitle,
      ...(item.risk !== undefined ? { risk: item.risk } : {}),
      key: item.key,
      title: item.title,
      ...(item.path !== undefined ? { path: item.path } : {}),
      status: item.status,
      ...(item.note !== undefined ? { note: item.note } : {}),
      staleNote: item.staleNote,
      screenshots: item.screenshots.map(serializeChecklistScreenshot)
    }))
  };
}

export function serializeChecklistScreenshot(
  screenshot: ChecklistScreenshotView
): Record<string, unknown> {
  return {
    id: screenshot.id,
    url: screenshot.url,
    originalUrl: screenshot.originalUrl,
    contentType: screenshot.contentType,
    ...(screenshot.width !== undefined ? { width: screenshot.width } : {}),
    ...(screenshot.height !== undefined ? { height: screenshot.height } : {}),
    expiresAt: screenshot.expiresAt.toISOString()
  };
}
