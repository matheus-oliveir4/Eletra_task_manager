import { z } from "zod";
import { SEARCH_MAX_LENGTH, SEARCH_MIN_LENGTH } from "@/lib/search";
import { parseTaskNumber } from "@/lib/tasks";
import { idSchema } from "@/lib/validation/common";

/** Parâmetros de `GET /api/busca`: o termo, o projeto atual ou os dois. */
export const searchSchema = z
  .object({
    q: z
      .string()
      .trim()
      .min(SEARCH_MIN_LENGTH)
      .max(SEARCH_MAX_LENGTH)
      .optional(),
    projeto: idSchema.optional(),
  })
  .refine(({ q, projeto }) => q !== undefined || projeto !== undefined)
  .transform(({ q, projeto }) => ({
    q: q ?? null,
    number: q ? parseTaskNumber(q) : null,
    projectId: projeto ?? null,
  }));

export type SearchInput = z.infer<typeof searchSchema>;
