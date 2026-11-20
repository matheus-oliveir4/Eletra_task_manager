import "server-only";

/** Campos auditáveis do espaço. */
export function spaceSnapshot(space: {
  name: string;
  description: string | null;
  archivedAt: Date | null;
}) {
  return {
    name: space.name,
    description: space.description,
    archived: Boolean(space.archivedAt),
  };
}

/** Campos auditáveis da pasta. */
export function folderSnapshot(folder: { name: string; spaceId: string }) {
  return { name: folder.name, spaceId: folder.spaceId };
}
