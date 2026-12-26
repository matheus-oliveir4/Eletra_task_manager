import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TaskSprintField } from "@/components/tasks/task-sprint-field";
import type { TaskSprintInfo } from "@/server/sprints/queries";

const addAction = vi.hoisted(() => vi.fn());
const removeAction = vi.hoisted(() => vi.fn());
vi.mock("@/server/sprints/actions", () => ({
  addTasksToSprintAction: (prev: unknown, data: FormData) =>
    addAction(prev, data),
  removeTasksFromSprintAction: (prev: unknown, data: FormData) =>
    removeAction(prev, data),
}));
vi.mock("next/navigation", () => ({
  unstable_rethrow: () => {},
  useRouter: () => ({ refresh: vi.fn() }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const alfa = { id: "sp1", name: "Sprint Alfa", status: "ACTIVE" as const };
const beta = { id: "sp2", name: "Sprint Beta", status: "PLANNED" as const };

function info(extra: Partial<TaskSprintInfo> = {}): TaskSprintInfo {
  return {
    applicable: true,
    current: null,
    history: [],
    options: [alfa, beta],
    canChange: true,
    ...extra,
  };
}

function setup(sprint: TaskSprintInfo) {
  render(<TaskSprintField projectId="p1" taskId="t1" sprint={sprint} />);
}

const sent = (mock: ReturnType<typeof vi.fn>) =>
  Object.fromEntries((mock.mock.calls.at(-1)![1] as FormData).entries());

async function choose(option: string) {
  await userEvent.click(screen.getByRole("combobox", { name: "Sprint" }));
  await userEvent.click(await screen.findByRole("option", { name: option }));
}

beforeEach(() => {
  addAction.mockReset();
  removeAction.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

describe("TaskSprintField: leitura", () => {
  it("somente leitura: a sprint atual é um link para a página dela", () => {
    setup(info({ current: alfa, canChange: false, options: [] }));
    expect(screen.getByRole("link", { name: "Sprint Alfa" })).toHaveAttribute(
      "href",
      "/projetos/p1/sprints/sp1",
    );
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("somente leitura e sem sprint: Backlog", () => {
    setup(info({ canChange: false, options: [] }));
    expect(screen.getByText("Backlog")).toBeInTheDocument();
  });

  it("o histórico lista as sprints anteriores com o resultado", () => {
    setup(
      info({
        canChange: false,
        options: [],
        history: [
          {
            id: "h1",
            sprintId: "sp0",
            name: "Sprint Zero",
            outcome: "TRANSFERRED",
            at: new Date("2026-12-10T12:00:00Z"),
          },
          {
            id: "h2",
            sprintId: "spx",
            name: "Sprint Um",
            outcome: "RETURNED",
            at: new Date("2026-11-10T12:00:00Z"),
          },
        ],
      }),
    );
    const list = screen.getByRole("list", { name: "Histórico de sprints" });
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Sprint Zero");
    expect(items[0]).toHaveTextContent("Transferida");
    expect(items[1]).toHaveTextContent("Sprint Um");
    expect(items[1]).toHaveTextContent("Voltou ao backlog");
  });
});

describe("TaskSprintField: trocar de sprint", () => {
  it("do backlog para uma sprint: só inclui", async () => {
    addAction.mockResolvedValue({ status: "success", message: "Incluída." });
    setup(info());
    await choose("Sprint Beta (Planejada)");
    await waitFor(() => expect(addAction).toHaveBeenCalledTimes(1));
    expect(removeAction).not.toHaveBeenCalled();
    expect(sent(addAction)).toEqual({ sprintId: "sp2", taskIds: "t1" });
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it("de uma sprint para o backlog: só remove da atual", async () => {
    removeAction.mockResolvedValue({ status: "success", message: "Saiu." });
    setup(info({ current: alfa }));
    await choose("Backlog (sem sprint)");
    await waitFor(() => expect(removeAction).toHaveBeenCalledTimes(1));
    expect(addAction).not.toHaveBeenCalled();
    expect(sent(removeAction)).toEqual({ sprintId: "sp1", taskIds: "t1" });
  });

  it("de uma sprint para outra: remove da atual e inclui na nova, nessa ordem", async () => {
    const order: string[] = [];
    removeAction.mockImplementation(async () => {
      order.push("remove");
      return { status: "success", message: "Saiu." };
    });
    addAction.mockImplementation(async () => {
      order.push("add");
      return { status: "success", message: "Incluída." };
    });
    setup(info({ current: alfa }));
    await choose("Sprint Beta (Planejada)");
    await waitFor(() => expect(addAction).toHaveBeenCalled());
    expect(order).toEqual(["remove", "add"]);
    expect(sent(addAction)).toEqual({ sprintId: "sp2", taskIds: "t1" });
  });

  it("recusa ao remover: avisa e não tenta incluir na outra", async () => {
    removeAction.mockResolvedValue({
      status: "error",
      message: "Esta sprint já foi encerrada ou cancelada.",
    });
    setup(info({ current: alfa }));
    await choose("Sprint Beta (Planejada)");
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Esta sprint já foi encerrada ou cancelada.",
      ),
    );
    expect(addAction).not.toHaveBeenCalled();
  });

  it("recusa ao incluir depois de remover: avisa que a tarefa ficou no backlog", async () => {
    removeAction.mockResolvedValue({ status: "success", message: "Saiu." });
    addAction.mockResolvedValue({
      status: "error",
      message: "Só tarefas principais abertas e sem sprint entram numa sprint.",
    });
    setup(info({ current: alfa }));
    await choose("Sprint Beta (Planejada)");
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error.mock.calls[0]![0]).toContain(
      "Só tarefas principais abertas e sem sprint entram numa sprint.",
    );
    expect(toast.error.mock.calls[0]![0]).toContain("voltou ao backlog");
  });

  it("escolher a mesma sprint não faz nada", async () => {
    setup(info({ current: alfa }));
    await choose("Sprint Alfa (Em andamento)");
    expect(removeAction).not.toHaveBeenCalled();
    expect(addAction).not.toHaveBeenCalled();
  });
});
