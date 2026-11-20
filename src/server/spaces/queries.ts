import "server-only";
import { authorize, type Actor } from "@/server/authz/policy";
import { db } from "@/server/db";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";

export type SpaceRow = {
  id: string;
  name: string;
  description: string | null;
  archived: boolean;
  folderCount: number;
  version: number;
};

export type FolderRow = { id: string; name: string; version: number };

export type SpaceDetail = SpaceRow & { folders: FolderRow[] };

export type SpaceOption = {
  id: string;
  name: string;
  folders: { id: string; name: string }[];
};

const folderOrder = [{ nameKey: "asc" as const }, { id: "asc" as const }];

export async function listSpaces(actor: Actor): Promise<SpaceRow[]> {
  authorize(actor, "space.manage");
  const spaces = await db.space.findMany({
    where: { organizationId: actor.organizationId },
    orderBy: [{ nameKey: "asc" }, { id: "asc" }],
    include: { _count: { select: { folders: true } } },
  });
  return spaces.map((space) => ({
    id: space.id,
    name: space.name,
    description: space.description,
    archived: Boolean(space.archivedAt),
    folderCount: space._count.folders,
    version: space.version,
  }));
}

export async function getSpaceDetail(
  actor: Actor,
  spaceId: string,
): Promise<SpaceDetail> {
  authorize(actor, "space.manage");
  const space = await db.space.findFirst({
    where: { id: spaceId, organizationId: actor.organizationId },
    include: {
      folders: {
        orderBy: folderOrder,
        select: { id: true, name: true, version: true },
      },
    },
  });
  if (!space) throw new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE);
  return {
    id: space.id,
    name: space.name,
    description: space.description,
    archived: Boolean(space.archivedAt),
    folderCount: space.folders.length,
    version: space.version,
    folders: space.folders,
  };
}

/** Espaços ativos com as pastas, para escolher onde criar um projeto (D7). */
export async function listActiveSpacesWithFolders(
  actor: Actor,
): Promise<SpaceOption[]> {
  authorize(actor, "org.directory");
  return db.space.findMany({
    where: { organizationId: actor.organizationId, archivedAt: null },
    orderBy: [{ nameKey: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      folders: { orderBy: folderOrder, select: { id: true, name: true } },
    },
  });
}
