import { z } from "zod";

import { previewRunDetailSchema, type PreviewRunDetail } from "../preview-run/types";

export const shareLinkDurationOptions = [24, 72, 168] as const;
export type ShareLinkDurationHours = (typeof shareLinkDurationOptions)[number];

export const createShareLinkResponseSchema = z
  .object({
    url: z.string().url(),
    expiresAt: z.string().datetime({ offset: true }).optional()
  })
  .strict();

export const sharedPreviewResponseSchema = previewRunDetailSchema;

export type CreateShareLinkResponse = z.infer<typeof createShareLinkResponseSchema>;
export type SharedPreview = PreviewRunDetail;
