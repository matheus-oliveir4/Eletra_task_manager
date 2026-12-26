import { describe, expect, it } from "vitest";
import {
  cancelSprintSchema,
  closeSprintSchema,
  createSprintSchema,
  moveTaskSprintSchema,
  planTasksSchema,
  reorderBacklogSchema,
  startSprintSchema,
  updateSprintSchema,
} from "@/lib/validation/sprint";

const errorPaths = (result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[] }[] };
}) => result.error?.issues.map((issue) => issue.path.join(".")) ?? [];

const valid = {
  projectId: "p1",
  name: "  Sprint 1  ",
  ownerId: "u1",
  startsAt: "2026-12-21T09:00",
  endsAt: "2026-12-28T18:00",
};

describe("criar e editar sprint", () => {
  it("apara o nome e normaliza textos opcionais vazios para null", () => {
    expect(createSprintSchema.parse({ ...valid, goal: "  " })).toEqual({
      ...valid,
      name: "Sprint 1",
      goal: null,
      description: null,
    });
  });

  it("recusa nome vazio ou maior que 80 caracteres", () => {
    expect(
      errorPaths(createSprintSchema.safeParse({ ...valid, name: "   " })),
    ).toEqual(["name"]);
    expect(
      errorPaths(
        createSprintSchema.safeParse({ ...valid, name: "a".repeat(81) }),
      ),
    ).toEqual(["name"]);
  });

  it("recusa data e hora fora do formato AAAA-MM-DDTHH:mm", () => {
    expect(
      errorPaths(
        createSprintSchema.safeParse({ ...valid, startsAt: "2026-12-21" }),
      ),
    ).toEqual(["startsAt"]);
    expect(
      errorPaths(
        createSprintSchema.safeParse({ ...valid, endsAt: "21/12/2026 09:00" }),
      ),
    ).toEqual(["endsAt"]);
  });

  it("recusa meta acima de 500 caracteres", () => {
    expect(
      errorPaths(
        createSprintSchema.safeParse({ ...valid, goal: "a".repeat(501) }),
      ),
    ).toEqual(["goal"]);
  });

  it("editar exige sprintId e versão, sem projectId", () => {
    const rest: Partial<typeof valid> = { ...valid };
    delete rest.projectId;
    const parsed = updateSprintSchema.parse({
      ...rest,
      sprintId: "s1",
      version: "3",
    });
    expect(parsed.version).toBe(3);
    expect(parsed).not.toHaveProperty("projectId");
    expect(
      errorPaths(updateSprintSchema.safeParse({ ...rest, sprintId: "s1" })),
    ).toEqual(["version"]);
  });
});

describe("planejar e reordenar", () => {
  it("lista de tarefas de 1 a 100 ids", () => {
    expect(
      planTasksSchema.parse({ sprintId: "s1", taskIds: "a, b,c" }).taskIds,
    ).toEqual(["a", "b", "c"]);
    expect(
      errorPaths(planTasksSchema.safeParse({ sprintId: "s1", taskIds: " , " })),
    ).toEqual(["taskIds"]);
    const many = Array.from({ length: 101 }, (_, i) => `t${i}`).join(",");
    expect(
      errorPaths(planTasksSchema.safeParse({ sprintId: "s1", taskIds: many })),
    ).toEqual(["taskIds"]);
  });

  it("movimento só up, down ou top", () => {
    expect(
      reorderBacklogSchema.parse({ projectId: "p", taskId: "t", move: "top" })
        .move,
    ).toBe("top");
    expect(
      errorPaths(
        reorderBacklogSchema.safeParse({
          projectId: "p",
          taskId: "t",
          move: "left",
        }),
      ),
    ).toEqual(["move"]);
  });
});

describe("trocar a tarefa de sprint", () => {
  it("exige tarefa, origem e destino diferentes", () => {
    expect(
      moveTaskSprintSchema.parse({
        taskId: "t",
        fromSprintId: "a",
        toSprintId: "b",
      }),
    ).toEqual({ taskId: "t", fromSprintId: "a", toSprintId: "b" });
    expect(
      errorPaths(
        moveTaskSprintSchema.safeParse({
          taskId: "t",
          fromSprintId: "a",
          toSprintId: "a",
        }),
      ),
    ).toEqual(["toSprintId"]);
    expect(errorPaths(moveTaskSprintSchema.safeParse({ taskId: "t" }))).toEqual(
      ["fromSprintId", "toSprintId"],
    );
  });
});

describe("iniciar, encerrar e cancelar", () => {
  it("confirmLate ausente vira false; 'true' vira true", () => {
    expect(
      startSprintSchema.parse({ sprintId: "s", version: "1" }).confirmLate,
    ).toBe(false);
    expect(
      startSprintSchema.parse({
        sprintId: "s",
        version: "1",
        confirmLate: "true",
      }).confirmLate,
    ).toBe(true);
    expect(
      errorPaths(
        startSprintSchema.safeParse({
          sprintId: "s",
          version: "1",
          confirmLate: "x",
        }),
      ),
    ).toEqual(["confirmLate"]);
  });

  it("decisões: devolver ou transferir, separadas por vírgula", () => {
    const parsed = closeSprintSchema.parse({
      sprintId: "s",
      version: "2",
      summary: "  Entregue.  ",
      decisions: "t1:RETURN, t2:TRANSFER:s2",
    });
    expect(parsed.summary).toBe("Entregue.");
    expect(parsed.decisions).toEqual([
      { taskId: "t1", kind: "RETURN" },
      { taskId: "t2", kind: "TRANSFER", sprintId: "s2" },
    ]);
    expect(
      closeSprintSchema.parse({ sprintId: "s", version: "2", summary: "x" })
        .decisions,
    ).toEqual([]);
  });

  it("decisão malformada é recusada", () => {
    const base = { sprintId: "s", version: "2", summary: "x" };
    for (const decisions of [
      "t1",
      "t1:KEEP",
      "t1:TRANSFER",
      "t1:RETURN:s2",
      ":RETURN",
    ])
      expect(closeSprintSchema.safeParse({ ...base, decisions }).success).toBe(
        false,
      );
  });

  it("encerrar exige resumo; cancelar aceita sem resumo", () => {
    expect(
      errorPaths(
        closeSprintSchema.safeParse({
          sprintId: "s",
          version: "1",
          summary: " ",
        }),
      ),
    ).toEqual(["summary"]);
    expect(
      cancelSprintSchema.parse({ sprintId: "s", version: "1" }).summary,
    ).toBeNull();
  });
});
