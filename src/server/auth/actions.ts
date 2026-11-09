"use server";

import { APIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import {
  accessLinkArgsSchema,
  changeOwnPasswordSchema,
  setPasswordSchema,
  updateProfileSchema,
} from "@/lib/validation/users";
import {
  formValues,
  toErrorState,
  validationError,
} from "@/server/action-utils";
import { recordAudit } from "@/server/audit/audit";
import { auth } from "@/server/auth/auth";
import {
  clearPasswordChangeAttempts,
  reservePasswordChangeAttempt,
} from "@/server/auth/password-attempts";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { INVALID_LINK_MESSAGE } from "@/server/errors";
import { consumeAccessLink } from "@/server/users/access-links";
import { updateOwnProfile } from "@/server/users/profile";

export async function signOutAction(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}

/** Usado por /convite/[token] e /redefinir-senha/[token] via .bind(null, purpose, token). */
export async function acceptAccessLinkAction(
  purpose: unknown,
  token: unknown,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const args = accessLinkArgsSchema.safeParse({ purpose, token });
  if (!args.success) return { status: "error", message: INVALID_LINK_MESSAGE };
  const parsed = setPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationError(parsed.error);
  let username: string;
  try {
    ({ username } = await consumeAccessLink({
      ...args.data,
      password: parsed.data.password,
    }));
  } catch (error) {
    return toErrorState(error);
  }
  try {
    await auth.api.signInUsername({
      body: { username, password: parsed.data.password },
      headers: await headers(),
    });
  } catch (error) {
    if (!(error instanceof APIError)) {
      console.error("Falha ao entrar após definir a senha", {
        name: error instanceof Error ? error.name : "unknown",
        message: error instanceof Error ? error.message.slice(0, 300) : "",
      });
    }
    redirect("/login?senha=definida");
  }
  redirect("/inicio");
}

export async function updateProfileAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const values = formValues(formData);
  const parsed = updateProfileSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  try {
    await updateOwnProfile(actor, parsed.data);
    revalidatePath("/", "layout");
    return { status: "success", message: "Perfil atualizado." };
  } catch (error) {
    const state = toErrorState(error, values);
    if (state.status === "error" && state.conflict) {
      // Atualiza a versão oculta do formulário; o nome digitado fica em state.values.
      revalidatePath("/perfil");
      return {
        ...state,
        message:
          "Seu perfil foi alterado em outra sessão. Confira o nome e salve de novo.",
      };
    }
    return state;
  }
}

export async function changeOwnPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  const parsed = changeOwnPasswordSchema.safeParse(
    Object.fromEntries(formData),
  );
  if (!parsed.success) return validationError(parsed.error);
  try {
    await reservePasswordChangeAttempt(actor.id); // já conta como tentativa
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.password,
        revokeOtherSessions: true,
      },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      if (error.body?.code === "INVALID_PASSWORD") {
        return {
          status: "error",
          message: "Revise os campos destacados.",
          fieldErrors: { currentPassword: ["Senha atual incorreta."] },
        };
      }
      if (error.statusCode === 401) redirect("/login");
    }
    return toErrorState(error);
  }
  // A senha já foi trocada: falhas nos passos abaixo não podem esconder o sucesso,
  // e cada passo é independente para que um não impeça o outro.
  try {
    await clearPasswordChangeAttempts(actor.id);
  } catch {
    console.error("Falha ao limpar tentativas de troca de senha", {
      userId: actor.id,
    });
  }
  try {
    await recordAudit(db, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "user.changeOwnPassword",
      entityType: "user",
      entityId: actor.id,
    });
  } catch {
    console.error("Falha ao auditar troca de senha", { userId: actor.id });
  }
  return {
    status: "success",
    message: "Senha alterada. Suas outras sessões foram encerradas.",
  };
}
