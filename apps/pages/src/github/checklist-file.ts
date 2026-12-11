import { ChecklistFieldToneValues, ChecklistLayoutValues, ChecklistRiskValues } from "@verify-home/shared";
import { z } from "zod";

const text = z.string().trim().min(1);

// More forgiving than the server: nothing checks the file before it reaches the repository, so
// whatever can still be shown is shown. Extra properties and unknown styles are ignored.
const checklistFileSchema = z
  .object({
    title: text,
    eyebrow: text.optional().catch(undefined),
    lede: text.optional().catch(undefined),
    banner: z.record(z.unknown()).optional().catch(undefined),
    footer: z.record(z.unknown()).optional().catch(undefined),
    groups: z
      .array(
        z.object({
          key: text,
          title: text,
          risk: z.enum(ChecklistRiskValues).optional().catch(undefined),
          whenLabel: text.optional().catch(undefined),
          note: text.optional().catch(undefined),
          layout: z.enum(ChecklistLayoutValues).catch("card"),
          items: z
            .array(
              z.object({
                key: text,
                title: text,
                path: text.optional().catch(undefined),
                needsScreenshot: z.boolean().catch(false),
                fields: z
                  .array(z.object({ label: text, text, tone: z.enum(ChecklistFieldToneValues).optional().catch(undefined) }))
                  .default([])
              })
            )
            .min(1)
        })
      )
      .min(1)
  })
  .superRefine((checklist, context) => {
    const seen = new Set<string>();
    for (const { key } of checklist.groups.flatMap((group) => group.items)) {
      if (seen.has(key)) context.addIssue({ code: "custom", message: `item key "${key}" is used twice` });
      seen.add(key);
    }
  });

export type ChecklistFile = z.infer<typeof checklistFileSchema>;
export type ChecklistFileItem = ChecklistFile["groups"][number]["items"][number];

/** Throws an error whose message tells the agent what to correct. */
export function parseChecklistFile(source: string): ChecklistFile {
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch (error) {
    throw new Error(`checklist.json: ${(error as Error).message}`);
  }
  const parsed = checklistFileSchema.safeParse(data);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 5).map((issue) => [issue.path.join("."), issue.message].filter(Boolean).join(": "));
    throw new Error(`checklist.json: ${issues.join("; ")}`);
  }
  return parsed.data;
}

/** Covers what the server covers: when one of these changes, an earlier result no longer counts. */
export function fingerprintItem(item: ChecklistFileItem): Promise<string> {
  return fingerprint(
    JSON.stringify([item.title, item.path ?? null, item.needsScreenshot, item.fields.map((field) => [field.label, field.text, field.tone ?? ""])])
  );
}

export async function fingerprint(source: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
  return Array.from(new Uint8Array(digest).subarray(0, 12), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
