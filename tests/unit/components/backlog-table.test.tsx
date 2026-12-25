import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BacklogTable } from "@/components/sprints/backlog-table";
import type { BacklogRow } from "@/server/sprints/queries";

const reorderBacklogAction = vi.hoisted(() => vi.fn());
const addTasksToSprintAction = vi.hoisted(() => vi.fn());
vi.mock("@/server/sprints/actions", () => ({
  reorderBacklogAction: (prev: unknown, data: FormData) =>
    reorderBacklogAction(prev, data),
  addTasksToSprintAction: (prev: unknown, data: FormData) =>
    addTasksToSprintAction(prev, data),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  unstable_rethrow: () => {},
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const row = (n: number, extra: Partial<BacklogRow> = {}): BacklogRow => ({
  id: `t${n}`,
  number: n,
  title: `Demanda ${n}`,
  priority: "MEDIUM",
  assignee: { id: "u1", name: "Ana Souza" },
  estimateMinutes: 90,
  position: n,
  flags: { noAssignee: false, noEstimate: false, noDescription: false },
  ...extra,
});

const sprints = [
  { id: "s1", name: "Sprint 1", status: "PLANNED" as const },
  { id: "s2", name: "Sprint 2", status: "ACTIVE" as const },
];

const ok = { status: "success", message: "Feito." };

beforeEach(() => {
  reorderBacklogAction.mockReset().mockResolvedValue(ok);
  addTasksToSprintAction.mockReset().mockResolvedValue(ok);
  toast.success.mockReset();
  toast.error.mockReset();
});

function setup(
  props: Partial<Parameters<typeof BacklogTable>[0]> = {},
  rows: BacklogRow[] = [row(1), row(2), row(3)],
) {
  render(
    <BacklogTable
      projectId="p1"
      rows={rows}
      sprints={sprints}
      canPlan
      filtered={false}
      {...props}
    />,
  );
  return within(screen.getByRole("table"));
}

describe("BacklogTable", () => {
  it("mostra as linhas na ordem recebida", () => {
    const table = setup({}, [row(5), row(2), row(9)]);
    const links = table
      .getAllByRole("link")
      .map((link) => link.getAttribute("data-tarefa"));
    expect(links).toEqual(["5", "2", "9"]);
    expect(table.getByRole("link", { name: "Demanda 5" })).toHaveAttribute(
      "href",
      "/projetos/p1/tarefas/5",
    );
  });

  it("marca o que falta com texto, não só com cor", () => {
    const table = setup({}, [
      row(1, {
        assignee: null,
        estimateMinutes: null,
        flags: { noAssignee: true, noEstimate: true, noDescription: true },
      }),
      row(2),
    ]);
    const [first, second] = table.getAllByRole("row").slice(1);
    expect(within(first).getByText("Sem responsável")).toBeInTheDocument();
    expect(within(first).getByText("Sem estimativa")).toBeInTheDocument();
    expect(within(first).getByText("Sem descrição")).toBeInTheDocument();
    expect(within(second).queryByText("Sem responsável")).toBeNull();
    expect(within(second).getByText("1,5 h")).toBeInTheDocument();
  });

  it("em celular, as mesmas tarefas viram cartões em vez de tabela", () => {
    setup();
    const cards = screen.getByRole("list", { name: "Backlog" });
    expect(within(cards).getAllByRole("listitem")).toHaveLength(3);
    expect(cards).toHaveClass("md:hidden");
  });

  it("Subir fica desabilitado na primeira linha e Descer na última", async () => {
    const table = setup();
    await userEvent.click(table.getByRole("button", { name: "Reordenar T-1" }));
    expect(
      await screen.findByRole("menuitem", { name: "Subir" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByRole("menuitem", { name: "Descer" }),
    ).not.toHaveAttribute("aria-disabled");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(table.getByRole("button", { name: "Reordenar T-3" }));
    expect(
      await screen.findByRole("menuitem", { name: "Descer" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("menuitem", { name: "Subir" })).not.toHaveAttribute(
      "aria-disabled",
    );
  });

  it.each([
    ["Subir", "up"],
    ["Descer", "down"],
    ["Mover para o topo", "top"],
  ])("%s envia o movimento %s ao servidor", async (name, move) => {
    const table = setup();
    await userEvent.click(table.getByRole("button", { name: "Reordenar T-2" }));
    await userEvent.click(await screen.findByRole("menuitem", { name }));
    await waitFor(() => expect(reorderBacklogAction).toHaveBeenCalledTimes(1));
    const data: FormData = reorderBacklogAction.mock.calls[0][1];
    expect(data.get("projectId")).toBe("p1");
    expect(data.get("taskId")).toBe("t2");
    expect(data.get("move")).toBe(move);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Feito."));
  });

  it("recusa do servidor vira aviso e não muda a ordem", async () => {
    reorderBacklogAction.mockResolvedValue({
      status: "error",
      message: "Outra pessoa mudou o backlog.",
    });
    const table = setup();
    await userEvent.click(table.getByRole("button", { name: "Reordenar T-2" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Subir" }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Outra pessoa mudou o backlog."),
    );
    expect(
      table
        .getAllByRole("link")
        .map((link) => link.getAttribute("data-tarefa")),
    ).toEqual(["1", "2", "3"]);
  });

  it("com filtro ativo não oferece reordenar (a ordem é a do backlog inteiro)", async () => {
    const table = setup({ filtered: true });
    await userEvent.click(table.getByRole("button", { name: "Reordenar T-2" }));
    expect(
      await screen.findByText("Limpe os filtros para reordenar."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Subir" })).toBeNull();
  });

  it("quem não pode planejar não vê caixas nem menus", () => {
    const table = setup({ canPlan: false });
    expect(table.queryByRole("checkbox")).toBeNull();
    expect(table.queryByRole("button")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Adicionar à sprint/ }),
    ).toBeNull();
  });

  it("selecionar tarefas habilita 'Adicionar à sprint' em lote", async () => {
    const table = setup();
    expect(
      screen.queryByRole("button", { name: "Adicionar à sprint…" }),
    ).toBeNull();
    await userEvent.click(
      table.getByRole("checkbox", { name: "Selecionar T-1" }),
    );
    await userEvent.click(
      table.getByRole("checkbox", { name: "Selecionar T-3" }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "2 tarefas selecionadas",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Adicionar à sprint…" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: /Sprint 2/ }),
    );
    await waitFor(() =>
      expect(addTasksToSprintAction).toHaveBeenCalledTimes(1),
    );
    const data: FormData = addTasksToSprintAction.mock.calls[0][1];
    expect(data.get("sprintId")).toBe("s2");
    expect(data.get("taskIds")).toBe("t1,t3");
    // Depois de incluir, a seleção é limpa.
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });

  it("a caixa do cabeçalho seleciona todas as linhas", async () => {
    const table = setup();
    await userEvent.click(
      table.getByRole("checkbox", { name: "Selecionar todas as tarefas" }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "3 tarefas selecionadas",
    );
  });

  it("sem sprint planejada ou em andamento, o menu explica", async () => {
    const table = setup({ sprints: [] });
    await userEvent.click(
      table.getByRole("checkbox", { name: "Selecionar T-1" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Adicionar à sprint…" }),
    );
    expect(
      await screen.findByText("Nenhuma sprint planejada ou em andamento."),
    ).toBeInTheDocument();
  });

  it("vazio: explica e leva à criação de tarefa", () => {
    render(
      <BacklogTable
        projectId="p1"
        rows={[]}
        sprints={sprints}
        canPlan
        filtered={false}
      />,
    );
    expect(screen.getByText("Nenhuma demanda fora de sprint")).toBeVisible();
    expect(screen.getByRole("link", { name: "Nova tarefa" })).toHaveAttribute(
      "href",
      "/projetos/p1/tarefas/nova",
    );
  });

  it("vazio por filtro sugere limpar os filtros, sem atalho de criação", () => {
    render(
      <BacklogTable
        projectId="p1"
        rows={[]}
        sprints={sprints}
        canPlan
        filtered
      />,
    );
    expect(screen.getByText("Nenhuma tarefa encontrada")).toBeVisible();
    expect(screen.queryByRole("link", { name: "Nova tarefa" })).toBeNull();
  });
});
