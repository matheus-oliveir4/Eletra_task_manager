import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TaskBoard } from "@/components/tasks/task-board";
import { boardColumns } from "@/lib/task-board";
import type { TaskRow, TaskStatusRef } from "@/server/tasks/queries";

const calls = vi.hoisted(() => ({
  changeTaskStatusAction: vi.fn(),
  quickCreateTaskAction: vi.fn(),
}));
vi.mock("@/server/tasks/actions", () => calls);
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const statuses: TaskStatusRef[] = [
  { id: "s1", name: "A fazer", color: "NEUTRAL", category: "NOT_STARTED" },
  { id: "s2", name: "Em andamento", color: "INFO", category: "IN_PROGRESS" },
  { id: "s3", name: "Concluída", color: "SUCCESS", category: "DONE" },
];

function row(extra: Partial<TaskRow> = {}): TaskRow {
  return {
    id: "t1",
    number: 12,
    title: "Trocar disjuntor",
    depth: 0,
    version: 3,
    status: statuses[0],
    priority: "HIGH",
    assignee: { id: "u1", name: "Ana" },
    dueDate: "2026-12-20",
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

function board(movable = true) {
  const columns = boardColumns(
    [{ key: "s1", label: "A fazer", rows: [row()] }],
    statuses,
    "status",
  );
  return render(
    <TaskBoard
      projectId="p1"
      columns={columns}
      statuses={statuses}
      movable={movable}
      footerCreate={false}
    />,
  );
}

const column = (name: string) =>
  screen.getByRole("region", { name: new RegExp(`^${name}`) });

beforeEach(() => {
  vi.clearAllMocks();
  calls.changeTaskStatusAction.mockResolvedValue({
    status: "success",
    message: "Status atualizado.",
  });
});

describe("TaskBoard", () => {
  it("monta uma coluna por status, inclusive as vazias, com a contagem", () => {
    board();
    expect(column("A fazer")).toHaveTextContent("1");
    expect(
      within(column("Em andamento")).queryAllByRole("listitem"),
    ).toHaveLength(0);
    expect(
      within(column("A fazer")).getByRole("link", { name: "Trocar disjuntor" }),
    ).toHaveAttribute("href", "/projetos/p1/tarefas/12");
  });

  it("Mover para… lista os outros status e chama a action com tarefa, versão e status", async () => {
    const user = userEvent.setup();
    board();
    await user.click(screen.getByRole("button", { name: "Mover T-12 para…" }));
    expect(screen.queryByRole("menuitem", { name: "A fazer" })).toBeNull();
    await user.click(screen.getByRole("menuitem", { name: "Concluída" }));
    await waitFor(() =>
      expect(calls.changeTaskStatusAction).toHaveBeenCalled(),
    );
    const data = calls.changeTaskStatusAction.mock.calls[0][1] as FormData;
    expect(Object.fromEntries(data)).toEqual({
      taskId: "t1",
      version: "3",
      statusId: "s3",
    });
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Status atualizado."),
    );
  });

  it("recusa do servidor devolve o cartão à coluna e mostra o aviso", async () => {
    calls.changeTaskStatusAction.mockResolvedValue({
      status: "error",
      message: "Outra pessoa alterou a tarefa.",
      conflict: { by: null, at: null },
    });
    const user = userEvent.setup();
    board();
    await user.click(screen.getByRole("button", { name: "Mover T-12 para…" }));
    await user.click(screen.getByRole("menuitem", { name: "Concluída" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Outra pessoa alterou a tarefa.",
      ),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    // A volta acontece quando a transição termina, um instante depois do aviso.
    await waitFor(() =>
      expect(
        within(column("A fazer")).getByText("Trocar disjuntor"),
      ).toBeInTheDocument(),
    );
    expect(
      within(column("Concluída")).queryByText("Trocar disjuntor"),
    ).toBeNull();
  });

  it("arrastar o cartão para outra coluna chama a mesma action", async () => {
    board();
    const card = screen.getByText("Trocar disjuntor").closest("li")!;
    expect(card).toHaveAttribute("draggable", "true");
    const store = new Map<string, string>();
    const dataTransfer = {
      setData: (type: string, value: string) => store.set(type, value),
      getData: (type: string) => store.get(type) ?? "",
      effectAllowed: "",
      dropEffect: "",
    };
    fireEvent.dragStart(card, { dataTransfer });
    const target = within(column("Em andamento")).getByRole("list");
    const over = createEvent.dragOver(target, { dataTransfer });
    fireEvent(target, over);
    expect(over.defaultPrevented).toBe(true);
    await act(async () => {
      fireEvent.drop(target, { dataTransfer });
    });
    await waitFor(() =>
      expect(calls.changeTaskStatusAction).toHaveBeenCalled(),
    );
    const data = calls.changeTaskStatusAction.mock.calls[0][1] as FormData;
    expect(data.get("statusId")).toBe("s2");
  });

  it("soltar na própria coluna não faz nada", async () => {
    board();
    const card = screen.getByText("Trocar disjuntor").closest("li")!;
    const store = new Map<string, string>();
    const dataTransfer = {
      setData: (type: string, value: string) => store.set(type, value),
      getData: (type: string) => store.get(type) ?? "",
    };
    fireEvent.dragStart(card, { dataTransfer });
    await act(async () => {
      fireEvent.drop(within(column("A fazer")).getByRole("list"), {
        dataTransfer,
      });
    });
    expect(calls.changeTaskStatusAction).not.toHaveBeenCalled();
  });

  it("sem permissão de andamento, o cartão não arrasta e não tem o menu", () => {
    board(false);
    const card = screen.getByText("Trocar disjuntor").closest("li")!;
    expect(card).not.toHaveAttribute("draggable", "true");
    expect(screen.queryByRole("button", { name: /Mover T-12/ })).toBeNull();
  });

  it("agrupado por lista: sem arrastar, sem menu e com criação no rodapé", () => {
    const columns = boardColumns(
      [{ key: "l1", label: "Geral", rows: [row()] }],
      statuses,
      "list",
    );
    render(
      <TaskBoard
        projectId="p1"
        columns={columns}
        statuses={statuses}
        movable={false}
        footerCreate
      />,
    );
    expect(screen.queryByRole("button", { name: /Mover/ })).toBeNull();
    expect(
      screen.getByPlaceholderText("Nova tarefa em Geral"),
    ).toBeInTheDocument();
  });
});

describe("TaskBoard: concluída com atraso (R7)", () => {
  it("o cartão mostra o selo", () => {
    render(
      <TaskBoard
        projectId="p1"
        columns={boardColumns(
          [
            {
              key: "s3",
              label: "Concluída",
              rows: [
                row({
                  status: statuses[2],
                  completedOn: "2026-12-22",
                  completedLate: true,
                }),
              ],
            },
          ],
          statuses,
          "status",
        )}
        statuses={statuses}
        movable={false}
        footerCreate={false}
      />,
    );
    expect(
      within(column("Concluída")).getByText("Concluída com atraso"),
    ).toBeInTheDocument();
  });
});
