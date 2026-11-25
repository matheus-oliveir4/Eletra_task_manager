import "server-only";

/** Campos auditáveis do status. */
export function statusSnapshot(status: {
  name: string;
  color: string;
  category: string;
  position: number;
}) {
  return {
    name: status.name,
    color: status.color,
    category: status.category,
    position: status.position,
  };
}

/** Campos auditáveis da lista. */
export function listSnapshot(list: {
  name: string;
  position: number;
  archivedAt: Date | null;
}) {
  return {
    name: list.name,
    position: list.position,
    archived: Boolean(list.archivedAt),
  };
}
