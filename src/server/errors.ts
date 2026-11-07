import type { ConflictInfo } from "@/lib/form-state";

export type DomainErrorCode =
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "DUPLICATE"
  | "INVALID_LINK"
  | "INVALID_STATE";

export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message: string,
    public readonly details: { field?: string; conflict?: ConflictInfo } = {},
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export const FORBIDDEN_MESSAGE = "Você não tem permissão para esta ação.";
export const NOT_FOUND_MESSAGE = "Registro não encontrado.";
export const INVALID_LINK_MESSAGE =
  "Este link é inválido, já foi usado ou expirou. Peça um novo link ao administrador.";
