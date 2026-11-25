"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import type { FormState } from "@/lib/form-state";
import {
  createListSchema,
  createStatusSchema,
  listVersionSchema,
  removeStatusSchema,
  reorderSchema,
  updateListSchema,
  updateStatusSchema,
} from "@/lib/validation/workflow";
import {
  formValues,
  toErrorState,
  validationError,
} from "@/server/action-utils";
import { requireUser } from "@/server/auth/session";
import type { Actor } from "@/server/authz/policy";
import {
  archiveList,
  createList,
  createStatus,
  removeStatus,
  reorderLists,
  reorderStatuses,
  restoreList,
  updateList,
  updateStatus,
} from "@/server/tasks/workflow";

function revalidateWorkflow(projectId: string) {
  revalidatePath(`/projetos/${projectId}`);
  revalidatePath(`/projetos/${projectId}/configuracoes`);
  revalidatePath(`/projetos/${projectId}/tarefas`);
}

/** Sessão → Zod → serviço → revalidação → FormState, igual para todas as actions de configuração. */
async function run<S extends z.ZodType<{ projectId: string }>>(
  formData: FormData,
  schema: S,
  service: (actor: Actor, input: z.output<S>) => Promise<unknown>,
  message: string,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = schema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    await service(actor, parsed.data);
    revalidateWorkflow(parsed.data.projectId);
    return { status: "success", message };
  } catch (error) {
    return toErrorState(error, values);
  }
}

export async function createStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, createStatusSchema, createStatus, "Status criado.");
}

export async function updateStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, updateStatusSchema, updateStatus, "Status salvo.");
}

export async function removeStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, removeStatusSchema, removeStatus, "Status removido.");
}

export async function reorderStatusesAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, reorderSchema, reorderStatuses, "Ordem salva.");
}

export async function createListAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, createListSchema, createList, "Lista criada.");
}

export async function updateListAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, updateListSchema, updateList, "Lista salva.");
}

export async function archiveListAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, listVersionSchema, archiveList, "Lista arquivada.");
}

export async function restoreListAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, listVersionSchema, restoreList, "Lista restaurada.");
}

export async function reorderListsAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, reorderSchema, reorderLists, "Ordem salva.");
}
