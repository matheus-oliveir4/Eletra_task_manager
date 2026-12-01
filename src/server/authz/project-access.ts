import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { PermissionLevel } from "@/lib/permission-levels";
import { resolveProjectPermission, type Actor } from "@/server/authz/policy";
import { db } from "@/server/db";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";

/** Equipe ativa, da organização do ator, da qual ele é integrante. */
function activeTeamOf(actor: Actor): Prisma.TeamWhereInput {
  return {
    organizationId: actor.organizationId,
    disabledAt: null,
    members: { some: { userId: actor.id } },
  };
}

/**
 * Filtro dos projetos que o ator pode ver (R5). Calculado a cada requisição, sem cache (R4): revogar,
 * sair da equipe, desativar a equipe ou o usuário cortam o acesso na consulta seguinte.
 * Toda leitura de projeto passa por aqui ou por getProjectAccess.
 */
export function visibleProjectsWhere(actor: Actor): Prisma.ProjectWhereInput {
  if (actor.status !== "ACTIVE") return { id: { in: [] } };
  const base: Prisma.ProjectWhereInput = {
    organizationId: actor.organizationId,
  };
  if (actor.role === "MASTER" || actor.role === "ADMIN") return base;
  const access: Prisma.ProjectWhereInput[] = [
    { managerId: actor.id },
    { shares: { some: { status: "ACTIVE", userId: actor.id } } },
  ];
  // Convidado não recebe acesso por equipe (D4).
  if (actor.role !== "GUEST")
    access.push({
      shares: { some: { status: "ACTIVE", team: activeTeamOf(actor) } },
    });
  return { ...base, OR: access };
}

/** Só as concessões ativas do próprio ator (individuais ou por equipe ativa). */
const ownSharesInclude = (actor: Actor) =>
  ({
    shares: {
      where: {
        status: "ACTIVE",
        OR: [{ userId: actor.id }, { team: activeTeamOf(actor) }],
      },
      select: { level: true, finance: true, teamId: true },
    },
  }) satisfies Prisma.ProjectInclude;

function permissionOf(
  actor: Actor,
  project: {
    managerId: string;
    shares: {
      level: PermissionLevel;
      finance: boolean;
      teamId: string | null;
    }[];
  },
) {
  return resolveProjectPermission({
    role: actor.role,
    isManager: project.managerId === actor.id,
    grants: project.shares.map((share) => ({
      level: share.level,
      finance: share.finance,
      viaTeam: share.teamId !== null,
    })),
  });
}

/**
 * Projeto visível com a permissão efetiva do ator. Sem acesso ou inexistente: a mesma NOT_FOUND, sem
 * revelar se o projeto existe (AC-02). `project.shares` traz só as concessões do próprio ator.
 */
export async function getProjectAccess(actor: Actor, projectId: string) {
  const project = await db.project.findFirst({
    where: { AND: [{ id: projectId }, visibleProjectsWhere(actor)] },
    include: ownSharesInclude(actor),
  });
  const permission = project ? permissionOf(actor, project) : null;
  if (!project || !permission)
    throw new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);
  return { project, permission };
}

/**
 * Projetos visíveis (exceto `exceptId`) em que o ator tem Administrar, por nome. Mesma regra de
 * getProjectAccess, aplicada a vários projetos (copiar campos, D29).
 */
export async function adminProjectsOf(
  actor: Actor,
  exceptId: string,
): Promise<{ id: string; name: string; archived: boolean }[]> {
  const projects = await db.project.findMany({
    where: { AND: [{ id: { not: exceptId } }, visibleProjectsWhere(actor)] },
    include: ownSharesInclude(actor),
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return projects
    .filter((project) => permissionOf(actor, project)?.level === "ADMIN")
    .map((project) => ({
      id: project.id,
      name: project.name,
      archived: Boolean(project.archivedAt),
    }));
}

/**
 * Usuários ativos com acesso ao projeto (D4): a mesma regra de visibleProjectsWhere, vista do lado do
 * usuário. O teste de integração confere que as duas concordam.
 */
export function projectMembersWhere(project: {
  id: string;
  organizationId: string;
  managerId: string;
}): Prisma.UserWhereInput {
  return {
    organizationId: project.organizationId,
    status: "ACTIVE",
    OR: [
      { role: { in: ["MASTER", "ADMIN"] } },
      { id: project.managerId },
      { projectShares: { some: { projectId: project.id, status: "ACTIVE" } } },
      {
        role: { not: "GUEST" },
        teamMemberships: {
          some: {
            team: {
              organizationId: project.organizationId,
              disabledAt: null,
              shares: { some: { projectId: project.id, status: "ACTIVE" } },
            },
          },
        },
      },
    ],
  };
}

/**
 * Trava a linha do projeto até o fim da transação e devolve o arquivamento atual (null se não existe).
 * `update` (FOR NO KEY UPDATE) serializa quem configura o projeto; `share` (FOR SHARE) deixa várias
 * escritas de tarefas correrem juntas, mas espera a configuração e o arquivamento do projeto. Nenhum dos
 * dois bloqueia a criação de tarefas, cuja chave estrangeira só pede KEY SHARE.
 */
export async function lockProjectRow(
  tx: Prisma.TransactionClient,
  projectId: string,
  mode: "update" | "share",
): Promise<{ archivedAt: Date | null } | null> {
  const rows =
    mode === "update"
      ? await tx.$queryRaw<{ archivedAt: Date | null }[]>`
          SELECT "archivedAt" FROM "project" WHERE "id" = ${projectId} FOR NO KEY UPDATE`
      : await tx.$queryRaw<{ archivedAt: Date | null }[]>`
          SELECT "archivedAt" FROM "project" WHERE "id" = ${projectId} FOR SHARE`;
  return rows[0] ?? null;
}
