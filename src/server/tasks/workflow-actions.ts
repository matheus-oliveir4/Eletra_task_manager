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
  copyFieldsSchema,
  fieldOptionSchema,
  fieldSchema,
  labelSchema,
  labelVersionSchema,
  optionVersionSchema,
  reorderFieldsSchema,
  reorderLabelsSchema,
  reorderOptionsSchema,
  setFieldActiveSchema,
  updateFieldSchema,
  updateLabelSchema,
  updateOptionSchema,
} from "@/lib/validation/task-extras";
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
import {
  archiveLabel,
  createLabel,
  reorderLabels,
  restoreLabel,
  updateLabel,
} from "@/server/tasks/labels";
import {
  addOption,
  archiveOption,
  copyFields,
  createField,
  reorderFields,
  reorderOptions,
  restoreOption,
  setFieldActive,
  updateField,
  updateOption,
} from "@/server/tasks/fields";

/** Como nas actions de tarefa: o layout cobre visão geral, configurações, lista e detalhes. */
function revalidateWorkflow(projectId: string) {
  revalidatePath(`/projetos/${projectId}`, "layout");
}

/** Sessão → Zod → serviço → revalidação → FormState, igual para todas as actions de configuração. */
async function run<S extends z.ZodType<{ projectId: string }>, R>(
  formData: FormData,
  schema: S,
  service: (actor: Actor, input: z.output<S>) => Promise<R>,
  message: string | ((result: R) => string),
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = schema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    const result = await service(actor, parsed.data);
    revalidateWorkflow(parsed.data.projectId);
    return {
      status: "success",
      message: typeof message === "string" ? message : message(result),
    };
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

export async function createLabelAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, labelSchema, createLabel, "Etiqueta criada.");
}

export async function updateLabelAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, updateLabelSchema, updateLabel, "Etiqueta salva.");
}

export async function archiveLabelAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, labelVersionSchema, archiveLabel, "Etiqueta arquivada.");
}

export async function restoreLabelAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    formData,
    labelVersionSchema,
    restoreLabel,
    "Etiqueta restaurada.",
  );
}

export async function reorderLabelsAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, reorderLabelsSchema, reorderLabels, "Ordem salva.");
}

export async function createFieldAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, fieldSchema, createField, "Campo criado.");
}

export async function updateFieldAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, updateFieldSchema, updateField, "Campo salvo.");
}

export async function setFieldActiveAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, setFieldActiveSchema, setFieldActive, "Campo salvo.");
}

export async function reorderFieldsAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, reorderFieldsSchema, reorderFields, "Ordem salva.");
}

export async function addOptionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, fieldOptionSchema, addOption, "Opção criada.");
}

export async function updateOptionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, updateOptionSchema, updateOption, "Opção salva.");
}

export async function archiveOptionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, optionVersionSchema, archiveOption, "Opção arquivada.");
}

export async function restoreOptionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, optionVersionSchema, restoreOption, "Opção restaurada.");
}

export async function reorderOptionsAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, reorderOptionsSchema, reorderOptions, "Ordem salva.");
}

export async function copyFieldsAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(formData, copyFieldsSchema, copyFields, ({ count }) =>
    count === 1 ? "1 campo copiado." : `${count} campos copiados.`,
  );
}
