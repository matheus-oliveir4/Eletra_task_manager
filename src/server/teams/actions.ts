"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import {
  createTeamSchema,
  teamMemberSchema,
  teamVersionSchema,
  updateTeamSchema,
} from "@/lib/validation/teams";
import {
  formValues,
  toErrorState,
  validationError,
} from "@/server/action-utils";
import { requireUser } from "@/server/auth/session";
import {
  addTeamMember,
  createTeam,
  disableTeam,
  enableTeam,
  removeTeamMember,
  updateTeam,
} from "@/server/teams/mutations";

const TEAMS_PATH = "/admin/equipes";

function revalidateTeam(teamId: string) {
  revalidatePath(TEAMS_PATH);
  revalidatePath(`${TEAMS_PATH}/${teamId}`);
}

export async function createTeamAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = createTeamSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    const team = await createTeam(actor, parsed.data);
    revalidatePath(TEAMS_PATH);
    return { status: "success", message: `Equipe ${team.name} criada.` };
  } catch (error) {
    return toErrorState(error, values);
  }
}

export async function updateTeamAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = updateTeamSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    await updateTeam(actor, parsed.data);
    revalidateTeam(parsed.data.teamId);
    return { status: "success", message: "Alterações salvas." };
  } catch (error) {
    return toErrorState(error, values);
  }
}

export async function disableTeamAction(input: unknown): Promise<FormState> {
  const actor = await requireUser();
  const parsed = teamVersionSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    await disableTeam(actor, parsed.data);
    revalidateTeam(parsed.data.teamId);
    return {
      status: "success",
      message:
        "Equipe desativada. Os compartilhamentos com ela não dão acesso até reativar.",
    };
  } catch (error) {
    return toErrorState(error);
  }
}

export async function enableTeamAction(input: unknown): Promise<FormState> {
  const actor = await requireUser();
  const parsed = teamVersionSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    await enableTeam(actor, parsed.data);
    revalidateTeam(parsed.data.teamId);
    return { status: "success", message: "Equipe reativada." };
  } catch (error) {
    return toErrorState(error);
  }
}

export async function addTeamMemberAction(input: unknown): Promise<FormState> {
  const actor = await requireUser();
  const parsed = teamMemberSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    const { name } = await addTeamMember(actor, parsed.data);
    revalidateTeam(parsed.data.teamId);
    return { status: "success", message: `${name} entrou na equipe.` };
  } catch (error) {
    return toErrorState(error);
  }
}

export async function removeTeamMemberAction(
  input: unknown,
): Promise<FormState> {
  const actor = await requireUser();
  const parsed = teamMemberSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    const { name } = await removeTeamMember(actor, parsed.data);
    revalidateTeam(parsed.data.teamId);
    return { status: "success", message: `${name} saiu da equipe.` };
  } catch (error) {
    return toErrorState(error);
  }
}
