import { z } from "zod";
import { STATUS_CATEGORIES, STATUS_COLORS } from "@/lib/tasks";
import { idSchema, versionSchema } from "@/lib/validation/common";

const statusNameSchema = z
  .string()
  .trim()
  .min(1, "Informe o nome do status.")
  .max(40, "O nome deve ter no máximo 40 caracteres.");

const listNameSchema = z
  .string()
  .trim()
  .min(1, "Informe o nome da lista.")
  .max(60, "O nome deve ter no máximo 60 caracteres.");

export const createStatusSchema = z.object({
  projectId: idSchema,
  name: statusNameSchema,
  color: z.enum(STATUS_COLORS, "Escolha uma cor."),
  category: z.enum(STATUS_CATEGORIES, "Escolha a categoria."),
});
export type CreateStatusInput = z.infer<typeof createStatusSchema>;

export const updateStatusSchema = createStatusSchema.extend({
  statusId: idSchema,
  version: versionSchema,
});
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;

export const removeStatusSchema = z
  .object({
    projectId: idSchema,
    statusId: idSchema,
    targetStatusId: z
      .string("Escolha o status que receberá as tarefas.")
      .min(1, "Escolha o status que receberá as tarefas.")
      .max(64),
  })
  .refine((data) => data.statusId !== data.targetStatusId, {
    path: ["targetStatusId"],
    message: "Escolha outro status para receber as tarefas.",
  });
export type RemoveStatusInput = z.infer<typeof removeStatusSchema>;

/** Máximo de status, listas ou itens de checklist reordenáveis num conjunto. */
export const MAX_ORDERED_ITEMS = 100;

/** "a, b,c" → ["a", "b", "c"]; de 1 a 100 ids. */
export const idListSchema = z
  .string()
  .transform((value) =>
    value
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  )
  .pipe(z.array(idSchema).min(1).max(MAX_ORDERED_ITEMS));

/** D10: a ordem nova tem exatamente os mesmos ids da ordem esperada, sem repetição. */
export function isSameOrderSet({
  expected,
  order,
}: {
  expected: string[];
  order: string[];
}): boolean {
  const set = new Set(order);
  return (
    set.size === order.length &&
    new Set(expected).size === expected.length &&
    expected.length === order.length &&
    expected.every((id) => set.has(id))
  );
}

export const reorderSchema = z
  .object({ projectId: idSchema, expected: idListSchema, order: idListSchema })
  .refine(isSameOrderSet, { path: ["order"], message: "Ordem inválida." });
export type ReorderInput = z.infer<typeof reorderSchema>;

export const createListSchema = z.object({
  projectId: idSchema,
  name: listNameSchema,
});
export type CreateListInput = z.infer<typeof createListSchema>;

export const updateListSchema = createListSchema.extend({
  listId: idSchema,
  version: versionSchema,
});
export type UpdateListInput = z.infer<typeof updateListSchema>;

export const listVersionSchema = z.object({
  projectId: idSchema,
  listId: idSchema,
  version: versionSchema,
});
export type ListVersionInput = z.infer<typeof listVersionSchema>;
