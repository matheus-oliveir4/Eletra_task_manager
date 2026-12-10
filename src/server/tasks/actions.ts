"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { batchSummary, type BatchResult } from "@/lib/task-batch";
import { formatTaskNumber } from "@/lib/tasks";
import {
  archiveTaskSchema,
  assignSchema,
  blockSchema,
  checklistItemSchema,
  collaboratorSchema,
  convertItemSchema,
  createTaskSchema,
  dueDateChangeSchema,
  priorityChangeSchema,
  quickCreateSchema,
  removeChecklistItemSchema,
  reorderChecklistSchema,
  statusChangeSchema,
  toggleChecklistItemSchema,
  unblockSchema,
  updateChecklistItemSchema,
  updateTaskSchema,
} from "@/lib/validation/tasks";
import {
  addDependencySchema,
  batchSchema,
  duplicateTaskSchema,
  removeDependencySchema,
  taskFieldValueSchema,
  taskLabelsSchema,
} from "@/lib/validation/task-extras";
import {
  formValues,
  toErrorState,
  validationError,
} from "@/server/action-utils";
import { requireUser } from "@/server/auth/session";
import type { Actor } from "@/server/authz/policy";
import {
  addChecklistItem,
  convertChecklistItem,
  removeChecklistItem,
  reorderChecklist,
  toggleChecklistItem,
  updateChecklistItem,
} from "@/server/tasks/checklist";
import { addDependency, removeDependency } from "@/server/tasks/dependencies";
import { batchUpdate } from "@/server/tasks/batch";
import type { DateImpact } from "@/server/tasks/dependencies";
import { duplicateTask } from "@/server/tasks/duplicate";
import { setTaskFieldValue } from "@/server/tasks/fields";
import { setTaskLabels } from "@/server/tasks/labels";
import {
  addCollaborator,
  archiveTask,
  assignTask,
  blockTask,
  changeTaskStatus,
  createTask,
  patchTask,
  quickCreateTask,
  removeCollaborator,
  restoreTask,
  unblockTask,
  updateTask,
  type TaskRef,
} from "@/server/tasks/mutations";

/**
 * D19: a visão geral, a lista e os detalhes do projeto (inclusive o da principal, que mostra o
 * consolidado) ficam abaixo de /projetos/[id]; revalidar o layout cobre todos.
 */
function revalidateTasks(projectId: string) {
  revalidatePath(`/projetos/${projectId}`, "layout");
}

/**
 * Sessão → Zod → serviço → revalidação → FormState. D24: quando o serviço devolve as tarefas afetadas,
 * nada foi gravado e a tela pede a confirmação.
 */
async function run<S extends z.ZodType>(
  formData: FormData,
  schema: S,
  service: (actor: Actor, input: z.output<S>) => Promise<TaskRef | DateImpact>,
  message: (ref: TaskRef) => string,
): Promise<FormState<{ number: number }>> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = schema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    const ref = await service(actor, parsed.data);
    if ("affected" in ref) return { ...ref, values };
    revalidateTasks(ref.projectId);
    return {
      status: "success",
      message: message(ref),
      data: { number: ref.number },
    };
  } catch (error) {
    return toErrorState(error, values);
  }
}

/** Formulário completo; em caso de sucesso abre o detalhe da tarefa criada. */
export async function createTaskAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = createTaskSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  let created: { number: number };
  try {
    created = await createTask(actor, parsed.data);
    revalidateTasks(parsed.data.projectId);
  } catch (error) {
    return toErrorState(error, values);
  }
  // Fora do try: o redirect lança NEXT_REDIRECT.
  redirect(`/projetos/${parsed.data.projectId}/tarefas/${created.number}`);
}

export async function quickCreateTaskAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    quickCreateSchema,
    async (actor, input) => ({
      projectId: input.projectId,
      number: (await quickCreateTask(actor, input)).number,
    }),
    (ref) => `Tarefa ${formatTaskNumber(ref.number)} criada.`,
  );
}

/** D24: sem confirmação, o vencimento que passa do início de sucessoras volta para a tela confirmar. */
export async function updateTaskAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, updateTaskSchema, updateTask, () => "Tarefa salva.");
}

/** Prioridade na célula e no painel: muda só esse campo. */
export async function changeTaskPriorityAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    priorityChangeSchema,
    patchTask,
    () => "Prioridade atualizada.",
  );
}

/** Vencimento na célula e no painel: muda só esse campo, com a confirmação de D24. */
export async function changeTaskDueDateAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    dueDateChangeSchema,
    patchTask,
    () => "Vencimento atualizado.",
  );
}

export async function assignTaskAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    assignSchema,
    assignTask,
    () => "Responsável atualizado.",
  );
}

export async function addCollaboratorAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    collaboratorSchema,
    addCollaborator,
    () => "Colaborador adicionado.",
  );
}

export async function removeCollaboratorAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    collaboratorSchema,
    removeCollaborator,
    () => "Colaborador removido.",
  );
}

export async function changeTaskStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    statusChangeSchema,
    changeTaskStatus,
    () => "Status atualizado.",
  );
}

export async function addChecklistItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    checklistItemSchema,
    addChecklistItem,
    () => "Item adicionado.",
  );
}

export async function updateChecklistItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    updateChecklistItemSchema,
    updateChecklistItem,
    () => "Item salvo.",
  );
}

export async function toggleChecklistItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const done = formData.get("done") === "true";
  return run(formData, toggleChecklistItemSchema, toggleChecklistItem, () =>
    done ? "Item concluído." : "Item reaberto.",
  );
}

export async function removeChecklistItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    removeChecklistItemSchema,
    removeChecklistItem,
    () => "Item removido.",
  );
}

export async function reorderChecklistAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    reorderChecklistSchema,
    reorderChecklist,
    () => "Ordem salva.",
  );
}

/** A mensagem e `data.number` trazem o número da subtarefa criada. */
export async function convertChecklistItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    convertItemSchema,
    convertChecklistItem,
    (ref) => `Item transformado na subtarefa ${formatTaskNumber(ref.number)}.`,
  );
}

export async function blockTaskAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, blockSchema, blockTask, () => "Tarefa bloqueada.");
}

export async function unblockTaskAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    unblockSchema,
    unblockTask,
    () => "Tarefa desbloqueada.",
  );
}

export async function archiveTaskAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    archiveTaskSchema,
    archiveTask,
    () => "Tarefa arquivada.",
  );
}

export async function restoreTaskAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    archiveTaskSchema,
    restoreTask,
    () => "Tarefa restaurada.",
  );
}

export async function setTaskLabelsAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    taskLabelsSchema,
    setTaskLabels,
    () => "Etiquetas salvas.",
  );
}

export async function addDependencyAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    addDependencySchema,
    addDependency,
    () => "Dependência adicionada.",
  );
}

export async function removeDependencyAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    removeDependencySchema,
    removeDependency,
    () => "Dependência removida.",
  );
}

export async function setTaskFieldValueAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    taskFieldValueSchema,
    setTaskFieldValue,
    () => "Campo salvo.",
  );
}

/** D30: em caso de sucesso abre a cópia. */
export async function duplicateTaskAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = duplicateTaskSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  let copy: TaskRef;
  try {
    copy = await duplicateTask(actor, parsed.data);
    revalidateTasks(copy.projectId);
  } catch (error) {
    return toErrorState(error, values);
  }
  // Fora do try: o redirect lança NEXT_REDIRECT.
  redirect(`/projetos/${copy.projectId}/tarefas/${copy.number}`);
}

/**
 * D31: sucesso mesmo com falhas parciais; `data` traz as contagens e, para cada falha, o número e o
 * motivo. Revalida se alguma tarefa mudou ou falhou (a tela pode ter versões velhas, e sem
 * recarregar a pessoa repetiria o mesmo conflito); só "sem mudança" não revalida.
 */
export async function batchUpdateAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState<BatchResult>> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = batchSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    const { projectId, ...result } = await batchUpdate(actor, parsed.data);
    if (result.updated > 0 || result.failed.length > 0)
      revalidateTasks(projectId);
    return { status: "success", message: batchSummary(result), data: result };
  } catch (error) {
    return toErrorState(error, values);
  }
}
