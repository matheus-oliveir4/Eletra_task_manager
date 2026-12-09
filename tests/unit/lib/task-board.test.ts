import { describe, expect, it } from "vitest";
import { boardColumns } from "@/lib/task-board";

const statuses = [
  { id: "s1", name: "A fazer" },
  { id: "s2", name: "Em andamento" },
  { id: "s3", name: "Concluída" },
];

describe("boardColumns", () => {
  it("por status: uma coluna por status, na ordem do fluxo, inclusive vazias", () => {
    const columns = boardColumns(
      [
        { key: "s3", label: "Concluída", rows: ["c"] },
        { key: "s1", label: "A fazer", rows: ["a", "b"] },
      ],
      statuses,
      "status",
    );
    expect(columns.map((column) => column.key)).toEqual(["s1", "s2", "s3"]);
    expect(columns.map((column) => column.rows)).toEqual([
      ["a", "b"],
      [],
      ["c"],
    ]);
    expect(columns[1].status).toEqual(statuses[1]);
  });

  it("por lista: usa os grupos como vieram, sem status", () => {
    const columns = boardColumns(
      [{ key: "l1", label: "Geral", rows: ["a"] }],
      statuses,
      "list",
    );
    expect(columns).toEqual([
      { key: "l1", label: "Geral", status: null, rows: ["a"] },
    ]);
  });
});
