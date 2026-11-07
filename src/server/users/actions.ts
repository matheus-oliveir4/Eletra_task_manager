"use server";

import { revalidatePath } from "next/cache";
import { accessLinkPath } from "@/lib/access-links";
import { env } from "@/lib/env";
import type { FormState } from "@/lib/form-state";
import {
  createUserSchema,
  linkIdSchema,
  updateUserSchema,
  userIdSchema,
  userVersionSchema,
} from "@/lib/validation/users";
import {
  formValues,
  toErrorState,
  validationError,
} from "@/server/action-utils";
import { requireUser } from "@/server/auth/session";
import { issueAccessLink, revokeAccessLink } from "@/server/users/access-links";
import {
  createUser,
  disableUser,
  enableUser,
  updateUser,
  type IssuedLink,
} from "@/server/users/mutations";

export type LinkResult = {
  url: string;
  purpose: IssuedLink["purpose"];
  expiresAt: string;
};

const USERS_PATH = "/admin/usuarios";

function toLinkResult(link: IssuedLink): LinkResult {
  return {
    url: new URL(
      accessLinkPath(link.purpose, link.token),
      env.BETTER_AUTH_URL,
    ).toString(),
    purpose: link.purpose,
    expiresAt: link.expiresAt.toISOString(),
  };
}

export async function createUserAction(
  _prev: FormState<LinkResult>,
  formData: FormData,
): Promise<FormState<LinkResult>> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = createUserSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    const { user, link } = await createUser(actor, parsed.data);
    revalidatePath(USERS_PATH);
    return {
      status: "success",
      message: `${user.name} foi cadastrado.`,
      data: toLinkResult(link),
    };
  } catch (error) {
    return toErrorState(error, values);
  }
}

export async function updateUserAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = updateUserSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    await updateUser(actor, parsed.data);
    revalidatePath(USERS_PATH);
    return { status: "success", message: "Alterações salvas." };
  } catch (error) {
    return toErrorState(error, values);
  }
}

export async function disableUserAction(input: unknown): Promise<FormState> {
  const actor = await requireUser();
  const parsed = userVersionSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    await disableUser(actor, parsed.data);
    revalidatePath(USERS_PATH);
    return {
      status: "success",
      message: "Usuário desativado. As sessões dele foram encerradas.",
    };
  } catch (error) {
    return toErrorState(error);
  }
}

export async function enableUserAction(input: unknown): Promise<FormState> {
  const actor = await requireUser();
  const parsed = userVersionSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    await enableUser(actor, parsed.data);
    revalidatePath(USERS_PATH);
    return { status: "success", message: "Usuário reativado." };
  } catch (error) {
    return toErrorState(error);
  }
}

export async function issueAccessLinkAction(
  input: unknown,
): Promise<FormState<LinkResult>> {
  const actor = await requireUser();
  const parsed = userIdSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    const link = await issueAccessLink(actor, parsed.data);
    revalidatePath(USERS_PATH);
    return {
      status: "success",
      message: "Link gerado.",
      data: toLinkResult(link),
    };
  } catch (error) {
    return toErrorState(error);
  }
}

export async function revokeAccessLinkAction(
  input: unknown,
): Promise<FormState> {
  const actor = await requireUser();
  const parsed = linkIdSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  try {
    await revokeAccessLink(actor, parsed.data);
    revalidatePath(USERS_PATH);
    return { status: "success", message: "Link revogado." };
  } catch (error) {
    return toErrorState(error);
  }
}
