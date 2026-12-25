import { z } from "zod";
import { PROJECT_PRIORITIES, type ProjectPriority } from "@/lib/projects";
import { TASK_TYPES, hoursToMinutes } from "@/lib/tasks";
import { idSchema, versionSchema } from "@/lib/validation/common";
import { idListSchema, isSameOrderSet } from "@/lib/validation/workflow";

export const ESTIMATE_MESSAGE = "Use horas com até duas casas, como 1,5.";

/** Texto longo opcional; vazio ou só espaços vira null. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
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

/** Horas como texto ("1,5") em minutos, arredondadas ao minuto; vazio vira null. */
const estimateSchema = z
  .string()
  .trim()
  .optional()
  .transform((value, ctx) => {
    if (!value) return null;
    const minutes = hoursToMinutes(value);
    if (minutes === null) {
      ctx.addIssue({ code: "custom", message: ESTIMATE_MESSAGE });
      return z.NEVER;
    }
    return minutes;
  });

/** Limite do título da tarefa (o duplicar encurta o título da cópia para caber o sufixo). */
export const TASK_TITLE_MAX = 200;

const titleSchema = z
  .string("Informe o título.")
  .trim()
  .min(1, "Informe o título.")
  .max(
    TASK_TITLE_MAX,
    `O título deve ter no máximo ${TASK_TITLE_MAX} caracteres.`,
  );

const taskFieldsObject = z.object({
  title: titleSchema,
  description: optionalText(
    10_000,
    "A descrição deve ter no máximo 10.000 caracteres.",
  ),
  type: z.enum(TASK_TYPES, "Escolha um tipo válido.").default("ACTIVITY"),
  acceptanceCriteria: optionalText(
    5_000,
    "Os critérios de aceite devem ter no máximo 5.000 caracteres.",
  ),
  priority: z
    .enum(PROJECT_PRIORITIES, "Escolha uma prioridade válida.")
    .default("MEDIUM"),
  startDate: optionalDate,
  dueDate: optionalDate,
  estimate: estimateSchema,
});

export const DUE_BEFORE_START_MESSAGE =
  "O vencimento não pode ser anterior ao início.";

/** O vencimento não pode ser anterior ao início (datas ISO se comparam como texto). */
function withDateOrder<
  T extends z.ZodType<{ startDate: string | null; dueDate: string | null }>,
>(schema: T) {
  return schema.refine(
    (data) =>
      !data.startDate || !data.dueDate || data.dueDate >= data.startDate,
    {
      message: DUE_BEFORE_START_MESSAGE,
      path: ["dueDate"],
    },
  );
}

export const taskFieldsSchema = withDateOrder(
  taskFieldsObject.extend({ assigneeId: optionalId }),
);

const LIST_REQUIRED = "Escolha uma lista.";

const PARENT_INVALID = "Tarefa principal inválida.";

/** Número da tarefa principal, quando é subtarefa; vazio vira null. */
const parentNumberSchema = z
  .string(PARENT_INVALID)
  .trim()
  .optional()
  .transform((value, ctx) => {
    if (!value) return null;
    const number = /^\d{1,9}$/.test(value) ? Number(value) : 0;
    if (number > 0) return number;
    ctx.addIssue({ code: "custom", message: PARENT_INVALID });
    return z.NEVER;
  });

export const createTaskSchema = withDateOrder(
  taskFieldsObject.extend({
    assigneeId: optionalId,
    projectId: idSchema,
    listId: optionalId,
    parentNumber: parentNumberSchema,
  }),
).refine((data) => data.parentNumber !== null || data.listId !== null, {
  message: LIST_REQUIRED,
  path: ["listId"],
});
export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const quickCreateSchema = z.object({
  projectId: idSchema,
  listId: z.string(LIST_REQUIRED).min(1, LIST_REQUIRED).max(64, LIST_REQUIRED),
  title: titleSchema,
});
export type QuickCreateInput = z.infer<typeof quickCreateSchema>;

/** D24: confirma o vencimento depois do início de sucessoras. */
const confirmImpactSchema = z
  .enum(["", "true"])
  .optional()
  .transform((value) => value === "true");

/** A lista só vale para a tarefa principal; na subtarefa o serviço ignora o campo (D5). */
export const updateTaskSchema = withDateOrder(
  taskFieldsObject.extend({
    taskId: idSchema,
    version: versionSchema,
    listId: optionalId,
    confirmImpact: confirmImpactSchema,
  }),
);
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const assignSchema = z.object({
  taskId: idSchema,
  version: versionSchema,
  assigneeId: optionalId,
});
export type AssignInput = z.infer<typeof assignSchema>;

export const priorityChangeSchema = z.object({
  taskId: idSchema,
  version: versionSchema,
  priority: z.enum(PROJECT_PRIORITIES, "Escolha uma prioridade válida."),
});
export type PriorityChangeInput = z.infer<typeof priorityChangeSchema>;

/** O campo é obrigatório no envio: vazio tira a data, ausente é erro. */
export const dueDateChangeSchema = z.object({
  taskId: idSchema,
  version: versionSchema,
  dueDate: z.union(
    [
      z.literal("").transform(() => null),
      z.iso.date("Informe uma data válida."),
    ],
    "Informe uma data válida.",
  ),
  confirmImpact: confirmImpactSchema,
});
export type DueDateChangeInput = z.infer<typeof dueDateChangeSchema>;

/** Sem `version`: adicionar e remover são idempotentes (repetido → DUPLICATE; ausente → NOT_FOUND). */
export const collaboratorSchema = z.object({
  taskId: idSchema,
  userId: z
    .string("Escolha uma pessoa.")
    .min(1, "Escolha uma pessoa.")
    .max(64, "Escolha uma pessoa."),
});
export type CollaboratorInput = z.infer<typeof collaboratorSchema>;

export const statusChangeSchema = z.object({
  taskId: idSchema,
  version: versionSchema,
  statusId: z
    .string("Escolha um status.")
    .min(1, "Escolha um status.")
    .max(64, "Escolha um status."),
});
export type StatusChangeInput = z.infer<typeof statusChangeSchema>;

const checklistTextSchema = z
  .string("Informe o texto do item.")
  .trim()
  .min(1, "Informe o texto do item.")
  .max(500, "O item deve ter no máximo 500 caracteres.");

export const checklistItemSchema = z.object({
  taskId: idSchema,
  text: checklistTextSchema,
});
export type ChecklistItemInput = z.infer<typeof checklistItemSchema>;

const itemVersionObject = z.object({
  itemId: idSchema,
  version: versionSchema,
});

export const updateChecklistItemSchema = itemVersionObject.extend({
  text: checklistTextSchema,
});
export type UpdateChecklistItemInput = z.infer<
  typeof updateChecklistItemSchema
>;

/** O formulário envia o estado novo do item ("true" marca, "false" desmarca). */
export const toggleChecklistItemSchema = itemVersionObject.extend({
  done: z.enum(["true", "false"]).transform((value) => value === "true"),
});
export type ToggleChecklistItemInput = z.infer<
  typeof toggleChecklistItemSchema
>;

export const removeChecklistItemSchema = itemVersionObject;
export const convertItemSchema = itemVersionObject;
export type ChecklistItemVersionInput = z.infer<typeof itemVersionObject>;

export const reorderChecklistSchema = z
  .object({ taskId: idSchema, expected: idListSchema, order: idListSchema })
  .refine(isSameOrderSet, { path: ["order"], message: "Ordem inválida." });
export type ReorderChecklistInput = z.infer<typeof reorderChecklistSchema>;

export const blockSchema = z.object({
  taskId: idSchema,
  version: versionSchema,
  reason: z
    .string("Informe o motivo do bloqueio.")
    .trim()
    .min(1, "Informe o motivo do bloqueio.")
    .max(500, "O motivo deve ter no máximo 500 caracteres."),
  /** Quem resolve o bloqueio (D11); vazio vira null. */
  ownerId: optionalId,
});
export type BlockInput = z.infer<typeof blockSchema>;

export const unblockSchema = z.object({
  taskId: idSchema,
  version: versionSchema,
  note: optionalText(500, "A observação deve ter no máximo 500 caracteres."),
});
export type UnblockInput = z.infer<typeof unblockSchema>;

/** Arquivar e restaurar (D15). */
export const archiveTaskSchema = z.object({
  taskId: idSchema,
  version: versionSchema,
});
export type ArchiveTaskInput = z.infer<typeof archiveTaskSchema>;

export type TaskGroupBy = "list" | "status" | "sprint";

export type TaskListFilters = {
  q?: string;
  listId?: string;
  /** "me" = o próprio ator; "none" = sem responsável; senão, id da pessoa. */
  assignee?: string;
  statusId?: string;
  /** Sprint em que a tarefa está (participação aberta): id, ou "backlog" para as sem sprint. */
  sprint?: string;
  priority?: ProjectPriority;
  dueFrom?: string;
  dueTo?: string;
  blocked: boolean;
  /** D23: com predecessora `BLOCKS` pendente, de qualquer efeito. */
  waiting: boolean;
  overdue: boolean;
  archived: boolean;
  groupBy: TaskGroupBy;
  /** Visão atual (`visao`, ex.: "quadro"), repetida nos envios da barra; só texto minúsculo curto. */
  view?: string;
  /** Qualquer das etiquetas (R2). */
  labelIds?: string[];
  /** Campo de seleção (contém a opção) ou caixa de seleção ("true") (R3). */
  fieldFilters?: Array<{ fieldId: string; value: string }>;
};

const searchParam = z.string().trim().max(100);
const dateParam = z.iso.date();
const priorityParam = z.enum(PROJECT_PRIORITIES);

function assigneeParam(value: unknown): string | undefined {
  if (value === "eu") return "me";
  if (value === "nenhum") return "none";
  const id = idSchema.safeParse(value);
  return id.success ? id.data : undefined;
}

/** Inverso de `assigneeParam`: valor do parâmetro `resp` para o responsável do filtro. */
export function assigneeToParam(assignee: string | undefined): string {
  return assignee === "me"
    ? "eu"
    : assignee === "none"
      ? "nenhum"
      : (assignee ?? "");
}

const viewParam = z.string().regex(/^[a-z]{1,20}$/);

const MAX_LABEL_FILTERS = 30;
const MAX_FIELD_FILTERS = 10;
const FIELD_PARAM = "campo.";

/** `etiqueta=a&etiqueta=b` ou `etiqueta=a,b`; ids inválidos ignorados, sem repetir. */
function labelParam(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : [value];
  const ids = raw
    .flatMap((item) => (typeof item === "string" ? item.split(",") : []))
    .map((id) => id.trim())
    .filter((id) => idSchema.safeParse(id).success);
  return [...new Set(ids)].slice(0, MAX_LABEL_FILTERS);
}

/** `campo.<fieldId>=<optionId | true>`; o serviço confere se o campo e a opção valem no projeto. */
function fieldParams(
  input: Record<string, unknown>,
): Array<{ fieldId: string; value: string }> {
  return Object.entries(input)
    .filter(([key]) => key.startsWith(FIELD_PARAM))
    .map(([key, value]) => ({ fieldId: key.slice(FIELD_PARAM.length), value }))
    .filter(
      (entry): entry is { fieldId: string; value: string } =>
        idSchema.safeParse(entry.fieldId).success &&
        idSchema.safeParse(entry.value).success,
    )
    .slice(0, MAX_FIELD_FILTERS);
}

/** Search params podem conter arrays ou valores externos inválidos. Cada filtro falha isoladamente. */
export function parseTaskListFilters(
  input: Record<string, unknown>,
): TaskListFilters {
  const q = searchParam.safeParse(input.q);
  const listId = idSchema.safeParse(input.lista);
  const statusId = idSchema.safeParse(input.status);
  const sprint =
    input.sprint === "backlog"
      ? { success: true as const, data: "backlog" }
      : idSchema.safeParse(input.sprint);
  const priority = priorityParam.safeParse(input.prioridade);
  const dueFrom = dateParam.safeParse(input.de);
  const dueTo = dateParam.safeParse(input.ate);
  const assignee = assigneeParam(input.resp);
  const labelIds = labelParam(input.etiqueta);
  const fieldFilters = fieldParams(input);
  const view = viewParam.safeParse(input.visao);
  return {
    ...(q.success && q.data ? { q: q.data } : {}),
    ...(listId.success ? { listId: listId.data } : {}),
    ...(assignee ? { assignee } : {}),
    ...(statusId.success ? { statusId: statusId.data } : {}),
    ...(sprint.success ? { sprint: sprint.data } : {}),
    ...(priority.success ? { priority: priority.data } : {}),
    ...(dueFrom.success ? { dueFrom: dueFrom.data } : {}),
    ...(dueTo.success ? { dueTo: dueTo.data } : {}),
    blocked: input.bloqueadas === "1",
    waiting: input.aguardando === "1",
    overdue: input.atrasadas === "1",
    archived: input.arquivadas === "1",
    // No quadro o padrão é status (colunas do fluxo); `agrupar=list` pede colunas por lista.
    groupBy:
      input.agrupar === "sprint"
        ? "sprint"
        : input.agrupar === "status" ||
            (input.agrupar !== "list" && view.success && view.data === "quadro")
          ? "status"
          : "list",
    ...(view.success ? { view: view.data } : {}),
    ...(labelIds.length > 0 ? { labelIds } : {}),
    ...(fieldFilters.length > 0 ? { fieldFilters } : {}),
  };
}
