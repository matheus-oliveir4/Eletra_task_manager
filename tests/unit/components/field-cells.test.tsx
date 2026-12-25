import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TaskTable } from "@/components/tasks/task-table";
import { taskFieldValueSchema } from "@/lib/validation/task-extras";
import type { ListColumn } from "@/server/tasks/list-columns";
import type { TaskGroup, TaskRow } from "@/server/tasks/queries";
import { chooseOption } from "../../support/choose";

const actions = vi.hoisted(() => ({
  setTaskFieldValueAction: vi.fn(),
  changeTaskStatusAction: vi.fn(),
  assignTaskAction: vi.fn(),
  changeTaskPriorityAction: vi.fn(),
  changeTaskDueDateAction: vi.fn(),
  setTaskLabelsAction: vi.fn(),
  quickCreateTaskAction: vi.fn(),
  batchUpdateAction: vi.fn(),
}));
vi.mock("@/server/tasks/actions", () => actions);
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const todo = {
  id: "s1",
  name: "A fazer",
  color: "NEUTRAL" as const,
  category: "NOT_STARTED" as const,
};

const option = (id: string, label: string, archived = false) => ({
  id,
  label,
  archived,
});
const columns: ListColumn[] = [
  { id: "fN", name: "Horas", type: "NUMBER", options: [] },
  { id: "fT", name: "Nota", type: "TEXT", options: [] },
  { id: "fD", name: "Prazo interno", type: "DATE", options: [] },
  {
    id: "fS",
    name: "Fase",
    type: "SINGLE_SELECT",
    options: [
      option("o1", "Projeto"),
      option("o2", "Obra"),
      option("o3", "Antiga", true),
    ],
  },
  {
    id: "fM",
    name: "Tags",
    type: "MULTI_SELECT",
    options: [option("m1", "Elétrica"), option("m2", "Civil")],
  },
  { id: "fC", name: "Aprovado", type: "CHECKBOX", options: [] },
];

function row(extra: Partial<TaskRow> = {}): TaskRow {
  return {
    id: "t1",
    number: 12,
    title: "Trocar disjuntor",
    depth: 0,
    version: 4,
    status: todo,
    priority: "HIGH",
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
    can: { progress: true, update: true, labels: true, fields: true },
    sprint: null,
    subtasks: [],
    ...extra,
  };
}

const filled = (extra: Partial<TaskRow> = {}) =>
  row({
    values: {
      fN: { numberValue: "1250.75" },
      fT: { textValue: "Revisar o painel" },
      fD: { dateValue: "2026-12-24" },
      fS: { optionIds: ["o1"] },
      fM: { optionIds: ["m1", "m2"] },
      fC: { booleanValue: true },
    },
    ...extra,
  });

const groupsOf = (...rows: TaskRow[]): TaskGroup[] => [
  { key: "l1", label: "Geral", rows },
];

function renderTable(
  rows: TaskRow[],
  props: Partial<Parameters<typeof TaskTable>[0]> = {},
) {
  return render(
    <TaskTable
      projectId="p1"
      groups={groupsOf(...rows)}
      filtered={false}
      archived={false}
      canCreate
      groupBy="list"
      lists={[{ id: "l1", name: "Geral" }]}
      statuses={[todo]}
      columns={columns}
      sums={{ l1: { fN: "1250.75" } }}
      {...props}
    />,
  );
}

const tableOf = () => screen.getByRole("table");
const sent = () =>
  Object.fromEntries(
    actions.setTaskFieldValueAction.mock.calls[0][1] as FormData,
  );
/** A gravação termina depois do aviso: a próxima edição da mesma célula espera ela perder o `aria-busy`. */
const settled = (name: RegExp) =>
  vi.waitFor(() =>
    expect(screen.getByRole("combobox", { name })).not.toHaveAttribute(
      "aria-busy",
    ),
  );
const saved = () =>
  actions.setTaskFieldValueAction.mockResolvedValue({
    status: "success",
    message: "Campo salvo.",
  });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("colunas de campos", () => {
  it("cada campo ativo é uma coluna depois de Conclusão, na ordem recebida, com o nome do campo", () => {
    renderTable([filled()]);
    const names = within(tableOf())
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    expect(names).toEqual([
      "Tarefa",
      "Status",
      "Responsável",
      "Prioridade",
      "Vencimento",
      "Conclusão",
      "Horas",
      "Nota",
      "Prazo interno",
      "Fase",
      "Tags",
      "Aprovado",
    ]);
  });

  it("mostra os valores no formato da tela e '—' onde não há", () => {
    renderTable([
      filled(),
      row({ id: "t2", number: 13, title: "Medir", values: {} }),
    ]);
    const first = within(tableOf()).getByRole("row", { name: /Trocar/ });
    expect(first).toHaveTextContent("1.250,75");
    expect(first).toHaveTextContent("Revisar o painel");
    expect(first).toHaveTextContent("24/12/2026");
    expect(first).toHaveTextContent("Projeto");
    expect(first).toHaveTextContent("Elétrica");
    expect(first).toHaveTextContent("Civil");
    const empty = within(tableOf()).getByRole("row", { name: /Medir/ });
    expect(
      screen.getByRole("button", { name: "Horas de T-13: sem valor" }),
    ).toHaveTextContent("—");
    expect(empty).not.toHaveTextContent("Revisar");
  });

  it("sem permissão de campos o valor aparece sem controle", () => {
    renderTable([
      filled({
        can: { progress: true, update: true, labels: true, fields: false },
      }),
    ]);
    expect(screen.queryByRole("button", { name: /^Horas de T-12/ })).toBeNull();
    expect(screen.queryByRole("combobox", { name: /^Fase de/ })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /^Aprovado/ })).toBeNull();
    expect(tableOf()).toHaveTextContent("1.250,75");
    expect(tableOf()).toHaveTextContent("Sim");
  });

  it("texto longo: o nome acessível da célula é curto e o texto inteiro fica no title", () => {
    const long = `${"Linha um ".repeat(20)}
fim`;
    renderTable([filled({ values: { fT: { textValue: long } } })]);
    const button = screen.getByRole("button", { name: /^Nota de T-12: / });
    const name = button.getAttribute("aria-label") ?? "";
    expect(name.length).toBeLessThan(100);
    expect(name.endsWith("…")).toBe(true);
    expect(button.querySelector("[title]")).toHaveAttribute("title", long);
  });

  it("sem colunas a tabela continua como era", () => {
    renderTable([row()], { columns: [], sums: { l1: {} } });
    expect(
      within(tableOf())
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual([
      "Tarefa",
      "Status",
      "Responsável",
      "Prioridade",
      "Vencimento",
      "Conclusão",
    ]);
  });

  it("opção arquivada já escolhida aparece; a escolha nova não a oferece", async () => {
    renderTable([filled({ values: { fS: { optionIds: ["o3"] } } })]);
    const trigger = screen.getByRole("combobox", {
      name: "Fase de T-12: Antiga",
    });
    expect(trigger).toHaveTextContent("Antiga");
    await userEvent.click(trigger);
    const names = (await screen.findAllByRole("option")).map(
      (item) => item.textContent,
    );
    expect(names).toEqual(["Sem valor", "Projeto", "Obra", "Antiga"]);
    await userEvent.keyboard("{Escape}");

    renderTable([filled({ id: "t2", number: 13 })]);
    await userEvent.click(
      screen.getByRole("combobox", { name: "Fase de T-13: Projeto" }),
    );
    expect(
      (await screen.findAllByRole("option")).map((item) => item.textContent),
    ).toEqual(["Sem valor", "Projeto", "Obra"]);
  });
});

describe("somas e criação no rodapé do grupo", () => {
  it("a soma de cada coluna de número fica no rodapé da tabela, no formato brasileiro", () => {
    renderTable([filled()], { sums: { l1: { fN: "15.75" } } });
    const footer = within(tableOf()).getAllByRole("row").at(-1) as HTMLElement;
    expect(footer).toHaveTextContent("Soma de Horas: Σ 15,75");
  });

  it("D3: por lista, 'Nova tarefa' é a primeira célula da mesma linha das somas", () => {
    renderTable([filled()]);
    const footer = within(tableOf()).getAllByRole("row").at(-1) as HTMLElement;
    expect(
      within(footer).getByRole("textbox", { name: "Nova tarefa em Geral" }),
    ).toBeInTheDocument();
    expect(footer).toHaveTextContent("Σ 1.250,75");
  });

  it("por status não há criação na tabela, mas as somas continuam", () => {
    renderTable([filled()], { groupBy: "status" });
    expect(
      within(tableOf()).queryByRole("textbox", { name: /^Nova tarefa em/ }),
    ).toBeNull();
    expect(tableOf()).toHaveTextContent("Σ 1.250,75");
  });

  it("sem coluna de número e sem criação, a tabela não tem rodapé", () => {
    renderTable([row()], {
      groupBy: "status",
      columns: columns.filter((column) => column.type !== "NUMBER"),
      sums: { l1: {} },
    });
    expect(within(tableOf()).getAllByRole("row")).toHaveLength(2);
  });

  it("no celular a criação continua abaixo dos cartões, sem repetir o id do campo da tabela", () => {
    renderTable([filled()]);
    const fields = screen.getAllByRole("textbox", {
      name: "Nova tarefa em Geral",
    });
    expect(fields).toHaveLength(2);
    expect(new Set(fields.map((field) => field.id)).size).toBe(2);
  });
});

describe("edição de campos na célula", () => {
  it("número: Enter grava o texto digitado com a versão da linha; Esc não grava", async () => {
    saved();
    renderTable([filled()]);
    await userEvent.click(
      screen.getByRole("button", { name: "Horas de T-12: 1.250,75" }),
    );
    const input = screen.getByLabelText("Horas de T-12");
    expect(input).toHaveValue("1250,75");
    expect(input).toHaveFocus();
    await userEvent.clear(input);
    await userEvent.type(input, "7,5{Enter}");
    expect(taskFieldValueSchema.parse(sent())).toEqual({
      taskId: "t1",
      version: 4,
      fieldId: "fN",
      value: "7,5",
    });
    expect(actions.setTaskFieldValueAction).toHaveBeenCalledTimes(1);
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Campo salvo."),
    );

    vi.clearAllMocks();
    await userEvent.click(
      screen.getByRole("button", { name: /^Horas de T-12/ }),
    );
    await userEvent.type(screen.getByLabelText("Horas de T-12"), "9{Escape}");
    expect(actions.setTaskFieldValueAction).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /^Horas de T-12/ }),
    ).toHaveFocus();
  });

  it("número: sem mudança não grava; apagar grava vazio", async () => {
    saved();
    renderTable([filled()]);
    await userEvent.click(
      screen.getByRole("button", { name: /^Horas de T-12/ }),
    );
    await userEvent.keyboard("{Enter}");
    expect(actions.setTaskFieldValueAction).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: /^Horas de T-12/ }),
    );
    await userEvent.clear(screen.getByLabelText("Horas de T-12"));
    await userEvent.keyboard("{Enter}");
    expect(sent().value).toBe("");
  });

  it("recusa do servidor avisa e o valor volta; conflito recarrega a lista", async () => {
    actions.setTaskFieldValueAction.mockResolvedValue({
      status: "error",
      message: "Informe um número com até 14 dígitos inteiros e 4 decimais.",
      conflict: { version: 5 },
    });
    renderTable([filled()]);
    await userEvent.click(
      screen.getByRole("button", { name: /^Horas de T-12/ }),
    );
    const input = screen.getByLabelText("Horas de T-12");
    await userEvent.clear(input);
    await userEvent.type(input, "abc{Enter}");
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(refresh).toHaveBeenCalled();
    expect(
      await screen.findByRole("button", { name: "Horas de T-12: 1.250,75" }),
    ).toBeInTheDocument();
  });

  it("texto: abre num popover com várias linhas; Enter grava, Shift+Enter quebra a linha, Esc cancela", async () => {
    saved();
    renderTable([filled()]);
    await userEvent.click(
      screen.getByRole("button", { name: "Nota de T-12: Revisar o painel" }),
    );
    const area = await screen.findByRole("textbox", { name: "Nota de T-12" });
    expect(area).toHaveValue("Revisar o painel");
    await userEvent.clear(area);
    await userEvent.type(area, "Linha 1{Shift>}{Enter}{/Shift}Linha 2{Enter}");
    expect(taskFieldValueSchema.parse(sent())).toEqual({
      taskId: "t1",
      version: 4,
      fieldId: "fT",
      value: "Linha 1\nLinha 2",
    });
    await vi.waitFor(() =>
      expect(
        screen.queryByRole("textbox", { name: "Nota de T-12" }),
      ).toBeNull(),
    );

    vi.clearAllMocks();
    await userEvent.click(
      screen.getByRole("button", { name: /^Nota de T-12/ }),
    );
    await userEvent.type(
      await screen.findByRole("textbox", { name: "Nota de T-12" }),
      " mais{Escape}",
    );
    expect(actions.setTaskFieldValueAction).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /^Nota de T-12/ })).toHaveFocus();
  });

  it("texto: sair do campo grava o rascunho", async () => {
    saved();
    renderTable([filled()]);
    await userEvent.click(
      screen.getByRole("button", { name: /^Nota de T-12/ }),
    );
    const area = await screen.findByRole("textbox", { name: "Nota de T-12" });
    await userEvent.type(area, " e mais");
    await userEvent.click(document.body);
    await vi.waitFor(() =>
      expect(sent().value).toBe("Revisar o painel e mais"),
    );
  });

  it("data: Enter grava o dia; Esc volta", async () => {
    saved();
    renderTable([filled()]);
    await userEvent.click(
      screen.getByRole("button", { name: "Prazo interno de T-12: 24/12/2026" }),
    );
    const input = screen.getByLabelText("Prazo interno de T-12");
    expect(input).toHaveValue("2026-12-24");
    fireEvent.change(input, { target: { value: "2026-12-30" } });
    await userEvent.keyboard("{Enter}");
    expect(taskFieldValueSchema.parse(sent())).toMatchObject({
      fieldId: "fD",
      value: "2026-12-30",
    });
  });

  it("seleção única: escolher grava o id; 'Sem valor' grava vazio; a mesma opção não grava", async () => {
    saved();
    renderTable([filled()]);
    await chooseOption(
      userEvent,
      screen.getByRole("combobox", { name: "Fase de T-12: Projeto" }),
      "Obra",
    );
    expect(taskFieldValueSchema.parse(sent())).toEqual({
      taskId: "t1",
      version: 4,
      fieldId: "fS",
      value: "o2",
    });
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled());
    await settled(/^Fase de T-12/);

    vi.clearAllMocks();
    await chooseOption(
      userEvent,
      screen.getByRole("combobox", { name: /^Fase de T-12/ }),
      "Sem valor",
    );
    expect(sent().value).toBe("");
    await settled(/^Fase de T-12/);

    vi.clearAllMocks();
    await chooseOption(
      userEvent,
      screen.getByRole("combobox", { name: /^Fase de T-12/ }),
      "Projeto",
    );
    expect(actions.setTaskFieldValueAction).not.toHaveBeenCalled();
  });

  it("seleção múltipla: marcar e 'Aplicar' grava os ids na ordem das opções; Cancelar não grava", async () => {
    saved();
    renderTable([filled({ values: { fM: { optionIds: ["m2"] } } })]);
    await userEvent.click(
      screen.getByRole("button", { name: "Tags de T-12: Civil" }),
    );
    const form = await screen.findByRole("form", { name: "Tags de T-12" });
    await userEvent.click(
      within(form).getByRole("checkbox", { name: "Elétrica" }),
    );
    await userEvent.click(
      within(form).getByRole("button", { name: "Aplicar" }),
    );
    expect(taskFieldValueSchema.parse(sent())).toEqual({
      taskId: "t1",
      version: 4,
      fieldId: "fM",
      value: "m1,m2",
    });

    vi.clearAllMocks();
    await userEvent.click(
      screen.getByRole("button", { name: /^Tags de T-12/ }),
    );
    const again = await screen.findByRole("form", { name: "Tags de T-12" });
    await userEvent.click(
      within(again).getByRole("checkbox", { name: "Civil" }),
    );
    await userEvent.click(
      within(again).getByRole("button", { name: "Cancelar" }),
    );
    expect(actions.setTaskFieldValueAction).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /^Tags de T-12/ })).toHaveFocus();
  });

  it("seleção múltipla: Aplicar sem mudança não grava", async () => {
    saved();
    renderTable([filled()]);
    await userEvent.click(
      screen.getByRole("button", { name: /^Tags de T-12/ }),
    );
    await userEvent.click(
      within(
        await screen.findByRole("form", { name: "Tags de T-12" }),
      ).getByRole("button", { name: "Aplicar" }),
    );
    expect(actions.setTaskFieldValueAction).not.toHaveBeenCalled();
  });

  it("caixa de seleção: marcar e desmarcar gravam 'true' e 'false' direto na célula", async () => {
    saved();
    renderTable([filled({ values: {} })]);
    const box = screen.getByRole("checkbox", { name: "Aprovado de T-12: Não" });
    await userEvent.click(box);
    expect(taskFieldValueSchema.parse(sent())).toEqual({
      taskId: "t1",
      version: 4,
      fieldId: "fC",
      value: "true",
    });
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it("caixa de seleção marcada desmarca com Espaço", async () => {
    saved();
    renderTable([filled()]);
    const box = screen.getByRole("checkbox", { name: "Aprovado de T-12: Sim" });
    box.focus();
    await userEvent.keyboard(" ");
    expect(sent().value).toBe("false");
  });

  it("enquanto um campo da tarefa grava, os outros campos dela esperam; os de outra tarefa, não (R6)", async () => {
    let finish: (value: unknown) => void = () => {};
    actions.setTaskFieldValueAction.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderTable([filled(), filled({ id: "t2", number: 13, title: "Medir" })]);
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Aprovado de T-12: Sim" }),
    );
    await vi.waitFor(() =>
      expect(
        screen.getByRole("button", { name: /^Horas de T-12/ }),
      ).toHaveAttribute("aria-disabled", "true"),
    );
    await userEvent.click(
      screen.getByRole("button", { name: /^Horas de T-12/ }),
    );
    expect(screen.queryByLabelText("Horas de T-12")).toBeNull();
    expect(
      screen.getByRole("button", { name: /^Horas de T-13/ }),
    ).not.toHaveAttribute("aria-disabled");
    finish({ status: "success", message: "Campo salvo." });
    await vi.waitFor(() =>
      expect(
        screen.getByRole("button", { name: /^Horas de T-12/ }),
      ).not.toHaveAttribute("aria-disabled"),
    );
  });
});
