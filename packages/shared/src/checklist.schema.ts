import { z } from "zod";

import {
  ChecklistFieldToneValues,
  ChecklistItemResultStatus,
  ChecklistLayout,
  ChecklistLayoutValues,
  ChecklistRiskValues
} from "./enums.js";
import { jsonObjectSchema } from "./json.js";

export const CHECKLIST_LIMITS = {
  slugMaxLength: 120,
  titleMaxLength: 255,
  eyebrowMaxLength: 255,
  ledeMaxLength: 2000,
  requirementKeyMaxLength: 128,
  requirementTitleMaxLength: 200,
  groupKeyMaxLength: 32,
  groupsMaxLength: 40,
  itemKeyMaxLength: 64,
  itemsPerGroupMaxLength: 60,
  whenLabelMaxLength: 120,
  noteMaxLength: 2000,
  pathMaxLength: 500,
  fieldLabelMaxLength: 40,
  fieldTextMaxLength: 1000,
  fieldsMaxLength: 8,
  resultNoteMaxLength: 4000
} as const;

const nonEmptyString = (maxLength: number) => z.string().trim().min(1).max(maxLength);
const optionalNonEmptyString = (maxLength: number) => nonEmptyString(maxLength).optional();

/** slug 会进 URL，限制为小写字母数字与连字符。 */
export const checklistSlugSchema = nonEmptyString(CHECKLIST_LIMITS.slugMaxLength).regex(
  /^[a-z0-9][a-z0-9-]*$/u,
  "slug may only contain lowercase letters, digits and hyphens"
);

export const checklistFieldSchema = z
  .object({
    label: nonEmptyString(CHECKLIST_LIMITS.fieldLabelMaxLength),
    text: nonEmptyString(CHECKLIST_LIMITS.fieldTextMaxLength),
    tone: z.enum(ChecklistFieldToneValues).optional()
  })
  .strict();

export const checklistItemSchema = z
  .object({
    key: nonEmptyString(CHECKLIST_LIMITS.itemKeyMaxLength),
    title: nonEmptyString(CHECKLIST_LIMITS.titleMaxLength),
    path: optionalNonEmptyString(CHECKLIST_LIMITS.pathMaxLength),
    needsScreenshot: z.boolean().default(false),
    fields: z.array(checklistFieldSchema).min(1).max(CHECKLIST_LIMITS.fieldsMaxLength)
  })
  .strict();

export const checklistGroupSchema = z
  .object({
    key: nonEmptyString(CHECKLIST_LIMITS.groupKeyMaxLength),
    title: nonEmptyString(CHECKLIST_LIMITS.titleMaxLength),
    risk: z.enum(ChecklistRiskValues).optional(),
    whenLabel: optionalNonEmptyString(CHECKLIST_LIMITS.whenLabelMaxLength),
    note: optionalNonEmptyString(CHECKLIST_LIMITS.noteMaxLength),
    layout: z.enum(ChecklistLayoutValues).default(ChecklistLayout.Card),
    items: z.array(checklistItemSchema).min(1).max(CHECKLIST_LIMITS.itemsPerGroupMaxLength)
  })
  .strict();

export const checklistPushSchema = z
  .object({
    slug: checklistSlugSchema,
    title: nonEmptyString(CHECKLIST_LIMITS.titleMaxLength),
    eyebrow: optionalNonEmptyString(CHECKLIST_LIMITS.eyebrowMaxLength),
    lede: optionalNonEmptyString(CHECKLIST_LIMITS.ledeMaxLength),
    requirementKey: nonEmptyString(CHECKLIST_LIMITS.requirementKeyMaxLength),
    requirementTitle: optionalNonEmptyString(CHECKLIST_LIMITS.requirementTitleMaxLength),
    tally: jsonObjectSchema.optional(),
    banner: jsonObjectSchema.optional(),
    footer: jsonObjectSchema.optional(),
    groups: z.array(checklistGroupSchema).min(1).max(CHECKLIST_LIMITS.groupsMaxLength)
  })
  .strict()
  .superRefine((checklist, context) => {
    const seenGroupKeys = new Set<string>();
    // item key 是结构更新时保留结果的匹配键，必须在整份清单内唯一。
    const seenItemKeys = new Set<string>();

    checklist.groups.forEach((group, groupIndex) => {
      if (seenGroupKeys.has(group.key)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["groups", groupIndex, "key"],
          message: "group key must be unique within the checklist"
        });
      }
      seenGroupKeys.add(group.key);

      group.items.forEach((item, itemIndex) => {
        if (seenItemKeys.has(item.key)) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["groups", groupIndex, "items", itemIndex, "key"],
            message: "item key must be unique within the checklist"
          });
        }
        seenItemKeys.add(item.key);
      });
    });
  });

export type ChecklistField = z.infer<typeof checklistFieldSchema>;
export type ChecklistItemInput = z.infer<typeof checklistItemSchema>;
export type ChecklistGroupInput = z.infer<typeof checklistGroupSchema>;
export type ChecklistPushInput = z.infer<typeof checklistPushSchema>;

/** Compact feedback omits only passes with no evidence or comments. */
export function includeInFeedback(status: ChecklistItemResultStatus, note: string | undefined, screenshotCount: number): boolean {
  return status !== ChecklistItemResultStatus.Passed || !!note || screenshotCount > 0;
}
