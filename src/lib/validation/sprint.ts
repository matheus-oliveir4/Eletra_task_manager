import { z } from "zod";
import {
  idSchema,
  optionalDescriptionSchema,
  versionSchema,
} from "@/lib/validation/common";
import { idListSchema } from "@/lib/validation/workflow";

const sprintName = z
  .string()
  .trim()
  .min(1, "Informe o nome da sprint.")
  .max(80, "O nome deve ter no máximo 80 caracteres.");

const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Informe data e hora válidas.");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres.`)
    .optional()
    .transform((value) => (value ? value : null));

export const createSprintSchema = z.object({
  projectId: idSchema,
  name: sprintName,
  goal: optionalText(500),
  description: optionalDescriptionSchema,
  ownerId: idSchema,
  startsAt: localDateTime,
  endsAt: localDateTime,
});
export type CreateSprintInput = z.infer<typeof createSprintSchema>;

export const updateSprintSchema = createSprintSchema
  .omit({ projectId: true })
  .extend({ sprintId: idSchema, version: versionSchema });
export type UpdateSprintInput = z.infer<typeof updateSprintSchema>;

export const planTasksSchema = z.object({
  sprintId: idSchema,
  taskIds: idListSchema,
});
export type PlanTasksInput = z.infer<typeof planTasksSchema>;

export const moveTaskSprintSchema = z
  .object({
    taskId: idSchema,
    fromSprintId: idSchema,
    toSprintId: idSchema,
  })
  .refine((value) => value.fromSprintId !== value.toSprintId, {
    path: ["toSprintId"],
    message: "Escolha uma sprint diferente da atual.",
  });
export type MoveTaskSprintInput = z.infer<typeof moveTaskSprintSchema>;

export const reorderBacklogSchema = z.object({
  projectId: idSchema,
  taskId: idSchema,
  move: z.enum(["up", "down", "top"], "Movimento inválido."),
});
export type ReorderBacklogInput = z.infer<typeof reorderBacklogSchema>;

export const startSprintSchema = z.object({
  sprintId: idSchema,
  version: versionSchema,
  confirmLate: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});
export type StartSprintInput = z.infer<typeof startSprintSchema>;

/** `decisions`: "taskId:RETURN" ou "taskId:TRANSFER:sprintId", separados por vírgula. */
const decisionSchema = z
  .string()
  .transform((entry) => entry.split(":"))
  .pipe(
    z.union([
      z
        .tuple([idSchema, z.literal("RETURN")])
        .transform(([taskId]) => ({ taskId, kind: "RETURN" as const })),
      z
        .tuple([idSchema, z.literal("TRANSFER"), idSchema])
        .transform(([taskId, , sprintId]) => ({
          taskId,
          kind: "TRANSFER" as const,
          sprintId,
        })),
    ]),
  );

const decisionsSchema = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? "")
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean),
  )
  .pipe(z.array(decisionSchema).max(500));

export const closeSprintSchema = z.object({
  sprintId: idSchema,
  version: versionSchema,
  summary: z
    .string()
    .trim()
    .min(1, "Escreva o resumo do ciclo.")
    .max(2000, "Use no máximo 2000 caracteres."),
  decisions: decisionsSchema,
});
export type CloseSprintInput = z.infer<typeof closeSprintSchema>;

export const cancelSprintSchema = z.object({
  sprintId: idSchema,
  version: versionSchema,
  summary: optionalText(2000),
  decisions: decisionsSchema,
});
export type CancelSprintInput = z.infer<typeof cancelSprintSchema>;
