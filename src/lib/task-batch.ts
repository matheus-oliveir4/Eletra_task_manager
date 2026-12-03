import type { ConflictInfo } from "@/lib/form-state";

/** Tarefa que o lote não alterou: número (null se não existe para a pessoa) e motivo. */
export type BatchFailure = {
  number: number | null;
  reason: string;
  conflict?: ConflictInfo;
};

export type BatchResult = {
  updated: number;
  unchanged: number;
  failed: BatchFailure[];
};

/** D31: "2 tarefas alteradas, 1 sem mudança, 1 com falha." */
export function batchSummary(result: BatchResult): string {
  const parts = [
    result.updated === 0
      ? "Nenhuma tarefa alterada"
      : result.updated === 1
        ? "1 tarefa alterada"
        : `${result.updated} tarefas alteradas`,
  ];
  if (result.unchanged > 0) parts.push(`${result.unchanged} sem mudança`);
  if (result.failed.length > 0) parts.push(`${result.failed.length} com falha`);
  return `${parts.join(", ")}.`;
}
