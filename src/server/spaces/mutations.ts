import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { nameKey } from "@/lib/projects";
import type {
  CreateFolderInput,
  CreateSpaceInput,
  RenameFolderInput,
  SpaceVersionInput,
  UpdateSpaceInput,
} from "@/lib/validation/spaces";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import { db } from "@/server/db";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";
import { folderSnapshot, spaceSnapshot } from "@/server/spaces/snapshot";

const notFound = () => new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);

const duplicateSpace = () =>
  new DomainError("DUPLICATE", "Já existe um espaço com este nome.", {
    field: "name",
  });

const duplicateFolder = () =>
  new DomainError(
    "DUPLICATE",
    "Já existe uma pasta com este nome neste espaço.",
    {
      field: "name",
    },
  );

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

/** Espaço da organização do ator; de outra organização responde como inexistente. */
async function findSpaceInOrg(actor: Actor, spaceId: string) {
  const space = await db.space.findFirst({
    where: { id: spaceId, organizationId: actor.organizationId },
  });
  if (!space) throw notFound();
  return space;
}

async function assertSpaceNameFree(
  actor: Actor,
  key: string,
  exceptId?: string,
) {
  const taken = await db.space.findFirst({
    where: {
      organizationId: actor.organizationId,
      nameKey: key,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (taken) throw duplicateSpace();
}

async function assertFolderNameFree(
  spaceId: string,
  key: string,
  exceptId?: string,
) {
  const taken = await db.projectFolder.findFirst({
    where: {
      spaceId,
      nameKey: key,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (taken) throw duplicateFolder();
}

export async function createSpace(
  actor: Actor,
  input: CreateSpaceInput,
): Promise<{ id: string; name: string }> {
  authorize(actor, "space.manage");
  const key = nameKey(input.name);
  await assertSpaceNameFree(actor, key);
  try {
    return await db.$transaction(async (tx) => {
      const space = await tx.space.create({
        data: {
          organizationId: actor.organizationId,
          name: input.name,
          nameKey: key,
          description: input.description,
          createdById: actor.id,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "space.create",
        entityType: "space",
        entityId: space.id,
        after: spaceSnapshot(space),
      });
      return { id: space.id, name: space.name };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateSpace();
    throw error;
  }
}

export async function updateSpace(
  actor: Actor,
  input: UpdateSpaceInput,
): Promise<void> {
  authorize(actor, "space.manage");
  const target = await findSpaceInOrg(actor, input.spaceId);
  if (input.version !== target.version)
    throw await conflictError(db, "space", target.id);
  const key = nameKey(input.name);
  await assertSpaceNameFree(actor, key, target.id);
  try {
    await db.$transaction(async (tx) => {
      const result = await tx.space.updateMany({
        where: { id: target.id, version: input.version },
        data: {
          name: input.name,
          nameKey: key,
          description: input.description,
          version: { increment: 1 },
        },
      });
      if (result.count === 0) throw await conflictError(tx, "space", target.id);
      const updated = await tx.space.findUniqueOrThrow({
        where: { id: target.id },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "space.update",
        entityType: "space",
        entityId: target.id,
        before: spaceSnapshot(target),
        after: spaceSnapshot(updated),
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateSpace();
    throw error;
  }
}

async function setSpaceArchived(
  actor: Actor,
  input: SpaceVersionInput,
  archive: boolean,
): Promise<void> {
  authorize(actor, "space.manage");
  const target = await findSpaceInOrg(actor, input.spaceId);
  if (input.version !== target.version)
    throw await conflictError(db, "space", target.id);
  if (archive === Boolean(target.archivedAt))
    throw new DomainError(
      "INVALID_STATE",
      archive
        ? "Este espaço já está arquivado."
        : "Este espaço não está arquivado.",
    );

  await db.$transaction(async (tx) => {
    const result = await tx.space.updateMany({
      where: { id: target.id, version: input.version },
      data: {
        archivedAt: archive ? new Date() : null,
        archivedById: archive ? actor.id : null,
        version: { increment: 1 },
      },
    });
    if (result.count === 0) throw await conflictError(tx, "space", target.id);
    const updated = await tx.space.findUniqueOrThrow({
      where: { id: target.id },
    });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: archive ? "space.archive" : "space.restore",
      entityType: "space",
      entityId: target.id,
      before: spaceSnapshot(target),
      after: spaceSnapshot(updated),
    });
  });
}

/** Arquivar só tira o espaço da escolha de novos projetos e pastas; os projetos seguem normais (D7). */
export const archiveSpace = (actor: Actor, input: SpaceVersionInput) =>
  setSpaceArchived(actor, input, true);

export const restoreSpace = (actor: Actor, input: SpaceVersionInput) =>
  setSpaceArchived(actor, input, false);

export async function createFolder(
  actor: Actor,
  input: CreateFolderInput,
): Promise<{ id: string; name: string; spaceId: string }> {
  authorize(actor, "space.manage");
  const space = await findSpaceInOrg(actor, input.spaceId);
  if (space.archivedAt)
    throw new DomainError(
      "INVALID_STATE",
      "Restaure o espaço antes de criar pastas.",
    );
  const key = nameKey(input.name);
  await assertFolderNameFree(space.id, key);
  try {
    return await db.$transaction(async (tx) => {
      const folder = await tx.projectFolder.create({
        data: {
          organizationId: space.organizationId,
          spaceId: space.id,
          name: input.name,
          nameKey: key,
          createdById: actor.id,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "folder.create",
        entityType: "folder",
        entityId: folder.id,
        after: folderSnapshot(folder),
      });
      return { id: folder.id, name: folder.name, spaceId: space.id };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateFolder();
    throw error;
  }
}

export async function renameFolder(
  actor: Actor,
  input: RenameFolderInput,
): Promise<{ spaceId: string }> {
  authorize(actor, "space.manage");
  const target = await db.projectFolder.findFirst({
    where: { id: input.folderId, organizationId: actor.organizationId },
  });
  if (!target) throw notFound();
  if (input.version !== target.version)
    throw await conflictError(db, "folder", target.id);
  const key = nameKey(input.name);
  await assertFolderNameFree(target.spaceId, key, target.id);
  try {
    await db.$transaction(async (tx) => {
      const result = await tx.projectFolder.updateMany({
        where: { id: target.id, version: input.version },
        data: { name: input.name, nameKey: key, version: { increment: 1 } },
      });
      if (result.count === 0)
        throw await conflictError(tx, "folder", target.id);
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "folder.rename",
        entityType: "folder",
        entityId: target.id,
        before: folderSnapshot(target),
        after: folderSnapshot({ name: input.name, spaceId: target.spaceId }),
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateFolder();
    throw error;
  }
  return { spaceId: target.spaceId };
}
