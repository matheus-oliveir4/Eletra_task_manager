import { describe, expect, it } from "vitest";
import {
  createListSchema,
  createStatusSchema,
  listVersionSchema,
  removeStatusSchema,
  reorderSchema,
  updateListSchema,
  updateStatusSchema,
} from "@/lib/validation/workflow";

const errorPaths = (result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[] }[] };
}) => result.error?.issues.map((issue) => issue.path.join(".")) ?? [];

describe("validação de status", () => {
  it("apara o nome e aceita cor e categoria conhecidas", () => {
    expect(
      createStatusSchema.parse({
        projectId: "p1",
        name: "  Em teste  ",
        color: "INFO",
        category: "IN_PROGRESS",
      }),
    ).toEqual({
      projectId: "p1",
      name: "Em teste",
      color: "INFO",
      category: "IN_PROGRESS",
    });
  });

  it("recusa nome vazio ou longo, cor e categoria desconhecidas", () => {
    const base = {
      projectId: "p1",
      name: "Ok",
      color: "INFO",
      category: "DONE",
    };
    expect(
      errorPaths(createStatusSchema.safeParse({ ...base, name: "  " })),
    ).toEqual(["name"]);
    expect(
      errorPaths(
        createStatusSchema.safeParse({ ...base, name: "x".repeat(41) }),
      ),
    ).toEqual(["name"]);
    expect(
      errorPaths(createStatusSchema.safeParse({ ...base, color: "PINK" })),
    ).toEqual(["color"]);
    expect(
      errorPaths(createStatusSchema.safeParse({ ...base, category: "PAUSED" })),
    ).toEqual(["category"]);
  });

  it("edição exige statusId e versão válida", () => {
    const base = {
      projectId: "p1",
      name: "Ok",
      color: "INFO",
      category: "DONE",
    };
    expect(
      updateStatusSchema.parse({ ...base, statusId: "s1", version: "3" }),
    ).toMatchObject({ statusId: "s1", version: 3 });
    expect(
      updateStatusSchema.safeParse({ ...base, statusId: "s1", version: "0" })
        .success,
    ).toBe(false);
  });

  it("remoção exige destino diferente da origem", () => {
    expect(
      removeStatusSchema.parse({
        projectId: "p1",
        statusId: "a",
        targetStatusId: "b",
      }),
    ).toEqual({ projectId: "p1", statusId: "a", targetStatusId: "b" });
    expect(
      errorPaths(
        removeStatusSchema.safeParse({
          projectId: "p1",
          statusId: "a",
          targetStatusId: "a",
        }),
      ),
    ).toEqual(["targetStatusId"]);
    expect(
      errorPaths(
        removeStatusSchema.safeParse({
          projectId: "p1",
          statusId: "a",
          targetStatusId: "",
        }),
      ),
    ).toEqual(["targetStatusId"]);
  });
});

describe("validação de reordenação (D10)", () => {
  it("converte as listas de ids separadas por vírgula", () => {
    expect(
      reorderSchema.parse({
        projectId: "p1",
        expected: "a,b,c",
        order: "c, a ,b",
      }),
    ).toEqual({
      projectId: "p1",
      expected: ["a", "b", "c"],
      order: ["c", "a", "b"],
    });
  });

  it("recusa conjuntos diferentes, repetição e lista vazia", () => {
    expect(
      reorderSchema.safeParse({
        projectId: "p1",
        expected: "a,b",
        order: "a,c",
      }).success,
    ).toBe(false);
    expect(
      reorderSchema.safeParse({
        projectId: "p1",
        expected: "a,b",
        order: "a,a",
      }).success,
    ).toBe(false);
    expect(
      reorderSchema.safeParse({
        projectId: "p1",
        expected: "a,a",
        order: "a,a",
      }).success,
    ).toBe(false);
    expect(
      reorderSchema.safeParse({ projectId: "p1", expected: "", order: "" })
        .success,
    ).toBe(false);
  });
});

describe("validação de listas", () => {
  it("apara o nome e limita a 60 caracteres", () => {
    expect(
      createListSchema.parse({ projectId: "p1", name: "  Obras civis " }),
    ).toEqual({
      projectId: "p1",
      name: "Obras civis",
    });
    expect(
      createListSchema.safeParse({ projectId: "p1", name: "" }).success,
    ).toBe(false);
    expect(
      createListSchema.safeParse({ projectId: "p1", name: "x".repeat(61) })
        .success,
    ).toBe(false);
  });

  it("edição e arquivamento exigem listId e versão", () => {
    expect(
      updateListSchema.parse({
        projectId: "p1",
        listId: "l1",
        version: "1",
        name: "A",
      }),
    ).toEqual({ projectId: "p1", listId: "l1", version: 1, name: "A" });
    expect(
      listVersionSchema.parse({ projectId: "p1", listId: "l1", version: "2" }),
    ).toEqual({
      projectId: "p1",
      listId: "l1",
      version: 2,
    });
    expect(
      listVersionSchema.safeParse({ projectId: "p1", listId: "", version: "2" })
        .success,
    ).toBe(false);
  });
});
