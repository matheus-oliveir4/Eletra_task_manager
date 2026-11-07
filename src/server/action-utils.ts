import "server-only";
import { z } from "zod";
import { unstable_rethrow } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { DomainError } from "@/server/errors";

const GENERIC_ERROR = "Não foi possível concluir a operação. Tente novamente.";

/**
 * Valores digitados, para reexibir o formulário em caso de erro. Nunca inclui senhas.
 * Remove qualquer campo cujo nome contenha 'password'; nunca nomeie campos não sensíveis assim.
 */
export function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (
      typeof value !== "string" ||
      key.startsWith("$ACTION") ||
      key.toLowerCase().includes("password")
    )
      continue;
    values[key] = value;
  }
  return values;
}

export function validationError(
  error: z.ZodError,
  values?: Record<string, string>,
): FormState<never> {
  return {
    status: "error",
    message: "Revise os campos destacados.",
    fieldErrors: z.flattenError(error).fieldErrors,
    values,
  };
}

export function toErrorState(
  error: unknown,
  values?: Record<string, string>,
): FormState<never> {
  unstable_rethrow(error); // nunca engole o NEXT_REDIRECT lançado por requireUser dentro do try
  if (error instanceof DomainError) {
    return {
      status: "error",
      message: error.message,
      fieldErrors: error.details.field
        ? { [error.details.field]: [error.message] }
        : undefined,
      conflict: error.details.conflict,
      values,
    };
  }
  // Só nome, código e mensagem truncada; nunca valores digitados nem a entrada.
  const info = error instanceof Error ? error : new Error(String(error));
  console.error("Falha inesperada na ação", {
    name: info.name,
    code: (info as { code?: unknown }).code,
    message: info.message.slice(0, 300),
  });
  return { status: "error", message: GENERIC_ERROR, values };
}
