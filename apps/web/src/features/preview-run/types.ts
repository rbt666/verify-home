import {
  EnvironmentValues,
  ReviewStatusValues,
  SourceTypeValues,
  UploadStatusValues,
  pageInfoSchema,
  paginatedResponseSchema,
  type Environment,
  type PaginatedResponse,
  type ReviewStatus,
  type SourceType,
  type UploadStatus
} from "@verify-home/shared";
import { z } from "zod";

const isoDateTime = z.string().datetime({ offset: true });
const jsonRecord = z.record(z.unknown());

export const projectSummarySchema = z
  .object({
    id: z.string().min(1),
    slug: z.string().min(1),
    name: z.string().min(1)
  })
  .strict();

export const requirementSummarySchema = z
  .object({
    id: z.string().min(1),
    key: z.string().min(1),
    title: z.string().min(1),
    sourceUrl: z.string().url().optional()
  })
  .strict();

export const previewScreenshotSchema = z
  .object({
    id: z.string().min(1),
    url: z.string().url(),
    originalUrl: z.string().url().optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    byteSize: z.number().int().nonnegative().optional(),
    contentType: z.string().min(1).optional(),
    expiresAt: isoDateTime.optional()
  })
  .strict();

export const previewStepSchema = z
  .object({
    id: z.string().min(1),
    stepIndex: z.number().int().positive(),
    clientStepId: z.string().min(1).optional(),
    title: z.string().min(1),
    action: z.string().min(1).optional(),
    description: z.string().min(1).optional(),
    pageName: z.string().min(1).optional(),
    pageUrl: z.string().url().optional(),
    capturedAt: isoDateTime.optional(),
    durationMs: z.number().int().nonnegative().optional(),
    metadata: jsonRecord.optional(),
    screenshot: previewScreenshotSchema.optional()
  })
  .strict();

/**
 * 实现报告的可辨识联合。locked 态不含正文 —— 服务端对匿名只读、分享链接、
 * API token 一律剥离 markdown，前端不该指望能拿到。
 */
export const previewRunReportSchema = z.discriminatedUnion("status", [
  z
    .object({
      status: z.literal("visible"),
      markdown: z.string().min(1)
    })
    .strict(),
  z
    .object({
      status: z.literal("locked")
    })
    .strict()
]);

export const previewRunDetailSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    project: projectSummarySchema,
    requirement: requirementSummarySchema,
    uploadStatus: z.enum(UploadStatusValues).optional(),
    reviewStatus: z.enum(ReviewStatusValues),
    environment: z.enum(EnvironmentValues).optional(),
    sourceType: z.enum(SourceTypeValues).optional(),
    sourceName: z.string().min(1).optional(),
    branch: z.string().min(1).optional(),
    commitSha: z.string().min(1).optional(),
    buildNumber: z.string().min(1).optional(),
    appVersion: z.string().min(1).optional(),
    deviceInfo: jsonRecord.optional(),
    extraMetadata: jsonRecord.optional(),
    summary: z.string().min(1).optional(),
    report: previewRunReportSchema.optional(),
    createdAt: isoDateTime,
    updatedAt: isoDateTime.optional(),
    steps: z.array(previewStepSchema)
  })
  .strict();

export const previewRunListItemSchema = previewRunDetailSchema
  .omit({
    deviceInfo: true,
    extraMetadata: true,
    summary: true,
    report: true,
    steps: true
  })
  .extend({
    stepCount: z.number().int().nonnegative(),
    coverScreenshot: previewScreenshotSchema.optional()
  })
  .strict();

export const previewRunListResponseSchema = paginatedResponseSchema(previewRunListItemSchema);

export type ProjectSummary = z.infer<typeof projectSummarySchema>;
export type RequirementSummary = z.infer<typeof requirementSummarySchema>;
export type PreviewScreenshot = z.infer<typeof previewScreenshotSchema>;
export type PreviewStep = z.infer<typeof previewStepSchema>;
export type PreviewRunReport = z.infer<typeof previewRunReportSchema>;
export type PreviewRunDetail = z.infer<typeof previewRunDetailSchema>;
export type PreviewRunListItem = z.infer<typeof previewRunListItemSchema>;
export type PreviewRunListResponse = PaginatedResponse<PreviewRunListItem>;

export interface PreviewRunListFilter {
  readonly projectSlug: string;
  readonly requirementKey?: string;
  readonly environment?: Environment;
  readonly reviewStatus?: ReviewStatus;
  readonly sourceType?: SourceType;
  readonly branch?: string;
  readonly commitSha?: string;
  readonly createdFrom?: string;
  readonly createdTo?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export { pageInfoSchema };
