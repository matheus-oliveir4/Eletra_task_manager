import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ESTIMATE_MESSAGE,
  archiveTaskSchema,
  assigneeToParam,
  assignSchema,
  blockSchema,
  checklistItemSchema,
  collaboratorSchema,
  convertItemSchema,
  createTaskSchema,
  parseTaskListFilters,
  quickCreateSchema,
  removeChecklistItemSchema,
  reorderChecklistSchema,
  statusChangeSchema,
  toggleChecklistItemSchema,
  updateChecklistItemSchema,
  taskFieldsSchema,
  unblockSchema,
  updateTaskSchema,
} from "@/lib/validation/tasks";

const errorsOf = (result: {
  success: boolean;
  error?: z.ZodError;
}): Record<string, string[] | undefined> =>
  result.error ? z.flattenError(result.error).fieldErrors : {};

const fields = {
  title: "  Trocar disjuntor  ",
  description: "",
  type: "FIX",
  acceptanceCriteria: "  ",
  priority: "HIGH",
  startDate: "",
  dueDate: "",
  estimate: "",
  assigneeId: "",
};

describe("taskFieldsSchema", () => {
  it("apara o título e converte opcionais vazios em null", () => {
    expect(taskFieldsSchema.parse(fields)).toEqual({
      title: "Trocar disjuntor",
      description: null,
      type: "FIX",
      acceptanceCriteria: null,
      priority: "HIGH",
      startDate: null,
      dueDate: null,
      estimate: null,
      assigneeId: null,
    });
  });

  it("usa atividade e prioridade média quando ausentes", () => {
    expect(taskFieldsSchema.parse({ title: "Obra" })).toMatchObject({
      type: "ACTIVITY",
      priority: "MEDIUM",
      assigneeId: null,
    });
  });

  it.each([
    ["", "Informe o título."],
    ["   ", "Informe o título."],
    ["a".repeat(201), "O título deve ter no máximo 200 caracteres."],
  ])("recusa o título %j", (title, message) => {
    expect(
      errorsOf(taskFieldsSchema.safeParse({ ...fields, title })).title,
    ).toEqual([message]);
  });

  it("aceita descrição de 10 000 caracteres e recusa uma a mais", () => {
    expect(
      taskFieldsSchema.safeParse({ ...fields, description: "a".repeat(10_000) })
        .success,
    ).toBe(true);
    expect(
      errorsOf(
        taskFieldsSchema.safeParse({
          ...fields,
          description: "a".repeat(10_001),
        }),
      ).description,
    ).toEqual(["A descrição deve ter no máximo 10.000 caracteres."]);
  });

  it("aceita critérios de 5 000 caracteres e recusa um a mais", () => {
    expect(
      taskFieldsSchema.safeParse({
        ...fields,
        acceptanceCriteria: "a".repeat(5_000),
      }).success,
    ).toBe(true);
    expect(
      errorsOf(
        taskFieldsSchema.safeParse({
          ...fields,
          acceptanceCriteria: "a".repeat(5_001),
        }),
      ).acceptanceCriteria,
    ).toEqual(["Os critérios de aceite devem ter no máximo 5.000 caracteres."]);
  });

  it("recusa tipo e prioridade fora da lista", () => {
    const errors = errorsOf(
      taskFieldsSchema.safeParse({
        ...fields,
        type: "BUG",
        priority: "URGENT",
      }),
    );
    expect(errors.type).toEqual(["Escolha um tipo válido."]);
    expect(errors.priority).toEqual(["Escolha uma prioridade válida."]);
  });

  it("aceita vencimento igual ou posterior ao início", () => {
    expect(
      taskFieldsSchema.parse({
        ...fields,
        startDate: "2026-12-01",
        dueDate: "2026-12-01",
      }),
    ).toMatchObject({ startDate: "2026-12-01", dueDate: "2026-12-01" });
  });

  it("recusa vencimento anterior ao início, no campo do vencimento", () => {
    expect(
      errorsOf(
        taskFieldsSchema.safeParse({
          ...fields,
          startDate: "2026-12-02",
          dueDate: "2026-12-01",
        }),
      ).dueDate,
    ).toEqual(["O vencimento não pode ser anterior ao início."]);
  });

  it("recusa data inexistente", () => {
    expect(
      errorsOf(taskFieldsSchema.safeParse({ ...fields, dueDate: "2026-02-30" }))
        .dueDate,
    ).toEqual(["Informe uma data válida."]);
  });

  it.each([
    ["1,5", 90],
    ["1.5", 90],
    ["0,25", 15],
    ["8", 480],
    ["1,01", 61],
    ["99999", 99_999 * 60],
  ])("converte a estimativa %j em %i minutos", (estimate, minutes) => {
    expect(taskFieldsSchema.parse({ ...fields, estimate }).estimate).toBe(
      minutes,
    );
  });

  it.each(["1,555", "-1", "abc", "1h", "100000"])(
    "recusa a estimativa %j",
    (estimate) => {
      expect(
        errorsOf(taskFieldsSchema.safeParse({ ...fields, estimate })).estimate,
      ).toEqual([ESTIMATE_MESSAGE]);
    },
  );
});

describe("createTaskSchema", () => {
  const base = { ...fields, projectId: "p1", listId: "l1", parentNumber: "" };

  it("cria tarefa principal com lista e sem principal", () => {
    expect(createTaskSchema.parse(base)).toMatchObject({
      projectId: "p1",
      listId: "l1",
      parentNumber: null,
    });
  });

  it("exige a lista quando não há tarefa principal", () => {
    expect(
      errorsOf(createTaskSchema.safeParse({ ...base, listId: "" })).listId,
    ).toEqual(["Escolha uma lista."]);
  });

  it("aceita subtarefa sem lista, com o número da principal", () => {
    expect(
      createTaskSchema.parse({ ...base, listId: "", parentNumber: "42" }),
    ).toMatchObject({ listId: null, parentNumber: 42 });
  });

  it.each(["0", "-3", "1,5", "abc"])(
    "recusa o número de principal %j",
    (parentNumber) => {
      expect(
        errorsOf(createTaskSchema.safeParse({ ...base, parentNumber }))
          .parentNumber,
      ).toEqual(["Tarefa principal inválida."]);
    },
  );

  it("mantém a regra das datas", () => {
    expect(
      errorsOf(
        createTaskSchema.safeParse({
          ...base,
          startDate: "2026-12-02",
          dueDate: "2026-12-01",
        }),
      ).dueDate,
    ).toEqual(["O vencimento não pode ser anterior ao início."]);
  });
});

describe("quickCreateSchema", () => {
  it("aceita projeto, lista e título aparado", () => {
    expect(
      quickCreateSchema.parse({ projectId: "p1", listId: "l1", title: " X " }),
    ).toEqual({ projectId: "p1", listId: "l1", title: "X" });
  });

  it("exige lista e título", () => {
    const errors = errorsOf(
      quickCreateSchema.safeParse({ projectId: "p1", listId: "", title: "" }),
    );
    expect(errors.listId).toEqual(["Escolha uma lista."]);
    expect(errors.title).toEqual(["Informe o título."]);
  });
});

describe("updateTaskSchema", () => {
  const base = { ...fields, taskId: "t1", version: "3", listId: "l1" };

  it("converte a versão e não aceita responsável (atribuir é outra ação)", () => {
    const parsed = updateTaskSchema.parse(base);
    expect(parsed).toMatchObject({ taskId: "t1", version: 3, listId: "l1" });
    expect(parsed).not.toHaveProperty("assigneeId");
  });

  it("aceita lista vazia (subtarefa)", () => {
    expect(updateTaskSchema.parse({ ...base, listId: "" }).listId).toBeNull();
  });

  it("confirmImpact é opcional e só 'true' confirma (D24)", () => {
    expect(updateTaskSchema.parse(base).confirmImpact).toBe(false);
    expect(
      updateTaskSchema.parse({ ...base, confirmImpact: "true" }).confirmImpact,
    ).toBe(true);
    expect(
      updateTaskSchema.parse({ ...base, confirmImpact: "" }).confirmImpact,
    ).toBe(false);
    expect(
      updateTaskSchema.safeParse({ ...base, confirmImpact: "sim" }).success,
    ).toBe(false);
  });

  it.each(["0", "abc", ""])("recusa a versão %j", (version) => {
    expect(updateTaskSchema.safeParse({ ...base, version }).success).toBe(
      false,
    );
  });

  it("mantém a regra das datas", () => {
    expect(
      errorsOf(
        updateTaskSchema.safeParse({
          ...base,
          startDate: "2026-12-02",
          dueDate: "2026-12-01",
        }),
      ).dueDate,
    ).toEqual(["O vencimento não pode ser anterior ao início."]);
  });
});

describe("assignSchema, collaboratorSchema e statusChangeSchema", () => {
  it("atribui ou remove o responsável", () => {
    expect(
      assignSchema.parse({ taskId: "t1", version: "1", assigneeId: "u1" }),
    ).toEqual({ taskId: "t1", version: 1, assigneeId: "u1" });
    expect(
      assignSchema.parse({ taskId: "t1", version: "1", assigneeId: "" })
        .assigneeId,
    ).toBeNull();
  });

  it("exige a pessoa do colaborador", () => {
    expect(
      errorsOf(collaboratorSchema.safeParse({ taskId: "t1", userId: "" }))
        .userId,
    ).toEqual(["Escolha uma pessoa."]);
    expect(collaboratorSchema.parse({ taskId: "t1", userId: "u1" })).toEqual({
      taskId: "t1",
      userId: "u1",
    });
  });

  it("exige o status e a versão", () => {
    expect(
      errorsOf(
        statusChangeSchema.safeParse({
          taskId: "t1",
          version: "1",
          statusId: "",
        }),
      ).statusId,
    ).toEqual(["Escolha um status."]);
    expect(
      statusChangeSchema.safeParse({ taskId: "t1", statusId: "s1" }).success,
    ).toBe(false);
  });
});

describe("bloqueio e arquivamento", () => {
  it("bloquear exige motivo de 1 a 500 caracteres; quem resolve é opcional", () => {
    expect(
      blockSchema.parse({
        taskId: "t1",
        version: "2",
        reason: "  Aguardando peça  ",
        ownerId: "",
      }),
    ).toEqual({
      taskId: "t1",
      version: 2,
      reason: "Aguardando peça",
      ownerId: null,
    });
    expect(
      blockSchema.parse({
        taskId: "t1",
        version: "2",
        reason: "Ok",
        ownerId: "u1",
      }).ownerId,
    ).toBe("u1");
    expect(
      errorsOf(
        blockSchema.safeParse({ taskId: "t1", version: "1", reason: " " }),
      ).reason,
    ).toEqual(["Informe o motivo do bloqueio."]);
    expect(
      errorsOf(
        blockSchema.safeParse({
          taskId: "t1",
          version: "1",
          reason: "a".repeat(501),
        }),
      ).reason,
    ).toEqual(["O motivo deve ter no máximo 500 caracteres."]);
    expect(blockSchema.safeParse({ taskId: "t1", reason: "Ok" }).success).toBe(
      false,
    );
  });

  it("desbloquear aceita observação opcional de até 500 caracteres", () => {
    expect(
      unblockSchema.parse({
        taskId: "t1",
        version: "3",
        note: " Peça chegou ",
      }),
    ).toEqual({ taskId: "t1", version: 3, note: "Peça chegou" });
    expect(
      unblockSchema.parse({ taskId: "t1", version: "3", note: "" }).note,
    ).toBeNull();
    expect(
      errorsOf(
        unblockSchema.safeParse({
          taskId: "t1",
          version: "3",
          note: "a".repeat(501),
        }),
      ).note,
    ).toEqual(["A observação deve ter no máximo 500 caracteres."]);
  });

  it("arquivar e restaurar exigem tarefa e versão", () => {
    expect(archiveTaskSchema.parse({ taskId: "t1", version: "4" })).toEqual({
      taskId: "t1",
      version: 4,
    });
    expect(archiveTaskSchema.safeParse({ taskId: "t1" }).success).toBe(false);
  });
});

describe("validação da checklist", () => {
  it("apara o texto do item e exige de 1 a 500 caracteres", () => {
    expect(
      checklistItemSchema.parse({ taskId: "t1", text: "  Medir isolação  " }),
    ).toEqual({ taskId: "t1", text: "Medir isolação" });
    expect(
      errorsOf(checklistItemSchema.safeParse({ taskId: "t1", text: "   " }))
        .text,
    ).toEqual(["Informe o texto do item."]);
    expect(
      checklistItemSchema.safeParse({ taskId: "t1", text: "a".repeat(500) })
        .success,
    ).toBe(true);
    expect(
      errorsOf(
        checklistItemSchema.safeParse({ taskId: "t1", text: "a".repeat(501) }),
      ).text,
    ).toEqual(["O item deve ter no máximo 500 caracteres."]);
    expect(checklistItemSchema.safeParse({ text: "Ok" }).success).toBe(false);
  });

  it("editar exige item, versão e o mesmo texto válido", () => {
    expect(
      updateChecklistItemSchema.parse({
        itemId: "i1",
        version: "3",
        text: " Novo ",
      }),
    ).toEqual({ itemId: "i1", version: 3, text: "Novo" });
    expect(
      updateChecklistItemSchema.safeParse({ itemId: "i1", text: "Novo" })
        .success,
    ).toBe(false);
    expect(
      errorsOf(
        updateChecklistItemSchema.safeParse({
          itemId: "i1",
          version: "1",
          text: "",
        }),
      ).text,
    ).toEqual(["Informe o texto do item."]);
  });

  it("marcar recebe o novo estado como texto do formulário", () => {
    expect(
      toggleChecklistItemSchema.parse({
        itemId: "i1",
        version: "2",
        done: "true",
      }),
    ).toEqual({ itemId: "i1", version: 2, done: true });
    expect(
      toggleChecklistItemSchema.parse({
        itemId: "i1",
        version: "2",
        done: "false",
      }).done,
    ).toBe(false);
    expect(
      toggleChecklistItemSchema.safeParse({
        itemId: "i1",
        version: "2",
        done: "sim",
      }).success,
    ).toBe(false);
    expect(
      toggleChecklistItemSchema.safeParse({ itemId: "i1", version: "2" })
        .success,
    ).toBe(false);
  });

  it("remover e transformar exigem item e versão", () => {
    for (const schema of [removeChecklistItemSchema, convertItemSchema]) {
      expect(schema.parse({ itemId: "i1", version: "4" })).toEqual({
        itemId: "i1",
        version: 4,
      });
      expect(schema.safeParse({ itemId: "i1" }).success).toBe(false);
      expect(schema.safeParse({ version: "1" }).success).toBe(false);
    }
  });

  it("reordenar exige os mesmos itens da ordem esperada (D10)", () => {
    expect(
      reorderChecklistSchema.parse({
        taskId: "t1",
        expected: "a,b",
        order: "b, a",
      }),
    ).toEqual({ taskId: "t1", expected: ["a", "b"], order: ["b", "a"] });
    for (const order of ["a,c", "a,a", "a", ""])
      expect(
        reorderChecklistSchema.safeParse({
          taskId: "t1",
          expected: "a,b",
          order,
        }).success,
      ).toBe(false);
  });
});

describe("parseTaskListFilters", () => {
  it("usa os padrões quando não há parâmetros", () => {
    expect(parseTaskListFilters({})).toEqual({
      blocked: false,
      waiting: false,
      overdue: false,
      archived: false,
      groupBy: "list",
    });
  });

  it("lê todos os filtros válidos", () => {
    expect(
      parseTaskListFilters({
        q: "  disjuntor ",
        lista: "l1",
        resp: "u1",
        status: "s1",
        prioridade: "HIGH",
        de: "2026-12-01",
        ate: "2026-12-31",
        bloqueadas: "1",
        aguardando: "1",
        atrasadas: "1",
        arquivadas: "1",
        agrupar: "status",
      }),
    ).toEqual({
      q: "disjuntor",
      listId: "l1",
      assignee: "u1",
      statusId: "s1",
      priority: "HIGH",
      dueFrom: "2026-12-01",
      dueTo: "2026-12-31",
      blocked: true,
      waiting: true,
      overdue: true,
      archived: true,
      groupBy: "status",
    });
  });

  it("lê o filtro e o agrupamento por sprint", () => {
    expect(parseTaskListFilters({ sprint: "sp1" }).sprint).toBe("sp1");
    expect(parseTaskListFilters({ sprint: "backlog" }).sprint).toBe("backlog");
    expect(parseTaskListFilters({ sprint: ["a", "b"] }).sprint).toBeUndefined();
    expect(parseTaskListFilters({ sprint: "" }).sprint).toBeUndefined();
    expect(parseTaskListFilters({ agrupar: "sprint" }).groupBy).toBe("sprint");
    expect(
      parseTaskListFilters({ agrupar: "sprint", visao: "quadro" }).groupBy,
    ).toBe("sprint");
  });

  it("traduz 'eu' e 'nenhum' no responsável", () => {
    expect(parseTaskListFilters({ resp: "eu" }).assignee).toBe("me");
    expect(parseTaskListFilters({ resp: "nenhum" }).assignee).toBe("none");
  });

  it("ignora valores inválidos, cada um isoladamente", () => {
    expect(
      parseTaskListFilters({
        q: ["a", "b"],
        lista: "",
        resp: ["u1"],
        prioridade: "URGENT",
        de: "2026-02-30",
        ate: "ontem",
        bloqueadas: "sim",
        aguardando: "true",
        agrupar: "pessoa",
        status: "s1",
      }),
    ).toEqual({
      statusId: "s1",
      blocked: false,
      waiting: false,
      overdue: false,
      archived: false,
      groupBy: "list",
    });
  });

  it("ignora busca vazia ou longa demais", () => {
    expect(parseTaskListFilters({ q: "   " })).not.toHaveProperty("q");
    expect(parseTaskListFilters({ q: "a".repeat(101) })).not.toHaveProperty(
      "q",
    );
  });

  it("etiquetas: uma ou várias (repetidas na URL ou por vírgula), sem repetir, até 30", () => {
    expect(parseTaskListFilters({ etiqueta: "l1" }).labelIds).toEqual(["l1"]);
    expect(
      parseTaskListFilters({ etiqueta: ["l1", "l2,l1", ""] }).labelIds,
    ).toEqual(["l1", "l2"]);
    expect(parseTaskListFilters({ etiqueta: "" })).not.toHaveProperty(
      "labelIds",
    );
    const many = Array.from({ length: 40 }, (_, i) => `l${i}`);
    expect(parseTaskListFilters({ etiqueta: many }).labelIds).toHaveLength(30);
  });

  it("campos: campo.<id> com a opção ou 'true'; inválidos ignorados, até 10", () => {
    expect(
      parseTaskListFilters({
        "campo.f1": "o1",
        "campo.f2": "true",
        "campo.": "o1",
        "campo.f3": "",
        "campo.f4": ["o1", "o2"],
        "campo.f5": "x".repeat(65),
        outro: "o1",
      }).fieldFilters,
    ).toEqual([
      { fieldId: "f1", value: "o1" },
      { fieldId: "f2", value: "true" },
    ]);
    expect(parseTaskListFilters({})).not.toHaveProperty("fieldFilters");
    const many = Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [`campo.f${i}`, "o"]),
    );
    expect(parseTaskListFilters(many).fieldFilters).toHaveLength(10);
  });

  it("visao: só texto minúsculo curto; valor inválido ou lista é ignorado", () => {
    expect(parseTaskListFilters({ visao: "quadro" }).view).toBe("quadro");
    for (const visao of ["Quadro", "q1", "", "a".repeat(21), ["quadro"], 5]) {
      expect(parseTaskListFilters({ visao })).not.toHaveProperty("view");
    }
    expect(parseTaskListFilters({})).not.toHaveProperty("view");
  });

  it("no quadro o agrupamento padrão é status; agrupar=list mantém a lista", () => {
    expect(parseTaskListFilters({}).groupBy).toBe("list");
    expect(parseTaskListFilters({ visao: "quadro" }).groupBy).toBe("status");
    expect(
      parseTaskListFilters({ visao: "quadro", agrupar: "list" }).groupBy,
    ).toBe("list");
    expect(
      parseTaskListFilters({ visao: "lista", agrupar: "status" }).groupBy,
    ).toBe("status");
  });
});

describe("assigneeToParam", () => {
  it("é o inverso do parâmetro resp", () => {
    expect(assigneeToParam("me")).toBe("eu");
    expect(assigneeToParam("none")).toBe("nenhum");
    expect(assigneeToParam("u2")).toBe("u2");
    expect(assigneeToParam(undefined)).toBe("");
  });
});
