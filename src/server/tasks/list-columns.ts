import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { CustomFieldType } from "@/lib/custom-fields";
import type { TaskRow } from "@/server/tasks/queries";

/** Coluna da lista: um campo ativo do projeto, com as opções (as arquivadas só para mostrar valores antigos). */
export type ListColumn = {
  id: string;
  name: string;
  type: CustomFieldType;
  options: Array<{ id: string; label: string; archived: boolean }>;
};

/** O que a soma precisa de uma linha: os valores e as subtarefas (que têm a mesma forma). */
type SummedRow = Pick<TaskRow, "values" | "subtasks">;

// Decimal(18,4) tem até 22 dígitos depois de somar centenas de linhas: o padrão do Decimal.js (20) arredondaria.
const Exact = Prisma.Decimal.clone({ precision: 60 });

function add(total: InstanceType<typeof Exact>, rows: SummedRow[], id: string) {
  let sum = total;
  for (const row of rows) {
    const value = row.values[id];
    if (value && "numberValue" in value)
      sum = sum.plus(new Exact(value.numberValue));
    sum = add(sum, row.subtasks, id);
  }
  return sum;
}

/**
 * Soma de cada coluna de número do grupo (R3): as tarefas do grupo e todas as subtarefas delas, abertas ou
 * recolhidas. Feita no servidor, em `Decimal`, e devolvida como texto ("12.5") para não passar pelo `number`.
 */
export function groupSums(
  rows: SummedRow[],
  columns: ListColumn[],
): Record<string, string> {
  const sums: Record<string, string> = {};
  for (const column of columns)
    if (column.type === "NUMBER")
      sums[column.id] = add(new Exact(0), rows, column.id).toFixed();
  return sums;
}
