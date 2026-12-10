import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { TaskTable } from "@/components/tasks/task-table";
import { assignSchema, statusChangeSchema } from "@/lib/validation/tasks";
import type { TaskGroup, TaskRow } from "@/server/tasks/queries";
import { chooseOption } from "../../support/choose";

const actions = vi.hoisted(() => ({
  changeTaskStatusAction: vi.fn(),
  assignTaskAction: vi.fn(),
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
    blocked: false,
    waiting: false,
    archived: false,
    labels: [],
    can: { progress: true, update: true },
    subtasks: [],
    ...extra,
  };
}

const groupsOf = (...rows: TaskRow[]): TaskGroup[] => [
  { key: "l1", label: "Geral", rows },
];

function renderTable(...rows: TaskRow[]) {
  const view = render(
    <TaskTable
      projectId="p1"
      groups={groupsOf(...rows)}
      filtered={false}
      archived={false}
      canCreate={false}
      statuses={[todo, doing]}
      members={members}
    />,
  );
  return {
    ...view,
    update: (...next: TaskRow[]) =>
      view.rerender(
        <TaskTable
          projectId="p1"
          groups={groupsOf(...next)}
          filtered={false}
          archived={false}
          canCreate={false}
          statuses={[todo, doing]}
          members={members}
        />,
      ),
  };
}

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
    renderTable(row({ can: { progress: false, update: false } }));
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getAllByText("A fazer").length).toBeGreaterThan(0);
  });

  it("quem só está envolvido muda o status e não o responsável", () => {
    renderTable(row({ can: { progress: true, update: false } }));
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
