"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import {
  changeManagerSchema,
  createProjectSchema,
  projectVersionSchema,
  updateProjectSchema,
} from "@/lib/validation/projects";
import {
  formValues,
  toErrorState,
  validationError,
} from "@/server/action-utils";
import { requireUser } from "@/server/auth/session";
import {
  archiveProject,
  changeProjectManager,
  createProject,
  restoreProject,
  updateProject,
} from "@/server/projects/mutations";

const PROJECTS_PATH = "/projetos";

function revalidateProject(projectId: string) {
  revalidatePath(PROJECTS_PATH);
  revalidatePath(`${PROJECTS_PATH}/${projectId}`);
  revalidatePath(`${PROJECTS_PATH}/${projectId}/configuracoes`);
}

export async function createProjectAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = createProjectSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  let projectId: string;
  try {
    ({ id: projectId } = await createProject(actor, parsed.data));
    revalidatePath(PROJECTS_PATH);
  } catch (error) {
    return toErrorState(error, values);
  }
  // Fora do try: o redirect do Next é uma exceção que não pode virar estado de erro.
  redirect(`${PROJECTS_PATH}/${projectId}`);
}

export async function updateProjectAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = updateProjectSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    await updateProject(actor, parsed.data);
    revalidateProject(parsed.data.projectId);
    return { status: "success", message: "Alterações salvas." };
  } catch (error) {
    return toErrorState(error, values);
  }
}

export async function changeProjectManagerAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = changeManagerSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    await changeProjectManager(actor, parsed.data);
    revalidateProject(parsed.data.projectId);
    return { status: "success", message: "Gestor alterado." };
  } catch (error) {
    return toErrorState(error, values);
  }
}

export async function archiveProjectAction(input: unknown): Promise<FormState> {
  const actor = await requireUser();
  const parsed = projectVersionSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    await archiveProject(actor, parsed.data);
    revalidateProject(parsed.data.projectId);
    return {
      status: "success",
      message: "Projeto arquivado. Ele está em Projetos > Arquivados.",
    };
  } catch (error) {
    return toErrorState(error);
  }
}

export async function restoreProjectAction(input: unknown): Promise<FormState> {
  const actor = await requireUser();
  const parsed = projectVersionSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    await restoreProject(actor, parsed.data);
    revalidateProject(parsed.data.projectId);
    return { status: "success", message: "Projeto restaurado." };
  } catch (error) {
    return toErrorState(error);
  }
}
