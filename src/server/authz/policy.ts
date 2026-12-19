import "server-only";
import {
  hasLevel,
  maxLevel,
  type PermissionLevel,
  type ProjectPermission,
} from "@/lib/permission-levels";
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

/**
 * Ações da organização. `team.manage` e `space.manage`: só master e adm. `org.directory`: ler as
 * equipes e os espaços ativos para compartilhar e criar projeto (qualquer ator ativo, exceto convidado).
 */
export type OrgAction = "team.manage" | "space.manage" | "org.directory";

export type ProjectAction =
  | "project.view"
  | "project.update"
  | "project.changeManager"
  | "project.share"
  | "projectShare.revoke"
  | "projectShare.grantFinance"
  | "project.archive"
  | "project.restore"
  | "project.configureTasks";

/**
 * `permission` vem sempre de getProjectAccess (ou resolveProjectPermission), nunca montada à mão:
 * as regras de projeto em `can` olham só o nível, e o teto do convidado já foi aplicado lá.
 */
export type ProjectTarget = {
  permission: ProjectPermission | null;
  archived: boolean;
};

export type TaskAction =
  | "task.view"
  | "task.create"
  | "task.update"
  | "task.progress"
  | "task.checklist"
  | "task.convertItem"
  | "task.archive"
  | "task.restore"
  | "task.dependencies"
  | "task.labels"
  | "task.fields"
  | "task.duplicate"
  | "task.batch";

/**
 * `permission` vem de getProjectAccess/getTaskAccess. `archived` = projeto arquivado; `taskArchived` =
 * tarefa (ou, em task.create de subtarefa, a principal) arquivada; `involved` = responsável ou colaborador.
 */
export type TaskTarget = {
  permission: ProjectPermission | null;
  archived: boolean;
  taskArchived: boolean;
  involved: boolean;
};

export type SprintAction =
  | "sprint.view"
  | "sprint.create"
  | "sprint.plan"
  | "sprint.manage";

/**
 * `permission` vem de getProjectAccess. `isOwner` = o ator é a pessoa responsável pela sprint (D3); só
 * pesa em `sprint.manage` e vale `false` em `create` e `plan`.
 */
export type SprintTarget = ProjectTarget & { isOwner: boolean };

/** Uma concessão ativa do ator no projeto; viaTeam = recebida por equipe. */
export type ProjectGrant = {
  level: PermissionLevel;
  finance: boolean;
  viaTeam: boolean;
};

type CanArgs =
  | [action: UserAdminAction, target?: UserTarget]
  | [action: OrgAction, target?: undefined]
  | [action: "project.create", target: { spaceArchived: boolean }]
  | [action: ProjectAction, target: ProjectTarget]
  | [action: TaskAction, target: TaskTarget]
  | [action: SprintAction, target: SprintTarget];

/** Nível mínimo, se vale em projeto arquivado (D6) e se exige Financeiro (D5). */
const PROJECT_RULES: Record<
  ProjectAction,
  { level: PermissionLevel; whenArchived: boolean; finance: boolean }
> = {
  "project.view": { level: "VIEW", whenArchived: true, finance: false },
  "project.update": { level: "EDIT", whenArchived: false, finance: false },
  "project.changeManager": {
    level: "ADMIN",
    whenArchived: false,
    finance: false,
  },
  "project.share": { level: "ADMIN", whenArchived: false, finance: false },
  "projectShare.revoke": { level: "ADMIN", whenArchived: true, finance: false },
  "projectShare.grantFinance": {
    level: "ADMIN",
    whenArchived: false,
    finance: true,
  },
  "project.archive": { level: "ADMIN", whenArchived: false, finance: false },
  "project.restore": { level: "ADMIN", whenArchived: true, finance: false },
  "project.configureTasks": {
    level: "ADMIN",
    whenArchived: false,
    finance: false,
  },
};

const isOrgAdmin = (role: Role) => role === "MASTER" || role === "ADMIN";

/** Quem pode administrar contas de qual papel. O master nunca é administrável. */
export function canManageRole(actorRole: Role, targetRole: Role): boolean {
  if (targetRole === "MASTER") return false;
  if (targetRole === "ADMIN") return actorRole === "MASTER";
  return actorRole === "MASTER" || actorRole === "ADMIN";
}

/**
 * Permissão efetiva no projeto: master e adm têm tudo; o gestor tem Administrar com Financeiro (D2);
 * vale o maior nível e o Financeiro de qualquer concessão. Convidado: só concessões individuais, até
 * Comentar e sem Financeiro (D4), mesmo que os dados digam outra coisa.
 */
export function resolveProjectPermission(input: {
  role: Role;
  isManager: boolean;
  grants: ProjectGrant[];
}): ProjectPermission | null {
  if (isOrgAdmin(input.role)) return { level: "ADMIN", finance: true };
  const guest = input.role === "GUEST";
  let result: ProjectPermission | null = input.isManager
    ? { level: "ADMIN", finance: true }
    : null;
  for (const grant of input.grants) {
    if (guest && grant.viaTeam) continue;
    result = result
      ? {
          level: maxLevel(result.level, grant.level),
          finance: result.finance || grant.finance,
        }
      : { level: grant.level, finance: grant.finance };
  }
  if (result && guest)
    return {
      level: hasLevel(result.level, "COMMENT") ? "COMMENT" : result.level,
      finance: false,
    };
  return result;
}

function canOnProject(action: ProjectAction, target: ProjectTarget): boolean {
  const rule = PROJECT_RULES[action];
  const { permission, archived } = target;
  if (!permission || !hasLevel(permission.level, rule.level)) return false;
  if (rule.finance && !permission.finance) return false;
  return !archived || rule.whenArchived;
}

/** D3: nível mínimo; nível mínimo de quem está envolvido; se vale com projeto ou tarefa arquivados. */
const TASK_RULES: Record<
  TaskAction,
  {
    level: PermissionLevel;
    involvedLevel?: PermissionLevel;
    whenArchived: boolean;
    whenTaskArchived: boolean;
  }
> = {
  "task.view": { level: "VIEW", whenArchived: true, whenTaskArchived: true },
  "task.create": {
    level: "EDIT",
    whenArchived: false,
    whenTaskArchived: false,
  },
  "task.update": {
    level: "EDIT",
    whenArchived: false,
    whenTaskArchived: false,
  },
  "task.progress": {
    level: "EDIT",
    involvedLevel: "VIEW",
    whenArchived: false,
    whenTaskArchived: false,
  },
  "task.checklist": {
    level: "EDIT",
    whenArchived: false,
    whenTaskArchived: false,
  },
  "task.convertItem": {
    level: "EDIT",
    whenArchived: false,
    whenTaskArchived: false,
  },
  "task.archive": {
    level: "EDIT",
    whenArchived: false,
    whenTaskArchived: false,
  },
  "task.restore": {
    level: "EDIT",
    whenArchived: false,
    whenTaskArchived: true,
  },
  // 03b (D32): Editar; responsável com Ver ou Comentar não mexe nelas. O lote confere ainda a ação de
  // cada item, tarefa por tarefa.
  "task.dependencies": {
    level: "EDIT",
    whenArchived: false,
    whenTaskArchived: false,
  },
  "task.labels": {
    level: "EDIT",
    whenArchived: false,
    whenTaskArchived: false,
  },
  "task.fields": {
    level: "EDIT",
    whenArchived: false,
    whenTaskArchived: false,
  },
  "task.duplicate": {
    level: "EDIT",
    whenArchived: false,
    whenTaskArchived: false,
  },
  "task.batch": {
    level: "EDIT",
    whenArchived: false,
    whenTaskArchived: false,
  },
};

function canOnTask(action: TaskAction, target: TaskTarget): boolean {
  const rule = TASK_RULES[action];
  const { permission } = target;
  if (!permission) return false;
  if (target.archived && !rule.whenArchived) return false;
  if (target.taskArchived && !rule.whenTaskArchived) return false;
  if (hasLevel(permission.level, rule.level)) return true;
  return (
    rule.involvedLevel !== undefined &&
    target.involved &&
    hasLevel(permission.level, rule.involvedLevel)
  );
}

/**
 * D3: ver exige VIEW (vale com o projeto arquivado); criar e planejar exigem EDIT; gerir (editar a
 * configuração, iniciar, encerrar, cancelar) é de ADMIN (inclui o gestor) ou da pessoa responsável com EDIT.
 * Projeto arquivado só permite ver.
 */
function canOnSprint(action: SprintAction, target: SprintTarget): boolean {
  const { permission, archived } = target;
  if (!permission) return false;
  if (action === "sprint.view") return hasLevel(permission.level, "VIEW");
  if (archived) return false;
  if (action === "sprint.manage")
    return (
      hasLevel(permission.level, "ADMIN") ||
      (target.isOwner && hasLevel(permission.level, "EDIT"))
    );
  return hasLevel(permission.level, "EDIT");
}

function canOnUser(
  actor: Actor,
  action: UserAdminAction,
  target?: UserTarget,
): boolean {
  if (!isOrgAdmin(actor.role)) return false;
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

export function can(actor: Actor, ...args: CanArgs): boolean {
  if (actor.status !== "ACTIVE") return false;
  const [action, target] = args;
  switch (action) {
    case "team.manage":
    case "space.manage":
      return isOrgAdmin(actor.role);
    case "org.directory":
      return actor.role !== "GUEST";
    case "project.create":
      return actor.role !== "GUEST" && !target.spaceArchived;
    case "project.view":
    case "project.update":
    case "project.changeManager":
    case "project.share":
    case "projectShare.revoke":
    case "projectShare.grantFinance":
    case "project.archive":
    case "project.restore":
    case "project.configureTasks":
      return canOnProject(action, target);
    case "task.view":
    case "task.create":
    case "task.update":
    case "task.progress":
    case "task.checklist":
    case "task.convertItem":
    case "task.archive":
    case "task.restore":
    case "task.dependencies":
    case "task.labels":
    case "task.fields":
    case "task.duplicate":
    case "task.batch":
      return canOnTask(action, target);
    case "sprint.view":
    case "sprint.create":
    case "sprint.plan":
    case "sprint.manage":
      return canOnSprint(action, target);
    default:
      return canOnUser(actor, action, target);
  }
}

export function authorize(actor: Actor, ...args: CanArgs): void {
  if (!can(actor, ...args))
    throw new DomainError("FORBIDDEN", FORBIDDEN_MESSAGE);
}
