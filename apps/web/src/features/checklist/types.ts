import {
  ChecklistFieldToneValues,
  ChecklistItemResultStatusValues,
  ChecklistLayoutValues,
  ChecklistRiskValues,
  ChecklistStatusValues
} from "@verify-home/shared";
import { z } from "zod";

const isoDateTime = z.string().datetime({ offset: true });

export const checklistScreenshotSchema = z
  .object({
    id: z.string().min(1),
    url: z.string().url(),
    originalUrl: z.string().url(),
    contentType: z.string().min(1),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    expiresAt: isoDateTime
  })
  .strict();

export const checklistResultSchema = z
  .object({
    status: z.enum(ChecklistItemResultStatusValues),
    note: z.string().optional(),
    staleNote: z.boolean(),
    lastEditedBy: z.string().min(1).optional(),
    version: z.number().int().nonnegative(),
    updatedAt: isoDateTime
  })
  .strict();

export const checklistFieldSchema = z
  .object({
    label: z.string().min(1),
    text: z.string().min(1),
    tone: z.enum(ChecklistFieldToneValues).optional()
  })
  .strict();

export const checklistItemSchema = z
  .object({
    id: z.string().min(1),
    key: z.string().min(1),
    title: z.string().min(1),
    path: z.string().min(1).optional(),
    fields: z.array(checklistFieldSchema),
    needsScreenshot: z.boolean(),
    result: checklistResultSchema,
    screenshots: z.array(checklistScreenshotSchema)
  })
  .strict();

export const checklistGroupSchema = z
  .object({
    id: z.string().min(1),
    key: z.string().min(1),
    title: z.string().min(1),
    risk: z.enum(ChecklistRiskValues).optional(),
    whenLabel: z.string().min(1).optional(),
    note: z.string().min(1).optional(),
    layout: z.enum(ChecklistLayoutValues),
    items: z.array(checklistItemSchema)
  })
  .strict();

export const checklistDetailSchema = z
  .object({
    id: z.string().min(1),
    slug: z.string().min(1),
    title: z.string().min(1),
    eyebrow: z.string().min(1).optional(),
    lede: z.string().min(1).optional(),
    tally: z.record(z.unknown()).optional(),
    banner: z.record(z.unknown()).optional(),
    footer: z.record(z.unknown()).optional(),
    status: z.enum(ChecklistStatusValues),
    roundId: z.string().uuid().optional(),
    submittedAt: isoDateTime.optional(),
    updatedAt: isoDateTime,
    groups: z.array(checklistGroupSchema)
  })
  .strict();

export const checklistSubmitResponseSchema = z
  .object({ submittedAt: isoDateTime })
  .strict();

export type ChecklistScreenshot = z.infer<typeof checklistScreenshotSchema>;
export type ChecklistResult = z.infer<typeof checklistResultSchema>;
export type ChecklistItem = z.infer<typeof checklistItemSchema>;
export type ChecklistGroup = z.infer<typeof checklistGroupSchema>;
export type ChecklistDetail = z.infer<typeof checklistDetailSchema>;
export type ChecklistSubmitResponse = z.infer<typeof checklistSubmitResponseSchema>;

export interface UpdateChecklistResultInput {
  readonly version: number;
  readonly status?: ChecklistResult["status"];
  readonly note?: string | null;
}
