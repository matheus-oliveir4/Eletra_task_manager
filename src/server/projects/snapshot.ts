import "server-only";
import { dateToDateOnly } from "@/lib/dates";

/** Campos auditáveis do projeto (datas em AAAA-MM-DD). */
export function projectSnapshot(project: {
  name: string;
  description: string | null;
  objective: string | null;
  scope: string | null;
  spaceId: string;
  folderId: string | null;
  plannedStart: Date | null;
  plannedEnd: Date | null;
  priority: string;
  status: string;
  managerId: string;
  archivedAt: Date | null;
}) {
  return {
    name: project.name,
    description: project.description,
    objective: project.objective,
    scope: project.scope,
    spaceId: project.spaceId,
    folderId: project.folderId,
    plannedStart: dateToDateOnly(project.plannedStart),
    plannedEnd: dateToDateOnly(project.plannedEnd),
    priority: project.priority,
    status: project.status,
    managerId: project.managerId,
    archived: Boolean(project.archivedAt),
  };
}
