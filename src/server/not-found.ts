import "server-only";
import { notFound } from "next/navigation";
import { idSchema } from "@/lib/validation/common";
import { DomainError } from "@/server/errors";

/** Id de rota válido ou 404, sem consultar o banco. */
export function routeIdOrNotFound(id: string): string {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) notFound();
  return parsed.data;
}

/** Converte NOT_FOUND do domínio na página 404; outros erros seguem para o error.tsx. */
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof DomainError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
}
