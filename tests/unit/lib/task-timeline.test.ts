import { describe, expect, it } from "vitest";
import { describeTaskChange, peopleIn } from "@/lib/task-timeline";

const people = { u1: "Ana", u2: "Bruno" };

describe("describeTaskChange", () => {
  it("criação de tarefa e de subtarefa", () => {
    expect(describeTaskChange("task.create", null, { parentId: null })).toEqual(
      ["Tarefa criada"],
    );
    expect(describeTaskChange("task.create", null, { parentId: "t1" })).toEqual(
      ["Subtarefa criada"],
    );
  });

  it("edição: uma frase por campo, na ordem da tela; descrição e critérios só como alterados", () => {
    expect(
      describeTaskChange(
        "task.update",
        {
          title: "A",
          acceptanceCriteria: null,
          priority: "LOW",
          dueDate: null,
          estimateMinutes: 90,
          description: "x",
          type: "ACTIVITY",
          listName: "Geral",
          startDate: "2026-12-01",
        },
        {
          title: "B",
          acceptanceCriteria: "novo",
          priority: "CRITICAL",
          dueDate: "2026-12-31",
          estimateMinutes: null,
          description: "y",
          type: "FIX",
          listName: "Campo",
          startDate: null,
        },
      ),
    ).toEqual([
      "Título: A → B",
      "Descrição alterada",
      "Tipo: Atividade → Correção",
      "Prioridade: Baixa → Crítica",
      "Lista: Geral → Campo",
      "Início: 01/12/2026 → —",
      "Vencimento: — → 31/12/2026",
      "Estimativa: 1,5 h → —",
      "Critérios de aceite alterados",
    ]);
  });

  it("edição sem campos conhecidos vira 'Tarefa alterada'", () => {
    expect(describeTaskChange("task.update", {}, { listId: "l2" })).toEqual([
      "Tarefa alterada",
    ]);
  });

  it("responsável, com nomes resolvidos e pessoa ausente", () => {
    expect(
      describeTaskChange(
        "task.assign",
        { assigneeId: "u1" },
        { assigneeId: "u2" },
        people,
      ),
    ).toEqual(["Responsável: Ana → Bruno"]);
    expect(
      describeTaskChange(
        "task.assign",
        { assigneeId: null },
        { assigneeId: "u9" },
        people,
      ),
    ).toEqual(["Responsável: ninguém → Pessoa removida"]);
  });

  it("colaboradores adicionados e removidos", () => {
    expect(
      describeTaskChange(
        "task.collaborators",
        { collaboratorIds: ["u1"] },
        { collaboratorIds: ["u2"] },
        people,
      ),
    ).toEqual(["Colaborador adicionado: Bruno", "Colaborador removido: Ana"]);
  });

  it("status e conversão de item", () => {
    expect(
      describeTaskChange(
        "task.status",
        { statusName: "A fazer" },
        { statusName: "Em andamento" },
      ),
    ).toEqual(["Status: A fazer → Em andamento"]);
    expect(
      describeTaskChange("task.checklist.convert", null, {
        subtaskNumber: 1043,
      }),
    ).toEqual(["Item da checklist convertido em T-1043"]);
  });

  it("subtarefa criada a partir de item da checklist registra a origem", () => {
    expect(
      describeTaskChange("task.create", null, {
        parentId: "t1",
        fromChecklistOf: 1042,
      }),
    ).toEqual(["Subtarefa criada a partir da checklist de T-1042"]);
  });

  it("cópia registra a tarefa de origem (D30)", () => {
    expect(
      describeTaskChange("task.create", null, { duplicatedFrom: 12 }),
    ).toEqual(["Duplicada de T-12"]);
    expect(
      describeTaskChange("task.create", null, {
        parentId: "t1",
        duplicatedFrom: 13,
      }),
    ).toEqual(["Duplicada de T-13"]);
  });

  it("itens da checklist: adicionar, editar, marcar, reabrir, remover e reordenar", () => {
    const item = { itemId: "i1", text: "Medir isolação" };
    expect(describeTaskChange("task.checklist.add", null, item)).toEqual([
      "Item adicionado à checklist: Medir isolação",
    ]);
    expect(
      describeTaskChange(
        "task.checklist.update",
        { itemId: "i1", text: "Medir" },
        item,
      ),
    ).toEqual(["Item da checklist: Medir → Medir isolação"]);
    expect(
      describeTaskChange(
        "task.checklist.toggle",
        { ...item, done: false },
        { ...item, done: true },
      ),
    ).toEqual(["Item concluído: Medir isolação"]);
    expect(
      describeTaskChange(
        "task.checklist.toggle",
        { ...item, done: true },
        { ...item, done: false },
      ),
    ).toEqual(["Item reaberto: Medir isolação"]);
    expect(
      describeTaskChange(
        "task.checklist.remove",
        { ...item, done: false },
        null,
      ),
    ).toEqual(["Item removido da checklist: Medir isolação"]);
    expect(
      describeTaskChange(
        "task.checklist.reorder",
        { order: ["a", "b"] },
        { order: ["b", "a"] },
      ),
    ).toEqual(["Checklist reordenada"]);
  });

  it("bloqueio com e sem quem resolve; desbloqueio com e sem observação", () => {
    expect(
      describeTaskChange(
        "task.block",
        null,
        { blockedReason: "Aguardando peça", blockedOwnerId: "u1" },
        { u1: "Ana" },
      ),
    ).toEqual(["Bloqueada: Aguardando peça", "Quem resolve: Ana"]);
    expect(
      describeTaskChange("task.block", null, {
        blockedReason: "Chuva",
        blockedOwnerId: null,
      }),
    ).toEqual(["Bloqueada: Chuva"]);
    expect(
      describeTaskChange("task.unblock", null, { note: "Peça chegou" }),
    ).toEqual(["Desbloqueada", "Observação: Peça chegou"]);
    expect(describeTaskChange("task.unblock", null, { note: null })).toEqual([
      "Desbloqueada",
    ]);
  });

  it("arquivar e restaurar, direto ou junto com a principal", () => {
    expect(
      describeTaskChange("task.archive", null, { archived: true, subtasks: 2 }),
    ).toEqual(["Tarefa arquivada"]);
    expect(
      describeTaskChange("task.archive", null, { withTaskNumber: 1042 }),
    ).toEqual(["Arquivada junto com T-1042"]);
    expect(describeTaskChange("task.restore", null, {})).toEqual([
      "Tarefa restaurada",
    ]);
    expect(
      describeTaskChange("task.restore", null, { withTaskNumber: 7 }),
    ).toEqual(["Restaurada junto com T-7"]);
  });

  it("etiquetas adicionadas e removidas", () => {
    expect(
      describeTaskChange(
        "task.labels",
        { labels: ["Alfa", "Beta"] },
        { labels: ["Beta", "Gama"] },
      ),
    ).toEqual(["Etiqueta adicionada: Gama", "Etiqueta removida: Alfa"]);
    expect(describeTaskChange("task.labels", null, null)).toEqual([
      "Etiquetas alteradas",
    ]);
  });

  it("valor de campo, formatado pelo tipo, com o rótulo do momento", () => {
    const change = (type: string, before: unknown, after: unknown) =>
      describeTaskChange(
        "task.fieldValue",
        { fieldName: "Campo", type, value: before },
        { fieldName: "Campo", type, value: after },
      );
    expect(change("TEXT", null, "Olá")).toEqual(["Campo: — → Olá"]);
    expect(change("NUMBER", "1250.75", "-3")).toEqual(["Campo: 1.250,75 → -3"]);
    expect(change("DATE", "2026-12-24", null)).toEqual([
      "Campo: 24/12/2026 → —",
    ]);
    expect(change("CHECKBOX", null, "true")).toEqual(["Campo: Não → Sim"]);
    expect(change("MULTI_SELECT", "X, Z", "Y")).toEqual(["Campo: X, Z → Y"]);
  });

  it("dependência criada e removida, do ponto de vista de cada tarefa (D33)", () => {
    const added = (relation: string, effect: string | null) =>
      describeTaskChange("task.dependency.add", null, {
        relation,
        otherNumber: 12,
        effect,
      });
    const removed = (relation: string) =>
      describeTaskChange(
        "task.dependency.remove",
        { relation, otherNumber: 15, effect: "ALERT" },
        null,
      );
    expect(added("waits", "BLOCK_START")).toEqual([
      "Passou a aguardar T-12 (Impede iniciar)",
    ]);
    expect(added("releases", "BLOCK_FINISH")).toEqual([
      "Passou a liberar T-12 (Impede concluir)",
    ]);
    expect(added("related", null)).toEqual(["Relacionada a T-12"]);
    expect(removed("waits")).toEqual(["Deixou de aguardar T-15"]);
    expect(removed("releases")).toEqual(["Deixou de liberar T-15"]);
    expect(removed("related")).toEqual(["Deixou de ser relacionada a T-15"]);
    expect(describeTaskChange("task.dependency.add", null, null)).toEqual([
      "Dependências alteradas",
    ]);
  });

  it("eventos da sprint: entrou, saiu, transferida, encerrada e cancelada", () => {
    const at = (event: string, extra: Record<string, unknown> = {}) =>
      describeTaskChange("task.sprint", null, {
        sprintId: "s1",
        sprintName: "Sprint 12",
        event,
        ...extra,
      });
    expect(at("added")).toEqual(["Entrou na sprint Sprint 12"]);
    expect(at("removed")).toEqual(["Saiu da sprint Sprint 12"]);
    expect(at("closed")).toEqual(["Sprint Sprint 12 encerrada"]);
    expect(at("canceled")).toEqual(["Sprint Sprint 12 cancelada"]);
    expect(
      at("transferred", { toSprintId: "s2", toSprintName: "Sprint 13" }),
    ).toEqual(["Transferida da sprint Sprint 12 para Sprint 13"]);
  });

  it("evento de sprint desconhecido ou sem nome não quebra", () => {
    expect(
      describeTaskChange("task.sprint", null, {
        sprintId: "s1",
        event: "novo",
      }),
    ).toEqual(["Sprint alterada"]);
    expect(describeTaskChange("task.sprint", null, { event: "added" })).toEqual(
      ["Entrou na sprint —"],
    );
    expect(describeTaskChange("task.sprint", null, null)).toEqual([
      "Sprint alterada",
    ]);
  });

  it("ação desconhecida não quebra a linha do tempo", () => {
    expect(describeTaskChange("task.algo", null, null)).toEqual([
      "Tarefa alterada",
    ]);
  });
});

describe("peopleIn", () => {
  it("reúne responsável, dono do bloqueio e colaboradores, sem repetir", () => {
    expect(
      peopleIn(
        { assigneeId: "u1", collaboratorIds: ["u2", "u3"] },
        { assigneeId: "u2", blockedOwnerId: "u4", collaboratorIds: ["u3"] },
      ).sort(),
    ).toEqual(["u1", "u2", "u3", "u4"]);
    expect(peopleIn(null, undefined)).toEqual([]);
  });
});
