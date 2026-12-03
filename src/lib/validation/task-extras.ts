import { z } from "zod";
import { CUSTOM_FIELD_TYPES, isSelectType } from "@/lib/custom-fields";
import { PROJECT_PRIORITIES, nameKey } from "@/lib/projects";
import {
  DEPENDENCY_EFFECTS,
  DEPENDENCY_KINDS,
  type DependencyEffect,
} from "@/lib/task-dependencies";
import { STATUS_COLORS } from "@/lib/tasks";
import { idSchema, versionSchema } from "@/lib/validation/common";
import { idListSchema, isSameOrderSet } from "@/lib/validation/workflow";

/** D25 e D26: limites por projeto e por campo. */
export const MAX_LABELS = 100;
export const MAX_FIELDS = 50;
export const MAX_FIELD_OPTIONS = 100;
export const MAX_TASK_LABELS = 30;
export const MAX_COPY_FIELDS = 50;

/** "a, b,c" → ["a", "b", "c"]; lista vazia permitida. */
const optionalIdList = (max: number, tooMany: string) =>
  z
    .string()
    .max(max * 65)
    .optional()
    .transform((value) =>
      (value ?? "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    )
    .pipe(
      z
        .array(idSchema)
        .max(max, tooMany)
        .refine(
          (ids) => new Set(ids).size === ids.length,
          "Há itens repetidos.",
        ),
    );

const labelNameSchema = z
  .string("Informe o nome da etiqueta.")
  .trim()
  .min(1, "Informe o nome da etiqueta.")
  .max(40, "O nome deve ter no máximo 40 caracteres.");

const fieldNameSchema = z
  .string("Informe o nome do campo.")
  .trim()
  .min(1, "Informe o nome do campo.")
  .max(60, "O nome deve ter no máximo 60 caracteres.");

const optionLabelSchema = z
  .string("Informe o rótulo da opção.")
  .trim()
  .min(1, "Informe o rótulo da opção.")
  .max(60, "A opção deve ter no máximo 60 caracteres.");

export const labelSchema = z.object({
  projectId: idSchema,
  name: labelNameSchema,
  color: z.enum(STATUS_COLORS, "Escolha uma cor."),
});
export type LabelInput = z.infer<typeof labelSchema>;

export const updateLabelSchema = labelSchema.extend({
  labelId: idSchema,
  version: versionSchema,
});
export type UpdateLabelInput = z.infer<typeof updateLabelSchema>;

/** Arquivar e restaurar etiqueta. */
export const labelVersionSchema = z.object({
  projectId: idSchema,
  labelId: idSchema,
  version: versionSchema,
});
export type LabelVersionInput = z.infer<typeof labelVersionSchema>;

/** D10: mesmo padrão de status e listas. */
export const reorderLabelsSchema = z
  .object({ projectId: idSchema, expected: idListSchema, order: idListSchema })
  .refine(isSameOrderSet, { path: ["order"], message: "Ordem inválida." });
export type ReorderLabelsInput = z.infer<typeof reorderLabelsSchema>;

/** Reordenar campos: mesma forma. */
export const reorderFieldsSchema = reorderLabelsSchema;
export type ReorderFieldsInput = ReorderLabelsInput;

/** Rótulos das opções, um por linha (rótulo pode ter vírgula); linhas vazias são ignoradas. */
const optionLinesSchema = z
  .string()
  .max(MAX_FIELD_OPTIONS * 62)
  .optional()
  .transform((value) =>
    (value ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
  )
  .pipe(
    z
      .array(optionLabelSchema)
      .max(
        MAX_FIELD_OPTIONS,
        `Um campo tem no máximo ${MAX_FIELD_OPTIONS} opções.`,
      )
      .superRefine((labels, ctx) => {
        const seen = new Set<string>();
        for (const label of labels) {
          const key = nameKey(label);
          if (seen.has(key)) {
            ctx.addIssue({
              code: "custom",
              message: `A opção “${label}” está repetida.`,
            });
            return;
          }
          seen.add(key);
        }
      }),
  );

export const fieldSchema = z
  .object({
    projectId: idSchema,
    name: fieldNameSchema,
    type: z.enum(CUSTOM_FIELD_TYPES, "Escolha o tipo do campo."),
    options: optionLinesSchema,
  })
  .refine((data) => isSelectType(data.type) || data.options.length === 0, {
    path: ["options"],
    message: "Só campos de seleção têm opções.",
  });
export type FieldInput = z.infer<typeof fieldSchema>;

/** O tipo não muda depois de criado (D26); só o nome. */
export const updateFieldSchema = z.object({
  projectId: idSchema,
  fieldId: idSchema,
  version: versionSchema,
  name: fieldNameSchema,
});
export type UpdateFieldInput = z.infer<typeof updateFieldSchema>;

export const setFieldActiveSchema = z.object({
  projectId: idSchema,
  fieldId: idSchema,
  version: versionSchema,
  active: z.enum(["true", "false"]).transform((value) => value === "true"),
});
export type SetFieldActiveInput = z.infer<typeof setFieldActiveSchema>;

export const fieldOptionSchema = z.object({
  projectId: idSchema,
  fieldId: idSchema,
  label: optionLabelSchema,
});
export type FieldOptionInput = z.infer<typeof fieldOptionSchema>;

/** Arquivar e restaurar opção. */
export const optionVersionSchema = z.object({
  projectId: idSchema,
  fieldId: idSchema,
  optionId: idSchema,
  version: versionSchema,
});
export type OptionVersionInput = z.infer<typeof optionVersionSchema>;

export const updateOptionSchema = optionVersionSchema.extend({
  label: optionLabelSchema,
});
export type UpdateOptionInput = z.infer<typeof updateOptionSchema>;

export const reorderOptionsSchema = z
  .object({
    projectId: idSchema,
    fieldId: idSchema,
    expected: idListSchema,
    order: idListSchema,
  })
  .refine(isSameOrderSet, { path: ["order"], message: "Ordem inválida." });
export type ReorderOptionsInput = z.infer<typeof reorderOptionsSchema>;

/** D29: copia definições de outro projeto. */
export const copyFieldsSchema = z
  .object({
    projectId: idSchema,
    sourceProjectId: z
      .string("Escolha o projeto de origem.")
      .min(1, "Escolha o projeto de origem.")
      .max(64, "Escolha o projeto de origem."),
    fieldIds: optionalIdList(
      MAX_COPY_FIELDS,
      `Escolha no máximo ${MAX_COPY_FIELDS} campos.`,
    ).refine((ids) => ids.length > 0, "Escolha ao menos um campo."),
  })
  .refine((data) => data.sourceProjectId !== data.projectId, {
    path: ["sourceProjectId"],
    message: "Escolha outro projeto.",
  });
export type CopyFieldsInput = z.infer<typeof copyFieldsSchema>;

/** O conjunto completo de etiquetas da tarefa (substitui o anterior). */
export const taskLabelsSchema = z.object({
  taskId: idSchema,
  version: versionSchema,
  labelIds: optionalIdList(
    MAX_TASK_LABELS,
    `Uma tarefa tem no máximo ${MAX_TASK_LABELS} etiquetas.`,
  ),
});
export type TaskLabelsInput = z.infer<typeof taskLabelsSchema>;

/**
 * Valor bruto do campo; o serviço valida pelo tipo do campo (`parseFieldValue`). Seleção múltipla
 * vem com os ids separados por vírgula.
 */
export const taskFieldValueSchema = z.object({
  taskId: idSchema,
  version: versionSchema,
  fieldId: idSchema,
  value: z.string().max(2000, "Valor longo demais.").default(""),
});
export type TaskFieldValueInput = z.infer<typeof taskFieldValueSchema>;

/** "Aguarda" (a outra é a predecessora) ou "Libera" (a outra é a sucessora). */
export const DEPENDENCY_DIRECTIONS = ["waits", "releases"] as const;
export type DependencyDirection = (typeof DEPENDENCY_DIRECTIONS)[number];

const OTHER_TASK_REQUIRED = "Escolha a tarefa.";

/** D20: `BLOCKS` exige efeito; `RELATED` não tem efeito nem direção. */
export const addDependencySchema = z
  .object({
    taskId: idSchema,
    otherTaskId: z
      .string(OTHER_TASK_REQUIRED)
      .min(1, OTHER_TASK_REQUIRED)
      .max(64, OTHER_TASK_REQUIRED),
    kind: z.enum(DEPENDENCY_KINDS, "Escolha o tipo."),
    direction: z
      .enum(DEPENDENCY_DIRECTIONS, "Escolha a direção.")
      .default("waits"),
    effect: z
      .union([z.literal(""), z.enum(DEPENDENCY_EFFECTS)], "Escolha o efeito.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.otherTaskId === data.taskId)
      ctx.addIssue({
        code: "custom",
        path: ["otherTaskId"],
        message: "Escolha outra tarefa.",
      });
    if (data.kind === "BLOCKS" && !data.effect)
      ctx.addIssue({
        code: "custom",
        path: ["effect"],
        message: "Escolha o efeito.",
      });
  })
  .transform((data) => ({
    taskId: data.taskId,
    otherTaskId: data.otherTaskId,
    kind: data.kind,
    direction: data.kind === "BLOCKS" ? data.direction : ("waits" as const),
    effect: data.kind === "BLOCKS" ? (data.effect as DependencyEffect) : null,
  }));
export type AddDependencyInput = z.infer<typeof addDependencySchema>;

/** `taskId` é a tarefa da página (uma das duas pontas). */
export const removeDependencySchema = z.object({
  taskId: idSchema,
  dependencyId: idSchema,
  version: versionSchema,
});
export type RemoveDependencyInput = z.infer<typeof removeDependencySchema>;

/** Caixa de seleção ("on" marcada, ausente desmarcada) ou booleano das chamadas diretas. */
const checkboxSchema = z
  .union([z.boolean(), z.literal("on")], "Valor inválido.")
  .optional()
  .transform((value) => value === true || value === "on");

/** D30: duplicar a tarefa, com a subárvore se marcado. */
export const duplicateTaskSchema = z.object({
  taskId: idSchema,
  includeSubtasks: checkboxSchema,
});
export type DuplicateTaskInput = z.infer<typeof duplicateTaskSchema>;

/** D31: até 100 tarefas por lote. */
export const MAX_BATCH = 100;

export const BATCH_ACTIONS = [
  "status",
  "assignee",
  "priority",
  "list",
  "addLabels",
  "removeLabels",
  "archive",
] as const;
export type BatchAction = (typeof BATCH_ACTIONS)[number];

const BATCH_ITEM = /^([^:,\s]{1,64}):(\d{1,10})$/;

/** "id:versão,id:versão": cada tarefa com a versão vista na tela (AC-20). */
const batchItemsSchema = z
  .string("Selecione ao menos uma tarefa.")
  .max(MAX_BATCH * 2 * 80, `Selecione no máximo ${MAX_BATCH} tarefas.`)
  .transform((value, ctx) => {
    const parts = value.split(",").filter(Boolean);
    const items: { taskId: string; version: number }[] = [];
    for (const part of parts) {
      const match = BATCH_ITEM.exec(part.trim());
      const version = versionSchema.safeParse(match?.[2]);
      if (!match || !version.success) {
        ctx.addIssue({ code: "custom", message: "Seleção inválida." });
        return z.NEVER;
      }
      items.push({ taskId: match[1], version: version.data });
    }
    return items;
  })
  .pipe(
    z
      .array(z.object({ taskId: idSchema, version: z.number() }))
      .min(1, "Selecione ao menos uma tarefa.")
      .max(MAX_BATCH, `Selecione no máximo ${MAX_BATCH} tarefas.`)
      .refine(
        (items) =>
          new Set(items.map((item) => item.taskId)).size === items.length,
        "Há tarefas repetidas.",
      ),
  );

const requiredId = (message: string) =>
  z.string(message).min(1, message).max(64, message);

const batchLabelIds = optionalIdList(
  MAX_TASK_LABELS,
  `Escolha no máximo ${MAX_TASK_LABELS} etiquetas.`,
).refine((ids) => ids.length > 0, "Escolha ao menos uma etiqueta.");

const batchBase = { projectId: idSchema, items: batchItemsSchema };

/** D31: uma ação por lote; o valor depende da ação. Lote não muda datas. */
export const batchSchema = z.discriminatedUnion(
  "action",
  [
    z.object({
      ...batchBase,
      action: z.literal("status"),
      statusId: requiredId("Escolha um status."),
    }),
    z.object({
      ...batchBase,
      action: z.literal("assignee"),
      assigneeId: z
        .union([z.literal("").transform(() => null), idSchema])
        .optional()
        .transform((value) => value ?? null),
    }),
    z.object({
      ...batchBase,
      action: z.literal("priority"),
      priority: z.enum(PROJECT_PRIORITIES, "Escolha uma prioridade válida."),
    }),
    z.object({
      ...batchBase,
      action: z.literal("list"),
      listId: requiredId("Escolha uma lista."),
    }),
    z.object({
      ...batchBase,
      action: z.literal("addLabels"),
      labelIds: batchLabelIds,
    }),
    z.object({
      ...batchBase,
      action: z.literal("removeLabels"),
      labelIds: batchLabelIds,
    }),
    z.object({ ...batchBase, action: z.literal("archive") }),
  ],
  { error: "Escolha uma ação." },
);
export type BatchInput = z.infer<typeof batchSchema>;
