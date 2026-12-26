"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import type { FormState } from "@/lib/form-state";
import {
  cancelSprintSchema,
  closeSprintSchema,
  createSprintSchema,
  moveTaskSprintSchema,
  planTasksSchema,
  reorderBacklogSchema,
  startSprintSchema,
  updateSprintSchema,
} from "@/lib/validation/sprint";
import {
  formValues,
  toErrorState,
  validationError,
} from "@/server/action-utils";
import { requireUser } from "@/server/auth/session";
import type { Actor } from "@/server/authz/policy";
import {
  cancelSprint,
  closeSprint,
  startSprint,
} from "@/server/sprints/lifecycle";
import {
  addTasksToSprint,
  createSprint,
  moveTaskToSprint,
  removeTasksFromSprint,
  reorderBacklog,
  updateSprint,
} from "@/server/sprints/mutations";

/** Backlog, sprints e lista de tarefas ficam abaixo de /projetos/[id]; revalidar o layout cobre todos. */
function revalidateProject(projectId: string) {
  revalidatePath(`/projetos/${projectId}`, "layout");
}

/** Sessão → Zod → serviço → revalidação → FormState. */
async function run<S extends z.ZodType>(
  formData: FormData,
  schema: S,
  service: (actor: Actor, input: z.output<S>) => Promise<{ projectId: string }>,
  message: string,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = schema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    const ref = await service(actor, parsed.data);
    revalidateProject(ref.projectId);
    return { status: "success", message };
  } catch (error) {
    return toErrorState(error, values);
  }
}

export async function createSprintAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, createSprintSchema, createSprint, "Sprint criada.");
}

export async function updateSprintAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, updateSprintSchema, updateSprint, "Sprint salva.");
}

export async function addTasksToSprintAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    planTasksSchema,
    addTasksToSprint,
    "Tarefas incluídas na sprint.",
  );
}

export async function removeTasksFromSprintAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    planTasksSchema,
    removeTasksFromSprint,
    "Tarefas devolvidas ao backlog.",
  );
}

export async function moveTaskToSprintAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    moveTaskSprintSchema,
    moveTaskToSprint,
    "Tarefa movida de sprint.",
  );
}

export async function reorderBacklogAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    reorderBacklogSchema,
    reorderBacklog,
    "Ordem do backlog atualizada.",
  );
}

export async function startSprintAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, startSprintSchema, startSprint, "Sprint iniciada.");
}

export async function closeSprintAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, closeSprintSchema, closeSprint, "Sprint encerrada.");
}

export async function cancelSprintAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, cancelSprintSchema, cancelSprint, "Sprint cancelada.");
}
