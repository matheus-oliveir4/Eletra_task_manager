import "server-only";
import { dateToDateOnly } from "@/lib/dates";
import type { ProjectPermission } from "@/lib/permission-levels";
import type { ProjectPriority, ProjectStatus } from "@/lib/projects";
import { SEARCH_PROJECT_LIMIT, type SearchProject } from "@/lib/search";
import type { ProjectListFilters } from "@/lib/validation/projects";
import { authorize, can, type Actor } from "@/server/authz/policy";
import {
  getProjectAccess,
  visibleProjectsWhere,
} from "@/server/authz/project-access";
import { db } from "@/server/db";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";

export const PROJECT_LIST_LIMIT = 200;

type Ref = { id: string; name: string };

export type ProjectRow = {
  id: string;
  name: string;
  space: Ref;
  folder: Ref | null;
  manager: Ref;
  status: ProjectStatus;
  priority: ProjectPriority;
  plannedEnd: string | null;
  archived: boolean;
};

export type ProjectList = {
  rows: ProjectRow[];
  truncated: boolean;
  /** Só espaços com algum projeto visível para o ator (D11). */
  spaces: Ref[];
};

const ref = { select: { id: true, name: true } } as const;

/** Projetos visíveis para o ator, com busca e filtros (R5, AC-02). */
export async function listProjects(
  actor: Actor,
  filters: ProjectListFilters,
): Promise<ProjectList> {
  const visible = visibleProjectsWhere(actor);
  const q = filters.q?.replace(/[%_\\]/g, "").trim();
  const projects = await db.project.findMany({
    where: {
      AND: [
        visible,
        { archivedAt: filters.archived ? { not: null } : null },
        filters.spaceId ? { spaceId: filters.spaceId } : {},
        filters.status ? { status: filters.status } : {},
        q ? { name: { contains: q, mode: "insensitive" } } : {},
      ],
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: PROJECT_LIST_LIMIT + 1,
    select: {
      id: true,
      name: true,
      status: true,
      priority: true,
      plannedEnd: true,
      archivedAt: true,
      space: ref,
      folder: ref,
      manager: ref,
    },
  });
  const spaceRows = await db.project.findMany({
    where: visible,
    distinct: ["spaceId"],
    select: { space: { select: { id: true, name: true, nameKey: true } } },
  });
  const spaces = spaceRows
    .map((row) => row.space)
    .sort(
      (a, b) => a.nameKey.localeCompare(b.nameKey) || a.id.localeCompare(b.id),
    )
    .map(({ id, name }) => ({ id, name }));

  const rows = projects
    .slice(0, PROJECT_LIST_LIMIT)
    .map((project): ProjectRow => ({
      id: project.id,
      name: project.name,
      space: project.space,
      folder: project.folder,
      manager: project.manager,
      status: project.status,
      priority: project.priority,
      plannedEnd: dateToDateOnly(project.plannedEnd),
      archived: Boolean(project.archivedAt),
    }));
  return { rows, truncated: projects.length > PROJECT_LIST_LIMIT, spaces };
}

/** Projetos do Ctrl+K (R8): visíveis e ativos, por nome. */
export async function searchProjects(
  actor: Actor,
  query: string,
): Promise<SearchProject[]> {
  const q = query.replace(/[%_\\]/g, "").trim();
  if (!q) return [];
  return db.project.findMany({
    where: {
      AND: [
        visibleProjectsWhere(actor),
        { archivedAt: null, name: { contains: q, mode: "insensitive" } },
      ],
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: SEARCH_PROJECT_LIMIT,
    ...ref,
  });
}

export type ProjectOverview = {
  id: string;
  name: string;
  description: string | null;
  objective: string | null;
  scope: string | null;
  status: ProjectStatus;
  priority: ProjectPriority;
  plannedStart: string | null;
  plannedEnd: string | null;
  space: Ref & { archived: boolean };
  folder: Ref | null;
  manager: Ref;
  createdBy: Ref;
  createdAt: Date;
  updatedAt: Date;
  archived: { at: Date; by: string | null } | null;
  version: number;
  permission: ProjectPermission;
  canUpdate: boolean;
  canChangeManager: boolean;
  canShare: boolean;
  /** Revogar vale também em projeto arquivado (D6). */
  canRevoke: boolean;
  canArchive: boolean;
  canRestore: boolean;
  /** Status e listas das tarefas (Administrar, projeto ativo). */
  canConfigureTasks: boolean;
};

/**
 * Visão geral do projeto para quem tem acesso; sem acesso, NOT_FOUND (D13). As flags `can*` servem
 * só para a tela esconder botões; cada action volta a autorizar.
 */
export async function getProjectOverview(
  actor: Actor,
  projectId: string,
): Promise<ProjectOverview> {
  const { permission } = await getProjectAccess(actor, projectId);
  const project = await db.project.findFirst({
    where: { AND: [{ id: projectId }, visibleProjectsWhere(actor)] },
    include: {
      space: { select: { id: true, name: true, archivedAt: true } },
      folder: ref,
      manager: ref,
      createdBy: ref,
      archivedBy: { select: { name: true } },
    },
  });
  if (!project) throw new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);

  const target = { permission, archived: Boolean(project.archivedAt) };
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    objective: project.objective,
    scope: project.scope,
    status: project.status,
    priority: project.priority,
    plannedStart: dateToDateOnly(project.plannedStart),
    plannedEnd: dateToDateOnly(project.plannedEnd),
    space: {
      id: project.space.id,
      name: project.space.name,
      archived: Boolean(project.space.archivedAt),
    },
    folder: project.folder,
    manager: project.manager,
    createdBy: project.createdBy,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    archived: project.archivedAt
      ? { at: project.archivedAt, by: project.archivedBy?.name ?? null }
      : null,
    version: project.version,
    permission,
    canUpdate: can(actor, "project.update", target),
    canChangeManager: can(actor, "project.changeManager", target),
    canShare: can(actor, "project.share", target),
    canRevoke: can(actor, "projectShare.revoke", target),
    canArchive: can(actor, "project.archive", target),
    canRestore: can(actor, "project.restore", target),
    canConfigureTasks: can(actor, "project.configureTasks", target),
  };
}

export type ManagerCandidate = {
  id: string;
  name: string;
  matricula: string | null;
};

/** Quem pode virar gestor (D3): pessoa ativa, não convidada, da organização, exceto o gestor atual. */
export async function listManagerCandidates(
  actor: Actor,
  projectId: string,
): Promise<ManagerCandidate[]> {
  const { project, permission } = await getProjectAccess(actor, projectId);
  authorize(actor, "project.changeManager", {
    permission,
    archived: Boolean(project.archivedAt),
  });
  const users = await db.user.findMany({
    where: {
      organizationId: actor.organizationId,
      status: "ACTIVE",
      role: { not: "GUEST" },
      id: { not: project.managerId },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, displayUsername: true },
  });
  return users.map((user) => ({
    id: user.id,
    name: user.name,
    matricula: user.displayUsername,
  }));
}
