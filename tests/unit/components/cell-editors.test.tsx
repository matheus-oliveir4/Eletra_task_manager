import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { TaskTable } from "@/components/tasks/task-table";
import { taskLabelsSchema } from "@/lib/validation/task-extras";
import {
  assignSchema,
  dueDateChangeSchema,
  priorityChangeSchema,
  statusChangeSchema,
} from "@/lib/validation/tasks";
import type { TaskGroup, TaskRow } from "@/server/tasks/queries";
import { chooseOption } from "../../support/choose";

const actions = vi.hoisted(() => ({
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
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const todo = {
  id: "s1",
  name: "A fazer",
  color: "NEUTRAL" as const,
  category: "NOT_STARTED" as const,
};
const doing = {
  id: "s2",
  name: "Em andamento",
  color: "PRIMARY" as const,
  category: "IN_PROGRESS" as const,
};
const projectLabels = [
  { id: "e1", name: "Cliente", color: "INFO" as const },
  { id: "e2", name: "Urgente", color: "DANGER" as const },
];
const members = [
  { id: "u2", name: "Ana Lima" },
  { id: "u3", name: "Caio Souza" },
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
    assignee: { id: "u2", name: "Ana Lima" },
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

const groupsOf = (...rows: TaskRow[]): TaskGroup[] => [
  { key: "l1", label: "Geral", rows },
];

const table = (rows: TaskRow[], labels = projectLabels) => (
  <TaskTable
    projectId="p1"
    groups={groupsOf(...rows)}
    filtered={false}
    archived={false}
    canCreate={false}
    statuses={[todo, doing]}
    members={members}
    labels={labels}
  />
);

const renderTable = (...rows: TaskRow[]) => render(table(rows));

const sent = (action: ReturnType<typeof vi.fn>) =>
  Object.fromEntries(action.mock.calls[0][1] as FormData);

const statusCell = () =>
  screen.getByRole("combobox", { name: "Status de T-12: A fazer" });
const assigneeCell = (name = "Ana Lima") =>
  screen.getByRole("combobox", { name: `Responsável de T-12: ${name}` });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("célula de status", () => {
  it("escolher grava com a versão da linha e avisa", async () => {
    actions.changeTaskStatusAction.mockResolvedValue({
      status: "success",
      message: "Status atualizado.",
    });
    renderTable(row());
    await chooseOption(userEvent, statusCell(), "Em andamento");
    expect(
      statusChangeSchema.parse(sent(actions.changeTaskStatusAction)),
    ).toEqual({ taskId: "t1", version: 4, statusId: "s2" });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Status atualizado."),
    );
  });

  it("Esc fecha sem gravar e devolve o foco à célula", async () => {
    renderTable(row());
    statusCell().focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("option", { name: "Em andamento" });
    await userEvent.keyboard("{Escape}");
    expect(actions.changeTaskStatusAction).not.toHaveBeenCalled();
    expect(statusCell()).toHaveFocus();
  });

  it("digitar uma letra com a célula em foco não grava", async () => {
    renderTable(row());
    statusCell().focus();
    await userEvent.keyboard("e");
    expect(actions.changeTaskStatusAction).not.toHaveBeenCalled();
  });

  it("recusa do servidor avisa; conflito recarrega a lista", async () => {
    actions.changeTaskStatusAction.mockResolvedValue({
      status: "error",
      message: "Esta tarefa foi alterada.",
      conflict: { actorName: "Ana", at: "2026-12-10T12:00:00Z" },
    });
    renderTable(row());
    await chooseOption(userEvent, statusCell(), "Em andamento");
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Esta tarefa foi alterada."),
    );
    expect(refresh).toHaveBeenCalled();
    // O valor volta ao que o servidor tem quando a gravação termina.
    await vi.waitFor(() => expect(statusCell()).toBeInTheDocument());
  });

  it("sem permissão o valor aparece sem controle", () => {
    renderTable(
      row({
        can: { progress: false, update: false, labels: false, fields: false },
      }),
    );
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getAllByText("A fazer").length).toBeGreaterThan(0);
  });

  it("quem só está envolvido muda o status e não o responsável", () => {
    renderTable(
      row({
        can: { progress: true, update: false, labels: false, fields: false },
      }),
    );
    expect(statusCell()).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: /Responsável de/ }),
    ).toBeNull();
  });

  it("o foco acompanha a célula quando a linha muda de lugar", async () => {
    let finish: (value: unknown) => void = () => {};
    actions.changeTaskStatusAction.mockReturnValue(
      new Promise((resolve) => (finish = resolve)),
    );
    const view = renderTable(row());
    await chooseOption(userEvent, statusCell(), "Em andamento");
    // A resposta troca o grupo da linha: a célula é montada de novo.
    view.rerender(
      <TaskTable
        projectId="p1"
        groups={[
          {
            key: "l9",
            label: "Outro",
            rows: [row({ status: doing, version: 5 })],
          },
        ]}
        filtered={false}
        archived={false}
        canCreate={false}
        statuses={[todo, doing]}
        members={members}
      />,
    );
    await vi.waitFor(() =>
      expect(
        screen.getByRole("combobox", {
          name: "Status de T-12: Em andamento",
        }),
      ).toHaveFocus(),
    );
    finish({ status: "success", message: "Status atualizado." });
  });
});

describe("célula de responsável", () => {
  it("escolher grava com a versão da linha", async () => {
    actions.assignTaskAction.mockResolvedValue({
      status: "success",
      message: "Responsável atualizado.",
    });
    renderTable(row());
    await chooseOption(userEvent, assigneeCell(), "Caio Souza");
    expect(assignSchema.parse(sent(actions.assignTaskAction))).toEqual({
      taskId: "t1",
      version: 4,
      assigneeId: "u3",
    });
  });

  it("'Sem responsável' remove; escolher a mesma pessoa não grava", async () => {
    actions.assignTaskAction.mockResolvedValue({
      status: "success",
      message: "Responsável atualizado.",
    });
    renderTable(row());
    await chooseOption(userEvent, assigneeCell(), "Ana Lima");
    expect(actions.assignTaskAction).not.toHaveBeenCalled();
    await chooseOption(userEvent, assigneeCell(), "Sem responsável");
    expect(sent(actions.assignTaskAction).assigneeId).toBe("");
  });

  it("quem perdeu o acesso continua na lista, marcado como escolhido", async () => {
    renderTable(row({ assignee: { id: "u9", name: "Dora Antiga" } }));
    await userEvent.click(assigneeCell("Dora Antiga"));
    expect(
      await screen.findByRole("option", { name: "Dora Antiga" }),
    ).toHaveAttribute("data-checked", "true");
    expect(actions.assignTaskAction).not.toHaveBeenCalled();
  });

  it("mostra as iniciais ao lado do nome, fora do nome acessível", () => {
    renderTable(row());
    expect(assigneeCell()).toHaveTextContent("AL");
    expect(
      screen.getAllByText("AL")[0].closest("[aria-hidden]"),
    ).not.toBeNull();
  });
});

describe("cabeçalho da tabela", () => {
  it("cada coluna editável tem o ícone do tipo, sem mudar o nome", () => {
    renderTable(row());
    for (const name of ["Status", "Responsável", "Prioridade", "Vencimento"]) {
      const header = screen.getByRole("columnheader", { name });
      expect(header.querySelector("svg")).toHaveAttribute(
        "aria-hidden",
        "true",
      );
    }
  });
});

describe("célula de prioridade", () => {
  const cell = (label = "Alta") =>
    screen.getByRole("combobox", { name: `Prioridade de T-12: ${label}` });

  it("escolher grava só a prioridade, com a versão da linha", async () => {
    actions.changeTaskPriorityAction.mockResolvedValue({
      status: "success",
      message: "Prioridade atualizada.",
    });
    renderTable(row());
    await chooseOption(userEvent, cell(), "Crítica");
    expect(
      priorityChangeSchema.parse(sent(actions.changeTaskPriorityAction)),
    ).toEqual({ taskId: "t1", version: 4, priority: "CRITICAL" });
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Prioridade atualizada."),
    );
  });

  it("Esc e letra digitada não gravam", async () => {
    renderTable(row());
    cell().focus();
    await userEvent.keyboard("b");
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("option", { name: "Baixa" });
    await userEvent.keyboard("{Escape}");
    expect(actions.changeTaskPriorityAction).not.toHaveBeenCalled();
    expect(cell()).toHaveFocus();
  });
});

describe("célula de vencimento", () => {
  const button = (text = "10/12/2026") =>
    screen.getByRole("button", { name: `Vencimento de T-12: ${text}` });
  const input = () => screen.getByLabelText("Vencimento de T-12");
  const withDate = () => row({ dueDate: "2026-12-10" });
  const type = (value: string) =>
    fireEvent.change(input(), { target: { value } });
  const saved = () => {
    actions.changeTaskDueDateAction.mockResolvedValue({
      status: "success",
      message: "Vencimento atualizado.",
    });
  };

  it("abre o campo de data com o valor e o foco; Enter grava e devolve o foco", async () => {
    saved();
    renderTable(withDate());
    button().focus();
    await userEvent.keyboard("{Enter}");
    expect(input()).toHaveValue("2026-12-10");
    expect(input()).toHaveFocus();
    type("2026-12-18");
    await userEvent.keyboard("{Enter}");
    expect(
      dueDateChangeSchema.parse(sent(actions.changeTaskDueDateAction)),
    ).toEqual({
      taskId: "t1",
      version: 4,
      dueDate: "2026-12-18",
      confirmImpact: false,
    });
    expect(screen.queryByLabelText("Vencimento de T-12")).toBeNull();
    expect(
      screen.getByRole("button", { name: /^Vencimento de T-12/ }),
    ).toHaveFocus();
    expect(actions.changeTaskDueDateAction).toHaveBeenCalledTimes(1);
  });

  it("sair do campo grava sem puxar o foco de volta", async () => {
    saved();
    renderTable(withDate());
    await userEvent.click(button());
    type("2026-12-18");
    await userEvent.tab();
    expect(sent(actions.changeTaskDueDateAction).dueDate).toBe("2026-12-18");
    expect(
      screen.getByRole("button", { name: /^Vencimento de T-12/ }),
    ).not.toHaveFocus();
  });

  it("Esc não grava, volta ao valor e devolve o foco", async () => {
    renderTable(withDate());
    await userEvent.click(button());
    type("2026-12-18");
    await userEvent.keyboard("{Escape}");
    expect(actions.changeTaskDueDateAction).not.toHaveBeenCalled();
    expect(button()).toHaveFocus();
  });

  it("sem mudança não grava; limpar a data grava vazio", async () => {
    saved();
    renderTable(withDate());
    await userEvent.click(button());
    await userEvent.keyboard("{Enter}");
    expect(actions.changeTaskDueDateAction).not.toHaveBeenCalled();
    await userEvent.click(button());
    type("");
    await userEvent.keyboard("{Enter}");
    expect(sent(actions.changeTaskDueDateAction).dueDate).toBe("");
  });

  it("data digitada pela metade não apaga o vencimento", async () => {
    renderTable(withDate());
    await userEvent.click(button());
    type("");
    Object.defineProperty(input(), "validity", { value: { badInput: true } });
    await userEvent.keyboard("{Enter}");
    expect(actions.changeTaskDueDateAction).not.toHaveBeenCalled();
    expect(button()).toBeInTheDocument();
  });

  it("D24: pede a confirmação e reenvia com ela; o foco volta à célula", async () => {
    actions.changeTaskDueDateAction
      .mockResolvedValueOnce({
        status: "needs_confirmation",
        message:
          "O novo vencimento passa do início de 1 tarefa que aguarda T-12.",
        affected: [{ number: 13, title: "Ligar", startDate: "2026-12-15" }],
        values: { dueDate: "2026-12-18" },
      })
      .mockResolvedValueOnce({
        status: "success",
        message: "Vencimento atualizado.",
      });
    renderTable(withDate());
    await userEvent.click(button());
    type("2026-12-18");
    await userEvent.keyboard("{Enter}");
    await userEvent.click(
      await screen.findByRole("button", { name: "Salvar mesmo assim" }),
    );
    expect(
      Object.fromEntries(
        actions.changeTaskDueDateAction.mock.calls[1][1] as FormData,
      ),
    ).toEqual({
      taskId: "t1",
      version: "4",
      dueDate: "2026-12-18",
      confirmImpact: "true",
    });
    await vi.waitFor(() =>
      expect(screen.queryByRole("alertdialog")).toBeNull(),
    );
    // Pelo começo do nome: enquanto grava, o botão já mostra a data nova (otimista).
    expect(
      screen.getByRole("button", { name: /^Vencimento de T-12/ }),
    ).toHaveFocus();
  });

  it("D24: voltar e ajustar não grava e mantém a data", async () => {
    actions.changeTaskDueDateAction.mockResolvedValue({
      status: "needs_confirmation",
      message:
        "O novo vencimento passa do início de 1 tarefa que aguarda T-12.",
      affected: [{ number: 13, title: "Ligar", startDate: "2026-12-15" }],
      values: { dueDate: "2026-12-18" },
    });
    renderTable(withDate());
    await userEvent.click(button());
    type("2026-12-18");
    await userEvent.keyboard("{Enter}");
    await userEvent.click(
      await screen.findByRole("button", { name: "Voltar e ajustar" }),
    );
    await vi.waitFor(() => expect(button()).toHaveFocus());
    expect(actions.changeTaskDueDateAction).toHaveBeenCalledTimes(1);
  });

  it("sem data o botão diz que não há vencimento", () => {
    renderTable(row());
    expect(button("Sem vencimento")).toHaveTextContent("—");
  });
});

describe("etiquetas na linha", () => {
  const trigger = (names: string) =>
    screen.getByRole("button", { name: `Etiquetas de T-12: ${names}` });
  const tagged = () => row({ labels: [projectLabels[0]] });

  it("clicar nas etiquetas abre a escolha e aplicar grava o conjunto", async () => {
    actions.setTaskLabelsAction.mockResolvedValue({
      status: "success",
      message: "Etiquetas salvas.",
    });
    renderTable(tagged());
    await userEvent.click(trigger("Cliente"));
    expect(screen.getByRole("checkbox", { name: "Cliente" })).toBeChecked();
    await userEvent.click(screen.getByRole("checkbox", { name: "Urgente" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Aplicar etiquetas" }),
    );
    expect(taskLabelsSchema.parse(sent(actions.setTaskLabelsAction))).toEqual({
      taskId: "t1",
      version: 4,
      labelIds: ["e1", "e2"],
    });
    expect(screen.queryByRole("checkbox", { name: "Urgente" })).toBeNull();
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Etiquetas salvas."),
    );
  });

  it("Esc, Cancelar e aplicar sem mudança não gravam; o foco volta", async () => {
    renderTable(tagged());
    await userEvent.click(trigger("Cliente"));
    await userEvent.click(screen.getByRole("checkbox", { name: "Urgente" }));
    await userEvent.keyboard("{Escape}");
    expect(trigger("Cliente")).toHaveFocus();
    await userEvent.click(trigger("Cliente"));
    expect(screen.getByRole("checkbox", { name: "Urgente" })).not.toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await userEvent.click(trigger("Cliente"));
    await userEvent.click(
      screen.getByRole("button", { name: "Aplicar etiquetas" }),
    );
    expect(actions.setTaskLabelsAction).not.toHaveBeenCalled();
  });

  it("sem etiqueta há um botão discreto; a arquivada aplicada continua na escolha", async () => {
    const view = renderTable(row());
    expect(trigger("Sem etiquetas")).toBeInTheDocument();
    view.rerender(
      table([
        row({ labels: [{ id: "e9", name: "Antiga", color: "NEUTRAL" }] }),
      ]),
    );
    await userEvent.click(trigger("Antiga"));
    expect(
      screen.getByRole("checkbox", { name: /Antiga.*arquivada/ }),
    ).toBeChecked();
  });

  it("sem permissão ou sem nenhuma etiqueta no projeto e na tarefa, nada muda", () => {
    const view = renderTable(
      row({
        labels: [projectLabels[0]],
        values: {},
        can: { progress: false, update: false, labels: false, fields: false },
      }),
    );
    expect(screen.queryByRole("button", { name: /^Etiquetas de/ })).toBeNull();
    // A tabela e os cartões do celular estão os dois no DOM.
    expect(
      within(screen.getByRole("table")).getByRole("list", {
        name: "Etiquetas de T-12",
      }),
    ).toBeInTheDocument();
    view.rerender(table([row()], []));
    expect(screen.queryByRole("button", { name: /^Etiquetas de/ })).toBeNull();
  });
});

describe("uma gravação por vez na mesma tarefa", () => {
  // O mock fica pendente até `finish`: é o intervalo em que a linha ainda tem a versão antiga.
  const pendingAction = (action: ReturnType<typeof vi.fn>) => {
    let finish: (value: unknown) => void = () => {};
    action.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    return (value: unknown) => finish(value);
  };
  const cell = (role: string, name: RegExp) => screen.getByRole(role, { name });
  const others = (number: number) => [
    cell("combobox", new RegExp(`^Responsável de T-${number}:`)),
    cell("combobox", new RegExp(`^Prioridade de T-${number}:`)),
    cell("button", new RegExp(`^Vencimento de T-${number}:`)),
    cell("button", new RegExp(`^Etiquetas de T-${number}:`)),
  ];

  it("enquanto o status grava, os outros campos da linha esperam; os de outra linha, não", async () => {
    const finish = pendingAction(actions.changeTaskStatusAction);
    renderTable(row(), row({ id: "t2", number: 13 }));
    await chooseOption(userEvent, statusCell(), "Em andamento");

    for (const other of others(12))
      expect(other).toHaveAttribute("aria-disabled", "true");
    for (const free of others(13))
      expect(free).not.toHaveAttribute("aria-disabled");
    const priority = cell("combobox", /^Prioridade de T-12:/);
    await userEvent.click(priority);
    expect(screen.queryByRole("option")).toBeNull();
    await userEvent.click(cell("button", /^Vencimento de T-12:/));
    expect(screen.queryByLabelText("Vencimento de T-12")).toBeNull();

    finish({ status: "success", message: "Status atualizado." });
    await vi.waitFor(() =>
      expect(priority).not.toHaveAttribute("aria-disabled"),
    );
    // O que foi ignorado durante a espera não abre sozinho depois.
    expect(screen.queryByRole("option")).toBeNull();
    await userEvent.click(priority);
    expect(await screen.findByRole("option", { name: "Baixa" })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
  });

  it("sair da data para outro campo grava a data e fecha o que tinha aberto", async () => {
    const finish = pendingAction(actions.changeTaskDueDateAction);
    renderTable(row());
    await userEvent.click(cell("button", /^Vencimento de T-12:/));
    fireEvent.change(screen.getByLabelText("Vencimento de T-12"), {
      target: { value: "2027-03-10" },
    });
    await userEvent.click(cell("combobox", /^Prioridade de T-12:/));

    expect(actions.changeTaskDueDateAction).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(screen.queryByRole("option")).toBeNull());
    expect(actions.changeTaskPriorityAction).not.toHaveBeenCalled();
    finish({ status: "success", message: "Vencimento atualizado." });
    await vi.waitFor(() =>
      expect(cell("combobox", /^Prioridade de T-12:/)).not.toHaveAttribute(
        "aria-disabled",
      ),
    );
  });
});
