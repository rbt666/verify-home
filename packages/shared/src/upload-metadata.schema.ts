import { z } from "zod";

import { EnvironmentValues, SourceTypeValues } from "./enums.js";
import { jsonObjectSchema } from "./json.js";

export const UPLOAD_METADATA_LIMITS = {
  projectKeyMaxLength: 128,
  requirementKeyMaxLength: 128,
  requirementTitleMaxLength: 200,
  titleMaxLength: 200,
  sourceNameMaxLength: 100,
  branchMaxLength: 200,
  commitShaMaxLength: 64,
  buildNumberMaxLength: 64,
  appVersionMaxLength: 64,
  stepsMaxLength: 100,
  clientStepIdMaxLength: 128,
  stepTitleMaxLength: 200,
  actionMaxLength: 100,
  descriptionMaxLength: 1000,
  pageNameMaxLength: 100,
  pageUrlMaxLength: 2048,
  screenshotFileMaxLength: 255,
  reportMarkdownMaxLength: 65_536
} as const;

const nonEmptyString = (maxLength: number) => z.string().trim().min(1).max(maxLength);
const optionalNonEmptyString = (maxLength: number) => nonEmptyString(maxLength).optional();

export const uploadStepSchema = z
  .object({
    clientStepId: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.clientStepIdMaxLength),
    stepIndex: z.number().int().min(1),
    title: nonEmptyString(UPLOAD_METADATA_LIMITS.stepTitleMaxLength),
    action: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.actionMaxLength),
    description: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.descriptionMaxLength),
    pageName: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.pageNameMaxLength),
    pageUrl: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.pageUrlMaxLength).pipe(z.string().url()).optional(),
    screenshotFile: nonEmptyString(UPLOAD_METADATA_LIMITS.screenshotFileMaxLength),
    capturedAt: z.string().datetime({ offset: true }).optional(),
    metadata: jsonObjectSchema.optional()
  })
  .strict();

export const uploadMetadataSchema = z
  .object({
    projectKey: nonEmptyString(UPLOAD_METADATA_LIMITS.projectKeyMaxLength),
    requirementKey: nonEmptyString(UPLOAD_METADATA_LIMITS.requirementKeyMaxLength),
    requirementTitle: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.requirementTitleMaxLength),
    title: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.titleMaxLength),
    environment: z.enum(EnvironmentValues),
    sourceType: z.enum(SourceTypeValues),
    sourceName: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.sourceNameMaxLength),
    branch: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.branchMaxLength),
    commitSha: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.commitShaMaxLength).refine(
      (value) => value === undefined || /^[A-Za-z0-9._/-]+$/.test(value),
      "commitSha contains unsupported characters"
    ),
    buildNumber: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.buildNumberMaxLength),
    appVersion: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.appVersionMaxLength),
    deviceInfo: jsonObjectSchema.optional(),
    /** 随这次实现现场附带的 markdown 文档（主要是表格）；渲染在预览详情页，正文只对登录用户下发。 */
    reportMarkdown: optionalNonEmptyString(UPLOAD_METADATA_LIMITS.reportMarkdownMaxLength),
    steps: z.array(uploadStepSchema).min(1).max(UPLOAD_METADATA_LIMITS.stepsMaxLength)
  })
  .strict()
  .superRefine((metadata, context) => {
    const seenStepIndexes = new Set<number>();

    metadata.steps.forEach((step, index) => {
      if (seenStepIndexes.has(step.stepIndex)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["steps", index, "stepIndex"],
          message: "stepIndex must be unique within metadata"
        });
        return;
      }

      seenStepIndexes.add(step.stepIndex);
    });
  });

export type UploadStep = z.infer<typeof uploadStepSchema>;
export type UploadMetadata = z.infer<typeof uploadMetadataSchema>;
