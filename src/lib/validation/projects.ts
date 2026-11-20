import { z } from "zod";
import {
  PROJECT_PRIORITIES,
  PROJECT_STATUSES,
  type ProjectStatus,
} from "@/lib/projects";
import { idSchema, versionSchema } from "@/lib/validation/common";

/** Texto longo opcional (descrição, objetivo, escopo); vazio ou só espaços vira null. */
const optionalLongText = (label: string) =>
  z
    .string()
    .trim()
    .max(4000, `${label} deve ter no máximo 4000 caracteres.`)
    .optional()
    .transform((value) => (value ? value : null));

/** Data opcional AAAA-MM-DD (dia válido no calendário); vazia vira null. */
const optionalDate = z
  .union([
    z.literal("").transform(() => null),
    z.iso.date("Informe uma data válida."),
  ])
  .optional()
  .transform((value) => value ?? null);

const optionalId = z
  .union([z.literal("").transform(() => null), idSchema])
  .optional()
  .transform((value) => value ?? null);

const SPACE_REQUIRED = "Escolha um espaço.";

const projectFieldsObject = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Informe um nome com ao menos 2 caracteres.")
    .max(120, "O nome deve ter no máximo 120 caracteres."),
  description: optionalLongText("A descrição"),
  objective: optionalLongText("O objetivo"),
  scope: optionalLongText("O escopo"),
  spaceId: z
    .string(SPACE_REQUIRED)
    .min(1, SPACE_REQUIRED)
    .max(64, SPACE_REQUIRED),
  folderId: optionalId,
  plannedStart: optionalDate,
  plannedEnd: optionalDate,
  priority: z.enum(PROJECT_PRIORITIES, "Escolha uma prioridade válida."),
  status: z.enum(PROJECT_STATUSES, "Escolha uma situação válida."),
});

/** O término previsto não pode ser anterior ao início (datas ISO se comparam como texto). */
function withDateOrder<
  T extends z.ZodType<{
    plannedStart: string | null;
    plannedEnd: string | null;
  }>,
>(schema: T) {
  return schema.refine(
    (data) =>
      !data.plannedStart ||
      !data.plannedEnd ||
      data.plannedEnd >= data.plannedStart,
    {
      message: "O término previsto não pode ser anterior ao início.",
      path: ["plannedEnd"],
    },
  );
}

export const projectFieldsSchema = withDateOrder(projectFieldsObject);

export const createProjectSchema = projectFieldsSchema;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = withDateOrder(
  projectFieldsObject.extend({ projectId: idSchema, version: versionSchema }),
);
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const changeManagerSchema = z.object({
  projectId: idSchema,
  version: versionSchema,
  managerId: z
    .string("Escolha o novo gestor.")
    .min(1, "Escolha o novo gestor.")
    .max(64),
});
export type ChangeManagerInput = z.infer<typeof changeManagerSchema>;

export const projectVersionSchema = z.object({
  projectId: idSchema,
  version: versionSchema,
});
export type ProjectVersionInput = z.infer<typeof projectVersionSchema>;

export type ProjectListFilters = {
  q?: string;
  spaceId?: string;
  status?: ProjectStatus;
  archived: boolean;
};

const searchParam = z.string().trim().max(100);
const statusParam = z.enum(PROJECT_STATUSES);

/** Search params podem conter arrays ou valores externos inválidos. Cada filtro falha isoladamente. */
export function parseProjectListFilters(
  input: Record<string, unknown>,
): ProjectListFilters {
  const q = searchParam.safeParse(input.q);
  const spaceId = idSchema.safeParse(input.espaco);
  const status = statusParam.safeParse(input.situacao);
  return {
    ...(q.success && q.data ? { q: q.data } : {}),
    ...(spaceId.success ? { spaceId: spaceId.data } : {}),
    ...(status.success ? { status: status.data } : {}),
    archived: input.arquivados === "1",
  };
}
