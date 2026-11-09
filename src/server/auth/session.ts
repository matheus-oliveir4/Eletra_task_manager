import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Role, UserStatus } from "@/lib/roles";
import { auth } from "@/server/auth/auth";
import { db } from "@/server/db";

export type CurrentUser = {
  id: string;
  name: string;
  displayUsername: string | null;
  role: Role;
  status: UserStatus;
  organizationId: string;
  version: number;
  organization: { name: string; timezone: string };
};

/** Lê a sessão e confere o usuário no banco a cada requisição; desativado ou pendente = sem sessão. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Depois de uma action que troca o cookie de sessão (ex.: troca de senha), o Next atualiza
  // cookies() no re-render da mesma resposta, mas não headers(). Lê o cookie de cookies().
  const requestHeaders = new Headers(await headers());
  // getAll() em vez de toString(): na action o objeto é ResponseCookies e serializaria como Set-Cookie.
  const cookieHeader = (await cookies())
    .getAll()
    .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
    .join("; ");
  if (cookieHeader) requestHeaders.set("cookie", cookieHeader);
  else requestHeaders.delete("cookie");
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      displayUsername: true,
      role: true,
      status: true,
      organizationId: true,
      version: true,
      organization: { select: { name: true, timezone: true } },
    },
  });
  if (!user || user.status !== "ACTIVE") return null;
  return user;
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
