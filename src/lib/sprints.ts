export const SPRINT_STATUSES = [
  "PLANNED",
  "ACTIVE",
  "CLOSED",
  "CANCELED",
] as const;
export type SprintStatus = (typeof SPRINT_STATUSES)[number];

export const SPRINT_STATUS_LABELS: Record<SprintStatus, string> = {
  PLANNED: "Planejada",
  ACTIVE: "Em andamento",
  CLOSED: "Encerrada",
  CANCELED: "Cancelada",
};

export const SPRINT_OUTCOME_LABELS = {
  COMPLETED: "Concluída",
  RETURNED: "Voltou ao backlog",
  TRANSFERRED: "Transferida",
  CANCELED: "Cancelada",
} as const;
export type SprintOutcome = keyof typeof SPRINT_OUTCOME_LABELS;

const TRANSITIONS: Record<SprintStatus, readonly SprintStatus[]> = {
  PLANNED: ["ACTIVE", "CANCELED"],
  ACTIVE: ["CLOSED", "CANCELED"],
  CLOSED: [],
  CANCELED: [],
};

export const canTransition = (from: SprintStatus, to: SprintStatus) =>
  TRANSITIONS[from].includes(to);

export const isSprintEditable = (status: SprintStatus) =>
  status === "PLANNED" || status === "ACTIVE";

/** "Vencida" é calculada, nunca gravada. O instante independe do fuso; o fuso só entra na exibição. */
export function isSprintOverdue(
  sprint: { status: SprintStatus; endsAt: Date },
  now: Date,
): boolean {
  return sprint.status === "ACTIVE" && sprint.endsAt.getTime() < now.getTime();
}

export type BacklogFlags = {
  noAssignee: boolean;
  noEstimate: boolean;
  noDescription: boolean;
};

export function backlogFlags(task: {
  assigneeId: string | null;
  estimateMinutes: number | null;
  description: string | null;
}): BacklogFlags {
  return {
    noAssignee: task.assigneeId === null,
    noEstimate: task.estimateMinutes === null,
    noDescription: !task.description || task.description.trim() === "",
  };
}

export type BacklogMove = "up" | "down" | "top";

/** Nova ordem depois de mover `id`; sem efeito nos extremos ou com id desconhecido. */
export function moveInOrder(
  ids: string[],
  id: string,
  move: BacklogMove,
): string[] {
  const index = ids.indexOf(id);
  if (index < 0) return ids;
  const next = [...ids];
  if (move === "top") {
    if (index === 0) return ids;
    next.splice(index, 1);
    next.unshift(id);
    return next;
  }
  const target = move === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= ids.length) return ids;
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
