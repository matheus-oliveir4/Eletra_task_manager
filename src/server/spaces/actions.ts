"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import {
  createFolderSchema,
  createSpaceSchema,
  renameFolderSchema,
  spaceVersionSchema,
  updateSpaceSchema,
} from "@/lib/validation/spaces";
import {
  formValues,
  toErrorState,
  validationError,
} from "@/server/action-utils";
import { requireUser } from "@/server/auth/session";
import {
  archiveSpace,
  createFolder,
  createSpace,
  renameFolder,
  restoreSpace,
  updateSpace,
} from "@/server/spaces/mutations";

const SPACES_PATH = "/admin/espacos";

function revalidateSpace(spaceId: string) {
  revalidatePath(SPACES_PATH);
  revalidatePath(`${SPACES_PATH}/${spaceId}`);
}

export async function createSpaceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = createSpaceSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    const space = await createSpace(actor, parsed.data);
    revalidatePath(SPACES_PATH);
    return { status: "success", message: `Espaço ${space.name} criado.` };
  } catch (error) {
    return toErrorState(error, values);
  }
}

export async function updateSpaceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = updateSpaceSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    await updateSpace(actor, parsed.data);
    revalidateSpace(parsed.data.spaceId);
    return { status: "success", message: "Alterações salvas." };
  } catch (error) {
    return toErrorState(error, values);
  }
}

export async function archiveSpaceAction(input: unknown): Promise<FormState> {
  const actor = await requireUser();
  const parsed = spaceVersionSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    await archiveSpace(actor, parsed.data);
    revalidateSpace(parsed.data.spaceId);
    return {
      status: "success",
      message:
        "Espaço arquivado. Os projetos dele continuam acessíveis; restaure quando quiser.",
    };
  } catch (error) {
    return toErrorState(error);
  }
}

export async function restoreSpaceAction(input: unknown): Promise<FormState> {
  const actor = await requireUser();
  const parsed = spaceVersionSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    await restoreSpace(actor, parsed.data);
    revalidateSpace(parsed.data.spaceId);
    return { status: "success", message: "Espaço restaurado." };
  } catch (error) {
    return toErrorState(error);
  }
}

export async function createFolderAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = createFolderSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    const folder = await createFolder(actor, parsed.data);
    revalidateSpace(folder.spaceId);
    return { status: "success", message: `Pasta ${folder.name} criada.` };
  } catch (error) {
    return toErrorState(error, values);
  }
}

export async function renameFolderAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = renameFolderSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    const { spaceId } = await renameFolder(actor, parsed.data);
    revalidateSpace(spaceId);
    return { status: "success", message: "Pasta renomeada." };
  } catch (error) {
    return toErrorState(error, values);
  }
}
