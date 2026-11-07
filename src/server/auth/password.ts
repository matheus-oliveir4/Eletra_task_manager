import "server-only";
import { auth } from "@/server/auth/auth";

/** Usa o hasher configurado no Better Auth, para o login sempre reconhecer a senha. */
export async function hashUserPassword(password: string): Promise<string> {
  return (await auth.$context).password.hash(password);
}
