import { z } from "zod";

const isoDateTime = z.string().datetime({ offset: true });

export const projectArchiveItemSchema = z
  .object({
    id: z.string().min(1),
    slug: z.string().min(1),
    name: z.string().min(1),
    description: z.string().min(1).optional(),
    runCount: z.number().int().nonnegative(),
    screenshotCount: z.number().int().nonnegative(),
    latestRunAt: isoDateTime.optional()
  })
  .strict();

export const projectArchiveResponseSchema = z
  .object({ data: z.array(projectArchiveItemSchema) })
  .strict();

export type ProjectArchiveItem = z.infer<typeof projectArchiveItemSchema>;
export type ProjectArchiveResponse = z.infer<typeof projectArchiveResponseSchema>;
