export const STATUS_CATEGORIES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "DONE",
  "CANCELED",
] as const;
export type StatusCategory = (typeof STATUS_CATEGORIES)[number];

export const STATUS_COLORS = [
  "NEUTRAL",
  "PRIMARY",
  "INFO",
  "SUCCESS",
  "WARNING",
  "DANGER",
  "LIME",
] as const;
export type StatusColor = (typeof STATUS_COLORS)[number];

export const TASK_TYPES = ["ACTIVITY", "FIX", "DELIVERABLE"] as const;
export type TaskType = (typeof TASK_TYPES)[number];

/** Os mesmos valores do INSERT da migration tarefas_nucleo (D18); o teste do schema confere. */
export const DEFAULT_STATUSES: ReadonlyArray<{
  name: string;
  color: StatusColor;
  category: StatusCategory;
}> = [
  { name: "A fazer", color: "NEUTRAL", category: "NOT_STARTED" },
  { name: "Em andamento", color: "INFO", category: "IN_PROGRESS" },
  { name: "Em revisão", color: "WARNING", category: "IN_PROGRESS" },
  { name: "Concluído", color: "SUCCESS", category: "DONE" },
  { name: "Cancelado", color: "NEUTRAL", category: "CANCELED" },
];

export const DEFAULT_LIST_NAME = "Geral";
