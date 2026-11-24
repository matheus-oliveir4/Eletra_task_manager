import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { maxLevel, type ProjectPermission } from "@/lib/permission-levels";
import { dateOnlyToDate } from "@/lib/dates";
import type {
  ChangeManagerInput,
  CreateProjectInput,
  ProjectVersionInput,
  UpdateProjectInput,
} from "@/lib/validation/projects";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import { getProjectAccess } from "@/server/authz/project-access";
import { db } from "@/server/db";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";
import { projectSnapshot } from "@/server/projects/snapshot";
import { createWorkflowDefaults } from "@/server/tasks/workflow";

const ARCHIVED_MESSAGE = "Este projeto está arquivado. Restaure-o para editar.";

/** Espaço da organização do ator; de outra organização responde como inexistente. */
async function findSpaceInOrg(actor: Actor, spaceId: string) {
  const space = await db.space.findFirst({
    where: { id: spaceId, organizationId: actor.organizationId },
    select: { id: true, organizationId: true, archivedAt: true },
  });
  if (!space) throw new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);
  return space;
}

/** A pasta, quando informada, precisa ser do espaço do projeto (lição da revisão da Etapa 2). */
async function assertFolderInSpace(folderId: string | null, spaceId: string) {
  if (!folderId) return;
  const folder = await db.projectFolder.findFirst({
    where: { id: folderId, spaceId },
    select: { id: true },
  });
  if (!folder)
    throw new DomainError(
      "INVALID_STATE",
      "Escolha uma pasta do espaço selecionado.",
      { field: "folderId" },
    );
}

/** Campos editáveis, com as datas AAAA-MM-DD convertidas para a coluna date. */
function editableData(input: CreateProjectInput) {
  return {
    name: input.name,
    description: input.description,
    objective: input.objective,
    scope: input.scope,
    spaceId: input.spaceId,
    folderId: input.folderId,
    plannedStart: dateOnlyToDate(input.plannedStart),
    plannedEnd: dateOnlyToDate(input.plannedEnd),
    priority: input.priority,
    status: input.status,
  };
}

/** Qualquer integrante ativo cria projeto num espaço ativo e vira o gestor (decisão 1). */
export async function createProject(
  actor: Actor,
  input: CreateProjectInput,
): Promise<{ id: string }> {
  const space = await findSpaceInOrg(actor, input.spaceId);
  authorize(actor, "project.create", {
    spaceArchived: Boolean(space.archivedAt),
  });
  await assertFolderInSpace(input.folderId, space.id);
  return db.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        ...editableData(input),
        organizationId: space.organizationId,
        managerId: actor.id,
        createdById: actor.id,
      },
    });
    await createWorkflowDefaults(tx, project);
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "project.create",
      entityType: "project",
      entityId: project.id,
      after: projectSnapshot(project),
    });
    return { id: project.id };
  });
}

export async function updateProject(
  actor: Actor,
  input: UpdateProjectInput,
): Promise<void> {
  const { project, permission } = await getProjectAccess(
    actor,
    input.projectId,
  );
  if (project.archivedAt)
    throw new DomainError("INVALID_STATE", ARCHIVED_MESSAGE);
  authorize(actor, "project.update", { permission, archived: false });
  if (input.spaceId !== project.spaceId) {
    // Trocar de espaço só para um espaço ativo; o espaço atual pode estar arquivado (D7).
    const space = await findSpaceInOrg(actor, input.spaceId);
    if (space.archivedAt)
      throw new DomainError(
        "INVALID_STATE",
        "Este espaço está arquivado. Escolha um espaço ativo.",
        { field: "spaceId" },
      );
  }
  await assertFolderInSpace(input.folderId, input.spaceId);
  if (input.version !== project.version)
    throw await conflictError(db, "project", project.id);

  await db.$transaction(async (tx) => {
    const result = await tx.project.updateMany({
      where: { id: project.id, version: input.version, archivedAt: null },
      data: { ...editableData(input), version: { increment: 1 } },
    });
    if (result.count === 0)
      throw await conflictError(tx, "project", project.id);
    const updated = await tx.project.findUniqueOrThrow({
      where: { id: project.id },
    });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "project.update",
      entityType: "project",
      entityId: project.id,
      before: projectSnapshot(project),
      after: projectSnapshot(updated),
    });
  });
}

/**
 * D3: o gestor anterior não perde o acesso em silêncio. Recebe Administrar com Financeiro, ou só
 * Comentar sem Financeiro se tiver virado convidado (D4); master e adm já veem tudo e não recebem
 * linha. Um compartilhamento individual ativo menor é elevado; nunca é rebaixado.
 */
async function keepPreviousManagerAccess(
  tx: Prisma.TransactionClient,
  actor: Actor,
  project: { id: string; organizationId: string },
  previousManagerId: string,
) {
  const previous = await tx.user.findUniqueOrThrow({
    where: { id: previousManagerId },
    select: { role: true },
  });
  if (previous.role === "MASTER" || previous.role === "ADMIN") return;
  const target: ProjectPermission =
    previous.role === "GUEST"
      ? { level: "COMMENT", finance: false }
      : { level: "ADMIN", finance: true };
  const audit = (
    action: string,
    entityId: string,
    before: ProjectPermission | undefined,
    after: ProjectPermission,
  ) =>
    recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action,
      entityType: "projectShare",
      entityId,
      before,
      after: {
        projectId: project.id,
        userId: previousManagerId,
        ...after,
        reason: "previousManager",
      },
    });

  const existing = await tx.projectShare.findFirst({
    where: {
      projectId: project.id,
      userId: previousManagerId,
      status: "ACTIVE",
    },
    select: { id: true, level: true, finance: true, version: true },
  });
  if (!existing) {
    const share = await tx.projectShare.create({
      data: {
        organizationId: project.organizationId,
        projectId: project.id,
        userId: previousManagerId,
        ...target,
        createdById: actor.id,
      },
    });
    await audit("projectShare.create", share.id, undefined, target);
    return;
  }
  const raised: ProjectPermission = {
    level: maxLevel(existing.level, target.level),
    finance: existing.finance || target.finance,
  };
  if (raised.level === existing.level && raised.finance === existing.finance)
    return;
  const result = await tx.projectShare.updateMany({
    where: { id: existing.id, version: existing.version },
    data: { ...raised, version: { increment: 1 } },
  });
  if (result.count === 0)
    throw await conflictError(tx, "projectShare", existing.id);
  await audit(
    "projectShare.update",
    existing.id,
    { level: existing.level, finance: existing.finance },
    raised,
  );
}

/**
 * Troca o gestor (D3): o novo precisa ser ativo, da organização e não convidado; o anterior mantém
 * o acesso por compartilhamento individual (keepPreviousManagerAccess).
 */
export async function changeProjectManager(
  actor: Actor,
  input: ChangeManagerInput,
): Promise<void> {
  const { project, permission } = await getProjectAccess(
    actor,
    input.projectId,
  );
  if (project.archivedAt)
    throw new DomainError("INVALID_STATE", ARCHIVED_MESSAGE);
  authorize(actor, "project.changeManager", { permission, archived: false });
  const invalidManager = (message: string) =>
    new DomainError("INVALID_STATE", message, { field: "managerId" });
  if (input.managerId === project.managerId)
    throw invalidManager("Esta pessoa já é a gestora do projeto.");
  const manager = await db.user.findFirst({
    where: { id: input.managerId, organizationId: actor.organizationId },
    select: { id: true, role: true, status: true },
  });
  if (!manager || manager.status !== "ACTIVE" || manager.role === "GUEST")
    throw invalidManager(
      "O gestor precisa ser uma pessoa ativa e não convidada.",
    );
  if (input.version !== project.version)
    throw await conflictError(db, "project", project.id);

  const previousManagerId = project.managerId;
  await db.$transaction(async (tx) => {
    const result = await tx.project.updateMany({
      where: { id: project.id, version: input.version, archivedAt: null },
      data: { managerId: manager.id, version: { increment: 1 } },
    });
    if (result.count === 0)
      throw await conflictError(tx, "project", project.id);

    await keepPreviousManagerAccess(tx, actor, project, previousManagerId);
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "project.changeManager",
      entityType: "project",
      entityId: project.id,
      before: { managerId: previousManagerId },
      after: { managerId: manager.id },
    });
  });
}

/**
 * Arquivar e restaurar (R6, AC-19) mudam só `archivedAt`, `archivedById` e a versão: compartilhamentos,
 * gestor, campos e histórico ficam como estão. Exigem Administrar no projeto.
 */
async function setArchived(
  actor: Actor,
  input: ProjectVersionInput,
  archive: boolean,
): Promise<void> {
  const { project, permission } = await getProjectAccess(
    actor,
    input.projectId,
  );
  const isArchived = Boolean(project.archivedAt);
  authorize(actor, archive ? "project.archive" : "project.restore", {
    permission,
    // O estado é conferido abaixo, com mensagem própria; aqui vale só o nível.
    archived: !archive,
  });
  if (archive && isArchived)
    throw new DomainError("INVALID_STATE", "Este projeto já está arquivado.");
  if (!archive && !isArchived)
    throw new DomainError("INVALID_STATE", "Este projeto não está arquivado.");
  if (input.version !== project.version)
    throw await conflictError(db, "project", project.id);

  await db.$transaction(async (tx) => {
    const result = await tx.project.updateMany({
      where: {
        id: project.id,
        version: input.version,
        archivedAt: archive ? null : { not: null },
      },
      data: archive
        ? {
            archivedAt: new Date(),
            archivedById: actor.id,
            version: { increment: 1 },
          }
        : { archivedAt: null, archivedById: null, version: { increment: 1 } },
    });
    if (result.count === 0)
      throw await conflictError(tx, "project", project.id);
    const updated = await tx.project.findUniqueOrThrow({
      where: { id: project.id },
    });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: archive ? "project.archive" : "project.restore",
      entityType: "project",
      entityId: project.id,
      before: projectSnapshot(project),
      after: projectSnapshot(updated),
    });
  });
}

export const archiveProject = (actor: Actor, input: ProjectVersionInput) =>
  setArchived(actor, input, true);

export const restoreProject = (actor: Actor, input: ProjectVersionInput) =>
  setArchived(actor, input, false);
