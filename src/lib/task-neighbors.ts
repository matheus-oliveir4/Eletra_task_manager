/**
 * Anterior e próxima de uma tarefa na ordem visível da lista (L5). `null` quando não há ordem ou a tarefa não
 * está nela (aberta por link, por uma subtarefa recolhida...): o painel esconde os botões nesse caso.
 */
export function taskNeighbors(
  order: readonly number[],
  number: number,
): { previous: number | null; next: number | null } | null {
  const index = order.indexOf(number);
  if (index === -1) return null;
  return {
    previous: order[index - 1] ?? null,
    next: order[index + 1] ?? null,
  };
}
