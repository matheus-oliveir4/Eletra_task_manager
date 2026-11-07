import "server-only";
import type { Role, UserStatus } from "@/lib/roles";
import { DomainError, FORBIDDEN_MESSAGE } from "@/server/errors";

export type Actor = {
  id: string;
  role: Role;
  status: UserStatus;
  organizationId: string;
};

/**
 * Alvo completo (usuário existente) ou só o papel.
 * A forma `{ role }` serve só para user.create e para a troca de papel em user.update.
 * Toda ação sobre um usuário existente deve ser autorizada antes com o alvo completo (id e organização).
 */
export type UserTarget =
  { id: string; role: Role; organizationId: string } | { role: Role };

export type UserAdminAction =
  | "user.list"
  | "user.create"
  | "user.update"
  | "user.issueLink"
  | "user.revokeLink"
  | "user.disable"
  | "user.enable";

/** Quem pode administrar contas de qual papel. O master nunca é administrável. */
export function canManageRole(actorRole: Role, targetRole: Role): boolean {
  if (targetRole === "MASTER") return false;
  if (targetRole === "ADMIN") return actorRole === "MASTER";
  return actorRole === "MASTER" || actorRole === "ADMIN";
}

export function can(
  actor: Actor,
  action: UserAdminAction,
  target?: UserTarget,
): boolean {
  if (actor.status !== "ACTIVE") return false;
  if (actor.role !== "MASTER" && actor.role !== "ADMIN") return false;
  if (action === "user.list") return true;
  if (!target) return false;
  if (
    "organizationId" in target &&
    target.organizationId !== actor.organizationId
  )
    return false;
  // Defesa em profundidade: a política de papéis já impede ator e alvo coincidirem aqui.
  if ("id" in target && target.id === actor.id && action === "user.disable")
    return false;
  return canManageRole(actor.role, target.role);
}

export function authorize(
  actor: Actor,
  action: UserAdminAction,
  target?: UserTarget,
): void {
  if (!can(actor, action, target))
    throw new DomainError("FORBIDDEN", FORBIDDEN_MESSAGE);
}
