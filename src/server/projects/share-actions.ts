"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import {
  revokeShareSchema,
  shareProjectSchema,
  updateShareSchema,
} from "@/lib/validation/shares";
import {
  formValues,
  toErrorState,
  validationError,
} from "@/server/action-utils";
import { requireUser } from "@/server/auth/session";
import {
  revokeShare,
  shareProject,
  updateShare,
} from "@/server/projects/shares";

/** A lista de projetos também muda: quem ganha ou perde acesso vê ou deixa de ver o projeto. */
function revalidateProject(projectId: string) {
  revalidatePath("/projetos");
  revalidatePath(`/projetos/${projectId}`);
  revalidatePath(`/projetos/${projectId}/configuracoes`);
}

export async function shareProjectAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = shareProjectSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    const { projectId, targetName } = await shareProject(actor, parsed.data);
    revalidateProject(projectId);
    return {
      status: "success",
      message: `Projeto compartilhado com ${targetName}.`,
    };
  } catch (error) {
    return toErrorState(error, values);
  }
}

export async function updateShareAction(input: unknown): Promise<FormState> {
  const actor = await requireUser();
  const parsed = updateShareSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    const { projectId } = await updateShare(actor, parsed.data);
    revalidateProject(projectId);
    return { status: "success", message: "Acesso atualizado." };
  } catch (error) {
    return toErrorState(error);
  }
}

export async function revokeShareAction(input: unknown): Promise<FormState> {
  const actor = await requireUser();
  const parsed = revokeShareSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    const { projectId } = await revokeShare(actor, parsed.data);
    revalidateProject(projectId);
    return { status: "success", message: "Acesso revogado." };
  } catch (error) {
    return toErrorState(error);
  }
}
