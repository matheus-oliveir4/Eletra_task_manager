import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BatchSelection } from "@/components/tasks/batch-selection";
import { TaskTable } from "@/components/tasks/task-table";
import { batchSchema } from "@/lib/validation/task-extras";
import type { TaskGroup, TaskRow } from "@/server/tasks/queries";
import { chooseOption } from "../../support/choose";

const actions = vi.hoisted(() => ({ batchUpdateAction: vi.fn() }));
vi.mock("@/server/tasks/actions", () => ({
  quickCreateTaskAction: vi.fn(),
  batchUpdateAction: (prev: unknown, data: FormData) =>
    actions.batchUpdateAction(prev, data),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  unstable_rethrow: () => {},
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const todo = {
  id: "s1",
  name: "A fazer",
  color: "NEUTRAL" as const,
  category: "NOT_STARTED" as const,
};
const doing = { ...todo, id: "s2", name: "Em andamento" };

function row(extra: Partial<TaskRow> = {}): TaskRow {
  return {
    id: "t1",
    number: 12,
    title: "Trocar disjuntor",
    depth: 0,
    version: 3,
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
    can: { progress: false, update: false, labels: false, fields: false },
    sprint: null,
    subtasks: [],
    ...extra,
  };
}

const groups: TaskGroup[] = [
  {
    key: "l1",
    label: "Geral",
    rows: [
      row(),
      row({
        id: "t2",
        number: 13,
        title: "Medir isolação",
        version: 5,
        subtasks: [
          row({
            id: "t3",
            number: 14,
            title: "Fotografar",
            depth: 1,
            version: 1,
          }),
        ],
      }),
    ],
  },
  {
    key: "l2",
    label: "Obra",
    rows: [row({ id: "t4", number: 15, title: "Cabos" })],
  },
];

const options = {
  statuses: [todo, doing],
  lists: [
    { id: "l1", name: "Geral" },
    { id: "l2", name: "Obra" },
  ],
  members: [{ id: "u2", name: "Ana" }],
  labels: [{ id: "e1", name: "Urgente", color: "DANGER" as const }],
};

function renderList(selectable = true) {
  return render(
    <BatchSelection
      projectId="p1"
      enabled={selectable}
      options={options}
      timeZone="America/Sao_Paulo"
    >
      <TaskTable
        projectId="p1"
        groups={groups}
        filtered={false}
        archived={false}
        canCreate
        selectable={selectable}
      />
    </BatchSelection>,
  );
}

/** A tabela do grupo (no jsdom, a tabela e os cartões do celular ficam no DOM). */
const tableOf = (group: string) =>
  within(
    within(screen.getByRole("region", { name: new RegExp(group) })).getByRole(
      "table",
    ),
  );

const bar = () => screen.getByRole("region", { name: "Ações em lote" });

const sentData = (): FormData => actions.batchUpdateAction.mock.calls[0][1];

beforeEach(() => {
  actions.batchUpdateAction.mockReset();
});

describe("seleção e ações em lote (D31)", () => {
  it("sem permissão de lote, não há caixas de seleção nem barra", () => {
    renderList(false);
    expect(screen.queryAllByRole("checkbox")).toEqual([]);
    expect(screen.queryByRole("region", { name: "Ações em lote" })).toBeNull();
  });

  it("recolher o grupo não perde a seleção: a barra segue contando e o grupo mostra o estado", async () => {
    renderList();
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Selecionar todas de Geral" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Grupo Geral" }));
    expect(within(bar()).getByRole("heading").textContent).toBe(
      "2 tarefas selecionadas",
    );
    expect(
      screen
        .getByRole("checkbox", { name: "Selecionar todas de Geral" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: "Grupo Geral" }));
    expect(
      tableOf("Geral")
        .getByRole("checkbox", { name: "Selecionar T-12 · Trocar disjuntor" })
        .getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("marca tarefas pela linha e pelo grupo; a barra conta e limpa", async () => {
    renderList();
    expect(screen.queryByRole("region", { name: "Ações em lote" })).toBeNull();

    await userEvent.click(
      tableOf("Geral").getByRole("checkbox", {
        name: "Selecionar T-12 · Trocar disjuntor",
      }),
    );
    expect(within(bar()).getByRole("heading").textContent).toBe(
      "1 tarefa selecionada",
    );
    const all = screen.getByRole("checkbox", {
      name: "Selecionar todas de Geral",
    });
    expect(all.getAttribute("aria-checked")).toBe("mixed");

    await userEvent.click(all);
    expect(all.getAttribute("aria-checked")).toBe("true");
    expect(within(bar()).getByRole("heading").textContent).toBe(
      "2 tarefas selecionadas",
    );
    // O cartão do celular mostra a mesma seleção.
    const cards = within(screen.getByRole("list", { name: "Geral" }));
    expect(
      cards
        .getByRole("checkbox", { name: "Selecionar T-13 · Medir isolação" })
        .getAttribute("aria-checked"),
    ).toBe("true");

    // Subtarefa aberta também é selecionável.
    await userEvent.click(
      tableOf("Geral").getByRole("button", {
        name: "Mostrar 1 subtarefa de T-13",
      }),
    );
    await userEvent.click(
      tableOf("Geral").getByRole("checkbox", {
        name: "Selecionar T-14 · Fotografar",
      }),
    );
    expect(within(bar()).getByRole("heading").textContent).toBe(
      "3 tarefas selecionadas",
    );

    await userEvent.click(all);
    expect(within(bar()).getByRole("heading").textContent).toBe(
      "1 tarefa selecionada",
    );
    await userEvent.click(
      within(bar()).getByRole("button", { name: "Limpar seleção" }),
    );
    expect(screen.queryByRole("region", { name: "Ações em lote" })).toBeNull();
  });

  it("contrato: envia o projeto, as tarefas com a versão vista, a ação e o valor", async () => {
    actions.batchUpdateAction.mockResolvedValue({
      status: "success",
      message: "2 tarefas alteradas.",
      data: { updated: 2, unchanged: 0, failed: [] },
    });
    renderList();
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Selecionar todas de Geral" }),
    );
    await chooseOption(
      userEvent,
      within(bar()).getByRole("combobox", { name: "Ação" }),
      "Mudar prioridade",
    );
    await chooseOption(
      userEvent,
      within(bar()).getByRole("combobox", { name: "Prioridade" }),
      "Crítica",
    );
    await userEvent.click(
      within(bar()).getByRole("button", { name: "Aplicar" }),
    );

    const data = sentData();
    expect([...new Set(data.keys())].sort()).toEqual([
      "action",
      "items",
      "priority",
      "projectId",
    ]);
    expect(batchSchema.parse(Object.fromEntries(data))).toEqual({
      projectId: "p1",
      items: [
        { taskId: "t1", version: 3 },
        { taskId: "t2", version: 5 },
      ],
      action: "priority",
      priority: "CRITICAL",
    });
    // Sucesso: resumo anunciado e seleção limpa.
    const summary = screen.getByRole("status");
    await vi.waitFor(() =>
      expect(summary.textContent).toContain("2 tarefas alteradas."),
    );
    expect(
      screen
        .getAllByRole("checkbox", {
          name: "Selecionar T-12 · Trocar disjuntor",
        })
        .map((box) => box.getAttribute("aria-checked")),
    ).toEqual(["false", "false"]);
  });

  it("cada ação pede o seu valor: status, responsável, lista e etiqueta", async () => {
    renderList();
    await userEvent.click(
      tableOf("Obra").getByRole("checkbox", {
        name: "Selecionar T-15 · Cabos",
      }),
    );
    const action = within(bar()).getByRole("combobox", { name: "Ação" });
    for (const [choice, field] of [
      ["Mudar status", "Status"],
      ["Mudar responsável", "Responsável"],
      ["Mover para a lista", "Lista"],
      ["Incluir etiqueta", "Etiqueta"],
      ["Remover etiqueta", "Etiqueta"],
    ]) {
      await chooseOption(userEvent, action, choice);
      expect(within(bar()).getByRole("combobox", { name: field })).toBeTruthy();
    }
  });

  it("mostra o motivo de cada falha, com número da tarefa e quem alterou", async () => {
    actions.batchUpdateAction.mockResolvedValue({
      status: "success",
      message: "1 tarefa alterada, 2 com falha.",
      data: {
        updated: 1,
        unchanged: 0,
        failed: [
          { number: 13, reason: "Aguardando T-12." },
          {
            number: 14,
            reason:
              "Este registro foi alterado por outra pessoa enquanto você editava.",
            conflict: { by: "Gina", at: "2026-12-03T13:05:00.000Z" },
          },
        ],
      },
    });
    renderList();
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Selecionar todas de Geral" }),
    );
    await chooseOption(
      userEvent,
      within(bar()).getByRole("combobox", { name: "Ação" }),
      "Mudar status",
    );
    await chooseOption(
      userEvent,
      within(bar()).getByRole("combobox", { name: "Status" }),
      "Em andamento",
    );
    await userEvent.click(
      within(bar()).getByRole("button", { name: "Aplicar" }),
    );
    const summary = screen.getByRole("status");
    await vi.waitFor(() =>
      expect(summary.textContent).toContain("1 tarefa alterada, 2 com falha."),
    );
    // O botão Aplicar some com a seleção: o foco vai para o resumo, não para o body.
    expect(
      within(summary).getByText("1 tarefa alterada, 2 com falha."),
    ).toHaveFocus();
    const failures = within(summary).getByRole("list", {
      name: "Tarefas não alteradas",
    });
    const items = within(failures).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "T-13: Aguardando T-12.",
      "T-14: Este registro foi alterado por outra pessoa enquanto você editava. Alterada por Gina em 03/12/2026, 10:05.",
    ]);
    await userEvent.click(
      within(bar()).getByRole("button", { name: "Fechar resumo" }),
    );
    expect(screen.queryByRole("region", { name: "Ações em lote" })).toBeNull();
    // A barra some: o foco vai para o título do primeiro grupo da lista.
    expect(screen.getByRole("heading", { name: /^Geral/ })).toHaveFocus();
  });

  it("fechar o resumo com nova seleção leva o foco ao título da barra; limpar leva ao resumo ou à lista", async () => {
    actions.batchUpdateAction.mockResolvedValue({
      status: "success",
      message: "1 tarefa alterada.",
      data: { updated: 1, unchanged: 0, failed: [] },
    });
    renderList();
    const pick = (name: string) =>
      userEvent.click(tableOf("Obra").getByRole("checkbox", { name }));
    await pick("Selecionar T-15 · Cabos");
    await chooseOption(
      userEvent,
      within(bar()).getByRole("combobox", { name: "Ação" }),
      "Mudar prioridade",
    );
    await chooseOption(
      userEvent,
      within(bar()).getByRole("combobox", { name: "Prioridade" }),
      "Baixa",
    );
    await userEvent.click(
      within(bar()).getByRole("button", { name: "Aplicar" }),
    );
    await vi.waitFor(() =>
      expect(screen.getByText("1 tarefa alterada.")).toHaveFocus(),
    );

    // Nova seleção com o resumo aberto: limpar devolve o foco ao resumo.
    await pick("Selecionar T-15 · Cabos");
    await userEvent.click(
      within(bar()).getByRole("button", { name: "Limpar seleção" }),
    );
    expect(screen.getByText("1 tarefa alterada.")).toHaveFocus();

    // Fechar o resumo com seleção: o foco vai para o título da barra.
    await pick("Selecionar T-15 · Cabos");
    await userEvent.click(
      within(bar()).getByRole("button", { name: "Fechar resumo" }),
    );
    expect(within(bar()).getByRole("heading")).toHaveFocus();

    // Limpar sem resumo: a barra some e o foco vai para a lista.
    await userEvent.click(
      within(bar()).getByRole("button", { name: "Limpar seleção" }),
    );
    expect(screen.queryByRole("region", { name: "Ações em lote" })).toBeNull();
    expect(screen.getByRole("heading", { name: /^Geral/ })).toHaveFocus();
  });

  it("acima de 100 tarefas, avisa na barra e não envia", async () => {
    const many: TaskGroup[] = [
      {
        key: "l1",
        label: "Geral",
        rows: Array.from({ length: 101 }, (_, index) =>
          row({ id: `t${index}`, number: index + 1, title: `Item ${index}` }),
        ),
      },
    ];
    render(
      <BatchSelection
        projectId="p1"
        enabled
        options={options}
        timeZone="America/Sao_Paulo"
      >
        <TaskTable
          projectId="p1"
          groups={many}
          filtered={false}
          archived={false}
          canCreate
          selectable
        />
      </BatchSelection>,
    );
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Selecionar todas de Geral" }),
    );
    const apply = within(bar()).getByRole("button", { name: "Aplicar" });
    expect(apply.getAttribute("aria-disabled")).toBe("true");
    expect(apply).toHaveAccessibleDescription(
      "Selecione no máximo 100 tarefas por vez.",
    );
    await userEvent.click(apply);
    expect(actions.batchUpdateAction).not.toHaveBeenCalled();
    // 101 linhas na tabela e nos cartões: a renderização passa dos 5 s padrão na máquina carregada.
  }, 20_000);

  it("arquivar pede confirmação antes de enviar", async () => {
    // Resposta que a teste solta no fim (nunca deixe uma action pendente entre testes).
    let finish: (state: unknown) => void = () => {};
    actions.batchUpdateAction.mockReturnValue(
      new Promise((resolve) => (finish = resolve)),
    );
    renderList();
    await userEvent.click(
      tableOf("Obra").getByRole("checkbox", {
        name: "Selecionar T-15 · Cabos",
      }),
    );
    await chooseOption(
      userEvent,
      within(bar()).getByRole("combobox", { name: "Ação" }),
      "Arquivar",
    );
    await userEvent.click(
      within(bar()).getByRole("button", { name: "Arquivar 1 tarefa" }),
    );
    const confirm = screen.getByRole("alertdialog");
    expect(confirm.textContent).toContain("subtarefas ativas");
    expect(actions.batchUpdateAction).not.toHaveBeenCalled();
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Arquivar" }),
    );
    await vi.waitFor(() =>
      expect(actions.batchUpdateAction).toHaveBeenCalledTimes(1),
    );
    expect(batchSchema.parse(Object.fromEntries(sentData()))).toMatchObject({
      action: "archive",
      items: [{ taskId: "t4", version: 3 }],
    });
    // Enquanto envia, o gatilho mostra o estado e não reabre a confirmação.
    const trigger = within(bar()).getByRole("button", {
      name: "Arquivando…",
    });
    expect(trigger.getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(trigger);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    finish({
      status: "success",
      message: "1 tarefa alterada.",
      data: { updated: 1, unchanged: 0, failed: [] },
    });
    await vi.waitFor(() =>
      expect(screen.getByText("1 tarefa alterada.")).toHaveFocus(),
    );
    expect(actions.batchUpdateAction).toHaveBeenCalledTimes(1);
  });

  it("recusa do lote inteiro fica na barra, com a seleção mantida", async () => {
    actions.batchUpdateAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { action: ["Escolha uma ação."] },
    });
    renderList();
    await userEvent.click(
      tableOf("Obra").getByRole("checkbox", {
        name: "Selecionar T-15 · Cabos",
      }),
    );
    await userEvent.click(
      within(bar()).getByRole("button", { name: "Aplicar" }),
    );
    await vi.waitFor(() =>
      expect(within(bar()).getByText("Escolha uma ação.")).toBeTruthy(),
    );
    expect(within(bar()).getByRole("heading").textContent).toBe(
      "1 tarefa selecionada",
    );
  });
});
