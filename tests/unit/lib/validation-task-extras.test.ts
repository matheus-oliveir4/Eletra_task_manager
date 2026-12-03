import { describe, expect, it } from "vitest";
import {
  copyFieldsSchema,
  fieldOptionSchema,
  fieldSchema,
  labelSchema,
  labelVersionSchema,
  optionVersionSchema,
  reorderLabelsSchema,
  reorderOptionsSchema,
  setFieldActiveSchema,
  taskFieldValueSchema,
  taskLabelsSchema,
  updateFieldSchema,
  updateLabelSchema,
  updateOptionSchema,
  addDependencySchema,
  removeDependencySchema,
  batchSchema,
  duplicateTaskSchema,
  MAX_BATCH,
} from "@/lib/validation/task-extras";

const errorPaths = (result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[] }[] };
}) => result.error?.issues.map((issue) => String(issue.path[0])) ?? [];

const messages = (result: {
  success: boolean;
  error?: { issues: { message: string }[] };
}) => result.error?.issues.map((issue) => issue.message) ?? [];

describe("etiquetas", () => {
  const base = { projectId: "p1", name: "  Urgente ", color: "DANGER" };

  it("apara o nome e aceita a paleta dos status", () => {
    expect(labelSchema.parse(base)).toEqual({
      projectId: "p1",
      name: "Urgente",
      color: "DANGER",
    });
  });

  it("recusa nome vazio, com 41 caracteres e cor fora da paleta", () => {
    expect(errorPaths(labelSchema.safeParse({ ...base, name: " " }))).toEqual([
      "name",
    ]);
    expect(
      errorPaths(labelSchema.safeParse({ ...base, name: "x".repeat(41) })),
    ).toEqual(["name"]);
    expect(
      labelSchema.safeParse({ ...base, name: "x".repeat(40) }).success,
    ).toBe(true);
    expect(
      errorPaths(labelSchema.safeParse({ ...base, color: "PINK" })),
    ).toEqual(["color"]);
  });

  it("edição exige labelId e versão", () => {
    expect(
      updateLabelSchema.parse({ ...base, labelId: "l1", version: "3" }),
    ).toMatchObject({ labelId: "l1", version: 3 });
    expect(
      errorPaths(updateLabelSchema.safeParse({ ...base, labelId: "l1" })),
    ).toEqual(["version"]);
    expect(
      errorPaths(
        labelVersionSchema.safeParse({
          projectId: "p1",
          labelId: "",
          version: 1,
        }),
      ),
    ).toEqual(["labelId"]);
  });

  it("reordenar exige os mesmos ids", () => {
    expect(
      reorderLabelsSchema.safeParse({
        projectId: "p1",
        expected: "a,b",
        order: "b,a",
      }).success,
    ).toBe(true);
    expect(
      errorPaths(
        reorderLabelsSchema.safeParse({
          projectId: "p1",
          expected: "a,b",
          order: "b,c",
        }),
      ),
    ).toEqual(["order"]);
  });
});

describe("campos", () => {
  const base = { projectId: "p1", name: " Cliente ", type: "TEXT" };

  it("apara o nome; campo sem opções não precisa do campo options", () => {
    expect(fieldSchema.parse(base)).toEqual({
      projectId: "p1",
      name: "Cliente",
      type: "TEXT",
      options: [],
    });
  });

  it("recusa nome vazio, com 61 caracteres e tipo desconhecido", () => {
    expect(errorPaths(fieldSchema.safeParse({ ...base, name: "" }))).toEqual([
      "name",
    ]);
    expect(
      errorPaths(fieldSchema.safeParse({ ...base, name: "x".repeat(61) })),
    ).toEqual(["name"]);
    expect(
      errorPaths(fieldSchema.safeParse({ ...base, type: "MONEY" })),
    ).toEqual(["type"]);
  });

  it("opções vêm uma por linha, aparadas e sem linhas vazias", () => {
    expect(
      fieldSchema.parse({
        ...base,
        type: "SINGLE_SELECT",
        options: " Alta \r\n\n Baixa\n",
      }).options,
    ).toEqual(["Alta", "Baixa"]);
    expect(
      fieldSchema.parse({ ...base, type: "MULTI_SELECT", options: "" }).options,
    ).toEqual([]);
  });

  it("recusa opção repetida sem diferenciar maiúsculas, longa e acima de 100", () => {
    const select = { ...base, type: "MULTI_SELECT" };
    expect(
      messages(fieldSchema.safeParse({ ...select, options: "Alta\nALTA" })),
    ).toEqual(["A opção “ALTA” está repetida."]);
    expect(
      errorPaths(fieldSchema.safeParse({ ...select, options: "x".repeat(61) })),
    ).toEqual(["options"]);
    const many = Array.from({ length: 101 }, (_, i) => `O${i}`).join("\n");
    expect(
      errorPaths(fieldSchema.safeParse({ ...select, options: many })),
    ).toEqual(["options"]);
    expect(
      fieldSchema.safeParse({
        ...select,
        options: Array.from({ length: 100 }, (_, i) => `O${i}`).join("\n"),
      }).success,
    ).toBe(true);
  });

  it("recusa opções em campo que não é de seleção", () => {
    expect(
      messages(
        fieldSchema.safeParse({ ...base, type: "NUMBER", options: "A" }),
      ),
    ).toEqual(["Só campos de seleção têm opções."]);
  });

  it("editar nome, ativar e desativar exigem fieldId e versão", () => {
    expect(
      updateFieldSchema.parse({
        projectId: "p1",
        fieldId: "f1",
        version: "2",
        name: " Novo ",
      }),
    ).toEqual({ projectId: "p1", fieldId: "f1", version: 2, name: "Novo" });
    expect(
      setFieldActiveSchema.parse({
        projectId: "p1",
        fieldId: "f1",
        version: "1",
        active: "false",
      }),
    ).toEqual({ projectId: "p1", fieldId: "f1", version: 1, active: false });
    expect(
      errorPaths(
        setFieldActiveSchema.safeParse({
          projectId: "p1",
          fieldId: "f1",
          version: "1",
          active: "talvez",
        }),
      ),
    ).toEqual(["active"]);
  });
});

describe("opções de campo", () => {
  const base = { projectId: "p1", fieldId: "f1" };

  it("nova opção com rótulo de 1 a 60", () => {
    expect(fieldOptionSchema.parse({ ...base, label: " Média " })).toEqual({
      ...base,
      label: "Média",
    });
    expect(
      errorPaths(fieldOptionSchema.safeParse({ ...base, label: " " })),
    ).toEqual(["label"]);
    expect(
      errorPaths(
        fieldOptionSchema.safeParse({ ...base, label: "x".repeat(61) }),
      ),
    ).toEqual(["label"]);
  });

  it("editar, arquivar e restaurar exigem optionId e versão", () => {
    expect(
      updateOptionSchema.parse({
        ...base,
        optionId: "o1",
        version: "4",
        label: "Alta",
      }),
    ).toEqual({ ...base, optionId: "o1", version: 4, label: "Alta" });
    expect(
      errorPaths(optionVersionSchema.safeParse({ ...base, optionId: "o1" })),
    ).toEqual(["version"]);
  });

  it("reordenar opções exige os mesmos ids", () => {
    expect(
      reorderOptionsSchema.safeParse({
        ...base,
        expected: "a,b",
        order: "a,a",
      }).success,
    ).toBe(false);
    expect(
      reorderOptionsSchema.parse({ ...base, expected: "a,b", order: "b,a" }),
    ).toEqual({ ...base, expected: ["a", "b"], order: ["b", "a"] });
  });
});

describe("copiar campos", () => {
  it("aceita de 1 a 50 campos", () => {
    expect(
      copyFieldsSchema.parse({
        projectId: "p1",
        sourceProjectId: "p2",
        fieldIds: "f1, f2",
      }),
    ).toEqual({
      projectId: "p1",
      sourceProjectId: "p2",
      fieldIds: ["f1", "f2"],
    });
    expect(
      errorPaths(
        copyFieldsSchema.safeParse({
          projectId: "p1",
          sourceProjectId: "p2",
          fieldIds: "",
        }),
      ),
    ).toEqual(["fieldIds"]);
    const many = Array.from({ length: 51 }, (_, i) => `f${i}`).join(",");
    expect(
      errorPaths(
        copyFieldsSchema.safeParse({
          projectId: "p1",
          sourceProjectId: "p2",
          fieldIds: many,
        }),
      ),
    ).toEqual(["fieldIds"]);
  });

  it("recusa copiar do próprio projeto", () => {
    expect(
      errorPaths(
        copyFieldsSchema.safeParse({
          projectId: "p1",
          sourceProjectId: "p1",
          fieldIds: "f1",
        }),
      ),
    ).toEqual(["sourceProjectId"]);
  });
});

describe("etiquetas e valores da tarefa", () => {
  it("etiquetas: de 0 a 30, sem repetir", () => {
    expect(
      taskLabelsSchema.parse({ taskId: "t1", version: "2", labelIds: "" }),
    ).toEqual({ taskId: "t1", version: 2, labelIds: [] });
    expect(
      taskLabelsSchema.parse({ taskId: "t1", version: "2", labelIds: "a, b" }),
    ).toEqual({ taskId: "t1", version: 2, labelIds: ["a", "b"] });
    expect(
      errorPaths(
        taskLabelsSchema.safeParse({
          taskId: "t1",
          version: 2,
          labelIds: "a,a",
        }),
      ),
    ).toEqual(["labelIds"]);
    const many = Array.from({ length: 31 }, (_, i) => `l${i}`).join(",");
    expect(
      errorPaths(
        taskLabelsSchema.safeParse({
          taskId: "t1",
          version: 2,
          labelIds: many,
        }),
      ),
    ).toEqual(["labelIds"]);
  });

  it("valor: texto bruto (o tipo é validado no serviço); ausente vira vazio", () => {
    expect(
      taskFieldValueSchema.parse({ taskId: "t1", version: "1", fieldId: "f1" }),
    ).toEqual({ taskId: "t1", version: 1, fieldId: "f1", value: "" });
    expect(
      errorPaths(
        taskFieldValueSchema.safeParse({
          taskId: "t1",
          version: 1,
          fieldId: "f1",
          value: "x".repeat(2001),
        }),
      ),
    ).toEqual(["value"]);
  });
});

describe("dependências (D20)", () => {
  const base = {
    taskId: "t1",
    otherTaskId: "t2",
    kind: "BLOCKS",
    direction: "waits",
    effect: "BLOCK_START",
  };

  it("aceita BLOCKS com efeito e direção", () => {
    expect(addDependencySchema.parse(base)).toEqual(base);
    expect(
      addDependencySchema.parse({ ...base, direction: "releases" }).direction,
    ).toBe("releases");
  });

  it("RELATED não tem efeito nem direção", () => {
    expect(
      addDependencySchema.parse({ ...base, kind: "RELATED", effect: "" }),
    ).toEqual({ ...base, kind: "RELATED", direction: "waits", effect: null });
    expect(
      addDependencySchema.parse({
        ...base,
        kind: "RELATED",
        direction: "releases",
      }),
    ).toMatchObject({ direction: "waits", effect: null });
  });

  it("BLOCKS sem efeito é recusado no campo do efeito", () => {
    const result = addDependencySchema.safeParse({ ...base, effect: "" });
    expect(errorPaths(result)).toEqual(["effect"]);
    expect(messages(result)).toEqual(["Escolha o efeito."]);
  });

  it("recusa a própria tarefa, tarefa vazia, tipo, efeito e direção inválidos", () => {
    expect(
      errorPaths(addDependencySchema.safeParse({ ...base, otherTaskId: "t1" })),
    ).toEqual(["otherTaskId"]);
    expect(
      messages(addDependencySchema.safeParse({ ...base, otherTaskId: "" })),
    ).toEqual(["Escolha a tarefa."]);
    for (const [key, value] of [
      ["kind", "DEPENDS"],
      ["effect", "STOP"],
      ["direction", "both"],
    ])
      expect(
        errorPaths(addDependencySchema.safeParse({ ...base, [key]: value })),
      ).toEqual([key]);
  });

  it("remover pede a dependência, a tarefa da página e a versão", () => {
    expect(
      removeDependencySchema.parse({
        taskId: "t1",
        dependencyId: "d1",
        version: "2",
      }),
    ).toEqual({ taskId: "t1", dependencyId: "d1", version: 2 });
    expect(
      removeDependencySchema.safeParse({ taskId: "t1", dependencyId: "d1" })
        .success,
    ).toBe(false);
  });
});

describe("duplicar (D30)", () => {
  it("caixa de subtarefas: marcada, desmarcada e valor inválido", () => {
    expect(duplicateTaskSchema.parse({ taskId: "t1" })).toEqual({
      taskId: "t1",
      includeSubtasks: false,
    });
    expect(
      duplicateTaskSchema.parse({ taskId: "t1", includeSubtasks: "on" }),
    ).toEqual({ taskId: "t1", includeSubtasks: true });
    expect(
      errorPaths(
        duplicateTaskSchema.safeParse({ taskId: "t1", includeSubtasks: "x" }),
      ),
    ).toEqual(["includeSubtasks"]);
    expect(errorPaths(duplicateTaskSchema.safeParse({}))).toEqual(["taskId"]);
  });
});

describe("lote (D31)", () => {
  const base = { projectId: "p1", items: "t1:2,t2:5" };

  it("lê as tarefas com a versão vista e cada ação com o seu valor", () => {
    expect(batchSchema.parse({ ...base, action: "archive" })).toEqual({
      projectId: "p1",
      items: [
        { taskId: "t1", version: 2 },
        { taskId: "t2", version: 5 },
      ],
      action: "archive",
    });
    expect(
      batchSchema.parse({ ...base, action: "status", statusId: "s1" }),
    ).toMatchObject({ statusId: "s1" });
    expect(
      batchSchema.parse({ ...base, action: "assignee", assigneeId: "" }),
    ).toMatchObject({ assigneeId: null });
    expect(
      batchSchema.parse({ ...base, action: "priority", priority: "HIGH" }),
    ).toMatchObject({ priority: "HIGH" });
    expect(
      batchSchema.parse({ ...base, action: "list", listId: "l1" }),
    ).toMatchObject({ listId: "l1" });
    expect(
      batchSchema.parse({ ...base, action: "addLabels", labelIds: "a, b" }),
    ).toMatchObject({ labelIds: ["a", "b"] });
    expect(
      batchSchema.parse({ ...base, action: "removeLabels", labelIds: "a" }),
    ).toMatchObject({ labelIds: ["a"] });
  });

  it("recusa seleção vazia, repetida, acima do limite ou malformada", () => {
    const parse = (items: string) =>
      batchSchema.safeParse({ ...base, items, action: "archive" });
    expect(messages(parse(""))).toEqual(["Selecione ao menos uma tarefa."]);
    expect(messages(parse("t1:1,t1:2"))).toEqual(["Há tarefas repetidas."]);
    const many = Array.from({ length: MAX_BATCH + 1 }, (_, i) => `t${i}:1`);
    expect(messages(parse(many.join(",")))).toEqual([
      `Selecione no máximo ${MAX_BATCH} tarefas.`,
    ]);
    expect(MAX_BATCH).toBe(100);
    expect(parse(many.slice(0, MAX_BATCH).join(",")).success).toBe(true);
    for (const bad of ["t1", "t1:0", "t1:x", ":3", "t1:2:3"])
      expect(errorPaths(parse(bad))).toEqual(["items"]);
  });

  it("recusa ação desconhecida e ação sem o valor", () => {
    expect(
      errorPaths(batchSchema.safeParse({ ...base, action: "delete" })),
    ).toEqual(["action"]);
    expect(errorPaths(batchSchema.safeParse({ ...base }))).toEqual(["action"]);
    for (const [action, key] of [
      ["status", "statusId"],
      ["priority", "priority"],
      ["list", "listId"],
      ["addLabels", "labelIds"],
      ["removeLabels", "labelIds"],
    ])
      expect(errorPaths(batchSchema.safeParse({ ...base, action }))).toEqual([
        key,
      ]);
    expect(
      errorPaths(
        batchSchema.safeParse({ ...base, action: "priority", priority: "MAX" }),
      ),
    ).toEqual(["priority"]);
  });
});
