/** Chave de unicidade de nomes (equipe, espaço, pasta): aparada e em minúsculas, sem diferenciar maiúsculas. */
export function nameKey(name: string): string {
  return name.trim().toLocaleLowerCase("pt-BR");
}

export const PROJECT_STATUSES = [
  "PLANNED",
  "IN_PROGRESS",
  "PAUSED",
  "DONE",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_PRIORITIES = [
  "LOW",
  "MEDIUM",
  "HIGH",
  "CRITICAL",
] as const;
export type ProjectPriority = (typeof PROJECT_PRIORITIES)[number];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  PLANNED: "Planejado",
  IN_PROGRESS: "Em andamento",
  PAUSED: "Pausado",
  DONE: "Concluído",
};

export const PROJECT_PRIORITY_LABELS: Record<ProjectPriority, string> = {
  LOW: "Baixa",
  MEDIUM: "Média",
  HIGH: "Alta",
  CRITICAL: "Crítica",
};
