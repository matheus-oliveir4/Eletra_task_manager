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

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  ACTIVITY: "Atividade",
  FIX: "Correção",
  DELIVERABLE: "Entrega",
};

/** Trabalho em aberto: nem concluído nem cancelado. */
export function isOpenCategory(category: StatusCategory): boolean {
  return category === "NOT_STARTED" || category === "IN_PROGRESS";
}

export const STATUS_CATEGORY_LABELS: Record<StatusCategory, string> = {
  NOT_STARTED: "Não iniciado",
  IN_PROGRESS: "Em execução",
  DONE: "Concluído",
  CANCELED: "Cancelado",
};

export const STATUS_COLOR_LABELS: Record<StatusColor, string> = {
  NEUTRAL: "Neutro",
  PRIMARY: "Principal",
  INFO: "Azul",
  SUCCESS: "Verde",
  WARNING: "Âmbar",
  DANGER: "Vermelho",
  LIME: "Lima",
};

export const MAX_TASK_DEPTH = 2;
export const MAX_ESTIMATE_MINUTES = 99_999 * 60;

export function formatTaskNumber(number: number): string {
  return `T-${number}`;
}

/** "T-12", "#12" ou "12" → 12; qualquer outra coisa → null. */
export function parseTaskNumber(input: string): number | null {
  const match = input.trim().match(/^(?:t-|#)?(\d{1,9})$/i);
  if (!match) return null;
  const number = Number(match[1]);
  return number > 0 ? number : null;
}

/** Data de hoje (AAAA-MM-DD) no fuso informado. */
export function todayInTimeZone(
  timeZone: string,
  now: Date = new Date(),
): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** D12: vencimento antes de hoje e categoria diferente de concluído e cancelado. */
export function isOverdue(
  dueDate: string | null,
  category: StatusCategory,
  today: string,
): boolean {
  if (!dueDate || category === "DONE" || category === "CANCELED") return false;
  return dueDate < today;
}

/** R7: o que a troca de categoria faz com a data de conclusão; `undefined` não mexe nela. */
export function completionChange(
  from: StatusCategory,
  to: StatusCategory,
  now: Date = new Date(),
): Date | null | undefined {
  if ((from === "DONE") === (to === "DONE")) return undefined;
  return to === "DONE" ? now : null;
}

/** R7: o dia da conclusão (no fuso da organização) é depois do vencimento. */
export function isCompletedLate(
  completedOn: string | null,
  dueDate: string | null,
): boolean {
  return Boolean(completedOn && dueDate && completedOn > dueDate);
}

export type ProgressItem = {
  category: StatusCategory;
  overdue: boolean;
  blocked: boolean;
  estimateMinutes: number | null;
};

export type ProgressSummary = {
  total: number;
  byCategory: Record<StatusCategory, number>;
  overdue: number;
  blocked: number;
  estimateTotalMinutes: number;
  estimateDoneMinutes: number;
};

/** D13: contagens por categoria; a estimativa ignora as canceladas. */
export function summarizeProgress(items: ProgressItem[]): ProgressSummary {
  const summary: ProgressSummary = {
    total: items.length,
    byCategory: { NOT_STARTED: 0, IN_PROGRESS: 0, DONE: 0, CANCELED: 0 },
    overdue: 0,
    blocked: 0,
    estimateTotalMinutes: 0,
    estimateDoneMinutes: 0,
  };
  for (const item of items) {
    summary.byCategory[item.category] += 1;
    if (item.overdue) summary.overdue += 1;
    if (item.blocked) summary.blocked += 1;
    if (item.category === "CANCELED") continue;
    const minutes = item.estimateMinutes ?? 0;
    summary.estimateTotalMinutes += minutes;
    if (item.category === "DONE") summary.estimateDoneMinutes += minutes;
  }
  return summary;
}

/** "1,5" ou "1.5" → 90. Até duas casas, de 0 a 99 999 horas; inválido → null. */
export function hoursToMinutes(input: string): number | null {
  const match = input.trim().match(/^(\d{1,5})(?:[.,](\d{1,2}))?$/);
  if (!match) return null;
  const hours = Number(`${match[1]}.${match[2] ?? "0"}`);
  const minutes = Math.round(hours * 60);
  return minutes <= MAX_ESTIMATE_MINUTES ? minutes : null;
}

export function minutesToHours(minutes: number): string {
  const hours = Math.round((minutes / 60) * 100) / 100;
  return String(hours).replace(".", ",");
}
