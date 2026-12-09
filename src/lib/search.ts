import type { StatusColor } from "@/lib/tasks";

/** R8: termo de 2 a 100 caracteres; até 8 tarefas e 5 projetos. */
export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 100;
export const SEARCH_TASK_LIMIT = 8;
export const SEARCH_PROJECT_LIMIT = 5;

export type SearchTask = {
  id: string;
  number: number;
  title: string;
  project: { id: string; name: string };
  status: { name: string; color: StatusColor };
};

export type SearchProject = { id: string; name: string };

/** Contrato de `GET /api/busca`, entre a paleta e o servidor. */
export type SearchResult = {
  tasks: SearchTask[];
  projects: SearchProject[];
  /** A pessoa pode criar tarefa no projeto atual (`projeto`). */
  canCreate: boolean;
};

export function searchUrl(q: string | null, projectId: string | null): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (projectId) params.set("projeto", projectId);
  return `/api/busca?${params}`;
}
