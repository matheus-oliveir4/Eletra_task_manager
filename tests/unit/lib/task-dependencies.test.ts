import { describe, expect, it } from "vitest";
import {
  DEPENDENCY_EFFECT_LABELS,
  DEPENDENCY_EFFECTS,
  blockingEffects,
  blocksStatusChange,
  findCyclePath,
  formatCyclePath,
  formatWaitingMessage,
  isPendingPredecessor,
  pendingBlockers,
  waitingNotice,
} from "@/lib/task-dependencies";

const edge = (from: string, to: string) => ({ from, to });

describe("findCyclePath", () => {
  it("devolve o caminho direto", () => {
    expect(findCyclePath([edge("a", "b")], "a", "b")).toEqual(["a", "b"]);
  });

  it("devolve o caminho indireto com três nós", () => {
    const edges = [edge("b", "c"), edge("a", "b")];
    expect(findCyclePath(edges, "a", "c")).toEqual(["a", "b", "c"]);
  });

  it("devolve null sem caminho (as arestas têm direção)", () => {
    expect(findCyclePath([edge("a", "b")], "b", "a")).toBeNull();
    expect(findCyclePath([], "a", "b")).toBeNull();
  });

  it("acha o caminho mais curto num grafo com ramos e sem repetir nós", () => {
    const edges = [
      edge("a", "x"),
      edge("x", "y"),
      edge("y", "a"),
      edge("y", "d"),
      edge("a", "b"),
      edge("b", "d"),
      edge("x", "z"),
    ];
    expect(findCyclePath(edges, "a", "d")).toEqual(["a", "b", "d"]);
    expect(findCyclePath(edges, "z", "d")).toBeNull();
  });

  it("de um nó até ele mesmo é o próprio nó", () => {
    expect(findCyclePath([], "a", "a")).toEqual(["a"]);
  });
});

describe("formatCyclePath e formatWaitingMessage", () => {
  it("escreve o ciclo com os números das tarefas", () => {
    expect(formatCyclePath([12, 15, 12])).toBe("T-12 → T-15 → T-12");
  });

  it("lista as pendentes com vírgula e 'e', sem repetir e em ordem", () => {
    expect(formatWaitingMessage([12])).toBe("Aguardando T-12.");
    expect(formatWaitingMessage([15, 12])).toBe("Aguardando T-12 e T-15.");
    expect(formatWaitingMessage([20, 12, 15, 12])).toBe(
      "Aguardando T-12, T-15 e T-20.",
    );
  });
});

describe("isPendingPredecessor e pendingBlockers (D22)", () => {
  const dep = (
    effect: (typeof DEPENDENCY_EFFECTS)[number] | null,
    category: "NOT_STARTED" | "IN_PROGRESS" | "DONE" | "CANCELED",
    archived = false,
  ) => ({ effect, category, archived });

  it("pendente = ativa e não iniciada ou em execução", () => {
    expect(isPendingPredecessor(dep("ALERT", "NOT_STARTED"))).toBe(true);
    expect(isPendingPredecessor(dep("ALERT", "IN_PROGRESS"))).toBe(true);
    expect(isPendingPredecessor(dep("ALERT", "DONE"))).toBe(false);
    expect(isPendingPredecessor(dep("ALERT", "CANCELED"))).toBe(false);
    expect(isPendingPredecessor(dep("ALERT", "IN_PROGRESS", true))).toBe(false);
  });

  it("filtra pelas pendentes e, se pedido, pelo efeito", () => {
    const deps = [
      dep("BLOCK_START", "IN_PROGRESS"),
      dep("BLOCK_FINISH", "NOT_STARTED"),
      dep("ALERT", "NOT_STARTED"),
      dep("BLOCK_START", "DONE"),
      dep("BLOCK_START", "NOT_STARTED", true),
    ];
    expect(pendingBlockers(deps)).toEqual([deps[0], deps[1], deps[2]]);
    expect(pendingBlockers(deps, "BLOCK_START")).toEqual([deps[0]]);
    expect(pendingBlockers(deps, "BLOCK_FINISH")).toEqual([deps[1]]);
  });
});

describe("blockingEffects e blocksStatusChange (D22)", () => {
  const start = [{ effect: "BLOCK_START" as const }];
  const finish = [{ effect: "BLOCK_FINISH" as const }];
  const alert = [{ effect: "ALERT" as const }];

  it("cancelar e voltar a não iniciado nunca são impedidos", () => {
    expect(blockingEffects("IN_PROGRESS", "CANCELED")).toEqual([]);
    expect(blockingEffects("IN_PROGRESS", "NOT_STARTED")).toEqual([]);
    expect(blocksStatusChange("NOT_STARTED", "CANCELED", start)).toBeNull();
    expect(blocksStatusChange("DONE", "NOT_STARTED", finish)).toBeNull();
  });

  it("BLOCK_START impede sair de não iniciado e reabrir", () => {
    expect(blocksStatusChange("NOT_STARTED", "IN_PROGRESS", start)).toBe(
      "BLOCK_START",
    );
    expect(blocksStatusChange("NOT_STARTED", "DONE", start)).toBe(
      "BLOCK_START",
    );
    expect(blocksStatusChange("CANCELED", "IN_PROGRESS", start)).toBe(
      "BLOCK_START",
    );
    expect(blocksStatusChange("IN_PROGRESS", "DONE", start)).toBe(
      "BLOCK_START",
    );
  });

  it("mudar de status dentro da mesma categoria não é impedido", () => {
    expect(blockingEffects("IN_PROGRESS", "IN_PROGRESS")).toEqual([]);
    expect(blocksStatusChange("IN_PROGRESS", "IN_PROGRESS", start)).toBeNull();
    expect(blocksStatusChange("DONE", "DONE", finish)).toBeNull();
  });

  it("BLOCK_FINISH impede só concluir", () => {
    expect(blocksStatusChange("NOT_STARTED", "IN_PROGRESS", finish)).toBeNull();
    expect(blocksStatusChange("IN_PROGRESS", "DONE", finish)).toBe(
      "BLOCK_FINISH",
    );
    expect(blockingEffects("IN_PROGRESS", "DONE")).toEqual([
      "BLOCK_START",
      "BLOCK_FINISH",
    ]);
  });

  it("ALERT e lista vazia não impedem", () => {
    expect(blocksStatusChange("NOT_STARTED", "DONE", alert)).toBeNull();
    expect(blocksStatusChange("NOT_STARTED", "DONE", [])).toBeNull();
  });

  it("com os dois efeitos ao concluir, BLOCK_START vem primeiro", () => {
    expect(
      blocksStatusChange("NOT_STARTED", "DONE", [...finish, ...start]),
    ).toBe("BLOCK_START");
  });
});

describe("rótulos", () => {
  it("todo efeito tem rótulo", () => {
    for (const effect of DEPENDENCY_EFFECTS)
      expect(DEPENDENCY_EFFECT_LABELS[effect]).toBeTruthy();
  });
});

describe("waitingNotice (D23)", () => {
  const dep = (
    number: number,
    effect: "ALERT" | "BLOCK_START" | "BLOCK_FINISH",
  ) => ({
    number,
    effect,
  });

  it("sem impeditiva pendente não há aviso; ALERT só aparece na seção", () => {
    expect(waitingNotice([])).toEqual([]);
    expect(waitingNotice([dep(12, "ALERT")])).toEqual([]);
  });

  it("uma frase por efeito, no singular e no plural, sem repetir e em ordem", () => {
    expect(waitingNotice([dep(12, "BLOCK_START")])).toEqual([
      "Não pode começar enquanto T-12 não for concluída ou cancelada.",
    ]);
    expect(
      waitingNotice([
        dep(20, "BLOCK_FINISH"),
        dep(15, "BLOCK_START"),
        dep(12, "BLOCK_START"),
        dep(30, "ALERT"),
        dep(21, "BLOCK_FINISH"),
      ]),
    ).toEqual([
      "Não pode começar enquanto T-12 e T-15 não forem concluídas ou canceladas.",
      "Não pode ser concluída enquanto T-20 e T-21 não forem concluídas ou canceladas.",
    ]);
  });
});
