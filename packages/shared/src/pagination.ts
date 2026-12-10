import { z } from "zod";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export const paginationRequestSchema = z
  .object({
    page: z.number().int().min(1).default(1),
    pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    cursor: z.string().min(1).max(512).optional()
  })
  .strict();

export const pageInfoSchema = z
  .object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE),
    total: z.number().int().min(0).optional(),
    hasNextPage: z.boolean(),
    nextCursor: z.string().min(1).max(512).optional()
  })
  .strict();

export const paginatedResponseSchema = <TItem extends z.ZodTypeAny>(itemSchema: TItem) =>
  z
    .object({
      data: z.array(itemSchema),
      pageInfo: pageInfoSchema
    })
    .strict();

export type PaginationRequest = z.input<typeof paginationRequestSchema>;
export type NormalizedPaginationRequest = z.output<typeof paginationRequestSchema>;
export type PageInfo = z.infer<typeof pageInfoSchema>;

export interface PaginatedResponse<TItem> {
  readonly data: readonly TItem[];
  readonly pageInfo: PageInfo;
}
