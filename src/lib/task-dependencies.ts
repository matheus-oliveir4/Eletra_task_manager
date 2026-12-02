import { formatTaskNumber, type StatusCategory } from "@/lib/tasks";

export const DEPENDENCY_KINDS = ["BLOCKS", "RELATED"] as const;
export type DependencyKind = (typeof DEPENDENCY_KINDS)[number];

export const DEPENDENCY_EFFECTS = [
  "ALERT",
  "BLOCK_START",
  "BLOCK_FINISH",
] as const;
export type DependencyEffect = (typeof DEPENDENCY_EFFECTS)[number];

/** D20: limite por tarefa, contando as duas pontas. */
export const MAX_TASK_DEPENDENCIES = 50;

/** Tarefas oferecidas na escolha de dependência (as mais recentes, quando o projeto tem mais). */
export const MAX_DEPENDENCY_OPTIONS = 1000;

export const DEPENDENCY_EFFECT_LABELS: Record<DependencyEffect, string> = {
  ALERT: "Só avisa",
  BLOCK_START: "Impede iniciar",
  BLOCK_FINISH: "Impede concluir",
};

/**
 * Caminho de `from` até `to` pelas arestas (busca em largura, o mais curto) ou `null`. Usado para
 * explicar o ciclo: ligar P → S fecha um ciclo quando já existe caminho de S até P (D21).
 */
export function findCyclePath(
  edges: ReadonlyArray<{ from: string; to: string }>,
  from: string,
  to: string,
): string[] | null {
  const next = new Map<string, string[]>();
  for (const edge of edges)
    next.set(edge.from, [...(next.get(edge.from) ?? []), edge.to]);
  const previous = new Map<string, string | null>([[from, null]]);
  const queue = [from];
  for (let index = 0; index < queue.length; index++) {
    const node = queue[index];
    if (node === to) {
      const path: string[] = [];
      for (let at: string | null = node; at !== null; at = previous.get(at)!)
        path.unshift(at);
      return path;
    }
    for (const neighbor of next.get(node) ?? []) {
      if (previous.has(neighbor)) continue;
      previous.set(neighbor, node);
      queue.push(neighbor);
    }
  }
  return null;
}

/** "T-12 → T-15 → T-12". */
export function formatCyclePath(numbers: readonly number[]): string {
  return numbers.map(formatTaskNumber).join(" → ");
}

const listFormat = new Intl.ListFormat("pt-BR", {
  style: "long",
  type: "conjunction",
});

/** "Aguardando T-12 e T-15." (sem repetir, em ordem de número). */
export function formatWaitingMessage(numbers: readonly number[]): string {
  const unique = [...new Set(numbers)].sort((a, b) => a - b);
  return `Aguardando ${listFormat.format(unique.map(formatTaskNumber))}.`;
}

/** D22 e decisão 2: a predecessora segura a sucessora enquanto ativa e não concluída nem cancelada. */
export function isPendingPredecessor(predecessor: {
  archived: boolean;
  category: StatusCategory;
}): boolean {
  return (
    !predecessor.archived &&
    (predecessor.category === "NOT_STARTED" ||
      predecessor.category === "IN_PROGRESS")
  );
}

/** Predecessoras pendentes, filtradas pelo efeito quando pedido. */
export function pendingBlockers<
  T extends {
    effect: DependencyEffect | null;
    archived: boolean;
    category: StatusCategory;
  },
>(deps: readonly T[], effect?: DependencyEffect): T[] {
  return deps.filter(
    (dep) =>
      isPendingPredecessor(dep) &&
      (effect === undefined || dep.effect === effect),
  );
}

/**
 * Efeitos que impedem a mudança de categoria (D22). Cancelar e voltar a não iniciado nunca são
 * impedidos, nem a troca de status dentro da mesma categoria (a tarefa não começa nem termina).
 * `BLOCK_START` impede iniciar, reabrir e concluir; `BLOCK_FINISH` impede só concluir.
 */
export function blockingEffects(
  from: StatusCategory,
  to: StatusCategory,
): DependencyEffect[] {
  if (to === "CANCELED" || to === "NOT_STARTED" || from === to) return [];
  return to === "DONE" ? ["BLOCK_START", "BLOCK_FINISH"] : ["BLOCK_START"];
}

const NOTICE_PREFIX: Partial<Record<DependencyEffect, string>> = {
  BLOCK_START: "Não pode começar",
  BLOCK_FINISH: "Não pode ser concluída",
};

/**
 * D23: frases do aviso no topo do detalhe, uma por efeito impeditivo, a partir das predecessoras
 * pendentes ("Não pode começar enquanto T-12 e T-15 não forem concluídas ou canceladas."). `ALERT` não
 * impede nada e fica só na seção de dependências.
 */
export function waitingNotice(
  pending: ReadonlyArray<{ number: number; effect: DependencyEffect | null }>,
): string[] {
  return (["BLOCK_START", "BLOCK_FINISH"] as const).flatMap((effect) => {
    const numbers = [
      ...new Set(
        pending.filter((dep) => dep.effect === effect).map((dep) => dep.number),
      ),
    ].sort((a, b) => a - b);
    if (numbers.length === 0) return [];
    const rest =
      numbers.length === 1
        ? "não for concluída ou cancelada"
        : "não forem concluídas ou canceladas";
    return [
      `${NOTICE_PREFIX[effect]} enquanto ${listFormat.format(numbers.map(formatTaskNumber))} ${rest}.`,
    ];
  });
}

/** O efeito que impede a mudança, dadas as predecessoras pendentes, ou `null`. */
export function blocksStatusChange(
  from: StatusCategory,
  to: StatusCategory,
  pending: ReadonlyArray<{ effect: DependencyEffect | null }>,
): "BLOCK_START" | "BLOCK_FINISH" | null {
  const effects = blockingEffects(from, to);
  for (const effect of ["BLOCK_START", "BLOCK_FINISH"] as const)
    if (
      effects.includes(effect) &&
      pending.some((dep) => dep.effect === effect)
    )
      return effect;
  return null;
}
