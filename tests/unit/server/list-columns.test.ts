import { describe, expect, it } from "vitest";
import { groupSums, type ListColumn } from "@/server/tasks/list-columns";
import type { TaskRow } from "@/server/tasks/queries";

const base: TaskRow = {
  id: "t",
  number: 1,
  title: "Tarefa",
  depth: 0,
  version: 1,
  status: {
    id: "s",
    name: "A fazer",
    color: "NEUTRAL",
    category: "NOT_STARTED",
  },
  priority: "MEDIUM",
  assignee: null,
  dueDate: null,
  overdue: false,
  completedOn: null,
  completedLate: false,
  blocked: false,
  waiting: false,
  archived: false,
  labels: [],
  values: {},
  can: { progress: false, update: false, labels: false, fields: false },
  sprint: null,
  subtasks: [],
};

const row = (
  values: TaskRow["values"] = {},
  subtasks: TaskRow[] = [],
): TaskRow => ({ ...base, values, subtasks });
const num = (numberValue: string) => ({ numberValue });

const column = (id: string, type: ListColumn["type"]): ListColumn => ({
  id,
  name: id,
  type,
  options: [],
});

describe("groupSums", () => {
  it("soma só as colunas de número, contando a tarefa e as subtarefas de todos os níveis", () => {
    const rows = [
      row({ h: num("1.5") }, [
        row({ h: num("2") }, [row({ h: num("0.25") })]),
        row({}),
      ]),
      row({ h: num("-1") }),
    ];
    expect(
      groupSums(rows, [column("h", "NUMBER"), column("t", "TEXT")]),
    ).toEqual({ h: "2.75" });
  });

  it("soma exata, sem erro de ponto flutuante", () => {
    const rows = [row({ h: num("0.1") }), row({ h: num("0.2") })];
    expect(groupSums(rows, [column("h", "NUMBER")])).toEqual({ h: "0.3" });
  });

  it("não perde dígitos com muitas linhas de 14 inteiros e 4 decimais", () => {
    // 1000 × 99999999999999,9999 = 99999999999999999,9; com 0,1234 a mais são 22 dígitos significativos.
    const rows = [
      ...Array.from({ length: 1000 }, () =>
        row({ h: num("99999999999999.9999") }),
      ),
      row({ h: num("0.1234") }),
    ];
    expect(groupSums(rows, [column("h", "NUMBER")])).toEqual({
      h: "100000000000000000.0234",
    });
  });

  it("sem valores, soma zero; sem colunas de número, não há somas", () => {
    expect(groupSums([row(), row()], [column("h", "NUMBER")])).toEqual({
      h: "0",
    });
    expect(groupSums([row({ h: num("3") })], [column("t", "TEXT")])).toEqual(
      {},
    );
    expect(groupSums([row()], [])).toEqual({});
  });

  it("valor de outro tipo na mesma coluna é ignorado", () => {
    expect(
      groupSums(
        [row({ h: { textValue: "x" } }), row({ h: num("4") })],
        [column("h", "NUMBER")],
      ),
    ).toEqual({ h: "4" });
  });
});
