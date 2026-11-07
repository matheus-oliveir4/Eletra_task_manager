import "server-only";

const ALLOWED = new Set(["/sign-in/username", "/sign-out", "/get-session"]);

/** Só login, saída e leitura de sessão ficam expostos por HTTP. O resto do servidor chama `auth.api.*` direto. */
export function isAllowedAuthPath(pathname: string): boolean {
  if (!pathname.startsWith("/api/auth")) return false;
  const path = pathname.slice("/api/auth".length).replace(/\/+$/, "");
  return ALLOWED.has(path);
}
