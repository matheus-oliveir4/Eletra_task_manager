import "server-only";
import { hashPassword } from "better-auth/crypto";

/** Usa o mesmo algoritmo padrão do Better Auth (scrypt), para o login reconhecer a senha. */
export function hashUserPassword(password: string): Promise<string> {
  return hashPassword(password);
}
