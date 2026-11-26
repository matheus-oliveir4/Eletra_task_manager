"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState } from "react";
import { IDLE_STATE, type FormState } from "@/lib/form-state";

const FAILED: FormState = {
  status: "error",
  message: "Não foi possível salvar. Tente novamente.",
};

/** useActionState em que falha de rede ou de servidor vira mensagem, sem travar o formulário. */
export function useSafeAction(
  action: (state: FormState, data: FormData) => Promise<FormState>,
) {
  return useActionState(async (previous: FormState, data: FormData) => {
    try {
      return await action(previous, data);
    } catch (error) {
      // Redirect e 404 do Next (ex.: sessão expirada → /login) seguem adiante.
      unstable_rethrow(error);
      return FAILED;
    }
  }, IDLE_STATE);
}
