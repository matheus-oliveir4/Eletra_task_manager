import "server-only";
import type { SearchResult } from "@/lib/search";
import type { SearchInput } from "@/lib/validation/search";
import type { Actor } from "@/server/authz/policy";
import { searchProjects } from "@/server/projects/queries";
import { canCreateTaskIn, searchTasks } from "@/server/tasks/queries";

/** Busca do Ctrl+K (R8). Cada consulta aplica o escopo de acesso do seu módulo. */
export async function globalSearch(
  actor: Actor,
  { q, number, projectId }: SearchInput,
): Promise<SearchResult> {
  const [tasks, projects, canCreate] = await Promise.all([
    q ? searchTasks(actor, q, number) : [],
    q ? searchProjects(actor, q) : [],
    projectId ? canCreateTaskIn(actor, projectId) : false,
  ]);
  return { tasks, projects, canCreate };
}
