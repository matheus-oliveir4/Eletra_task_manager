import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TaskCard, TaskTableRows } from "@/components/tasks/task-row";
import type { TaskRow } from "@/server/tasks/queries";

vi.mock("@/server/tasks/actions", () => ({ batchUpdateAction: vi.fn() }));

const todo = {
  id: "s1",
  name: "A fazer",
  color: "NEUTRAL" as const,
  category: "NOT_STARTED" as const,
};

function row(extra: Partial<TaskRow> = {}): TaskRow {
  return {
    id: "t1",
    number: 12,
    title: "Trocar disjuntor",
    depth: 0,
    version: 1,
    status: todo,
    priority: "HIGH",
    assignee: { id: "u2", name: "Ana" },
    dueDate: "2026-12-10",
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

function renderRow(task: TaskRow) {
  return render(
    <table>
      <tbody>
        <TaskTableRows row={task} projectId="p1" />
      </tbody>
    </table>,
  );
}

describe("TaskTableRows (linha única)", () => {
  it("número, título, contadores e etiquetas ficam no mesmo contêiner de linha", () => {
    renderRow(
      row({
        overdue: true,
        labels: [{ id: "e1", name: "Cliente", color: "INFO" }],
        subtasks: [row({ id: "t2", number: 13, depth: 1 })],
      }),
    );
    const number = screen.getByText("T-12");
    const link = screen.getByRole("link", { name: "Trocar disjuntor" });
    const flags = screen.getByText("Atrasada");
    const labels = screen.getByRole("list", { name: "Etiquetas de T-12" });
    const line = link.parentElement as HTMLElement;
    expect(line).toHaveClass("flex");
    expect(line).not.toHaveClass("flex-col");
    expect(line).not.toHaveClass("grid");
    expect(number.parentElement).toBe(line);
    expect(line).toContainElement(flags);
    expect(line).toContainElement(labels);
    // O botão de subtarefas também está na linha (não numa linha acima).
    expect(line).toContainElement(
      screen.getByRole("button", { name: "Mostrar 1 subtarefa de T-12" }),
    );
  });

  it("título com reticências, texto completo no title e no nome acessível", () => {
    const title = "Substituir o disjuntor geral do quadro de distribuição 3B";
    renderRow(row({ title }));
    const link = screen.getByRole("link", { name: title });
    expect(link).toHaveAttribute("title", title);
    expect(link).toHaveClass("truncate");
    expect(link).toHaveClass("min-w-32");
  });

  it("o título tem prioridade: largura mínima e etiquetas que cortam em vez de empurrar", () => {
    renderRow(
      row({
        title: "Substituir o disjuntor geral do quadro de distribuição",
        overdue: true,
        labels: [
          { id: "e1", name: "Cliente", color: "INFO" },
          { id: "e2", name: "Urgente", color: "DANGER" },
          { id: "e3", name: "Garantia", color: "NEUTRAL" },
        ],
      }),
    );
    const link = screen.getByRole("link", {
      name: /Substituir o disjuntor/,
    });
    expect(link).toHaveClass("min-w-32");
    const labels = screen.getByRole("list", { name: "Etiquetas de T-12" });
    expect(labels).toHaveClass("min-w-0", "max-w-1/3", "overflow-hidden");
    expect(link.parentElement).toHaveClass("overflow-hidden");
  });

  it("a coluna de seleção tem largura fixa (a coluna Tarefa fica em left-10)", () => {
    render(
      <table>
        <tbody>
          <TaskTableRows row={row()} projectId="p1" selectable />
        </tbody>
      </table>,
    );
    const cell = screen.getAllByRole("cell")[0];
    expect(cell).toHaveClass("w-10", "min-w-10", "left-0");
  });

  it("subtarefas continuam expansíveis em dois níveis", async () => {
    renderRow(
      row({
        subtasks: [
          row({
            id: "t2",
            number: 13,
            title: "Medir corrente",
            depth: 1,
            subtasks: [
              row({ id: "t3", number: 14, title: "Anotar", depth: 2 }),
            ],
          }),
        ],
      }),
    );
    expect(screen.queryByText("Medir corrente")).toBeNull();
    const first = screen.getByRole("button", {
      name: "Mostrar 1 subtarefa de T-12",
    });
    await userEvent.click(first);
    expect(first).toHaveAttribute("aria-expanded", "true");
    const second = screen.getByRole("button", {
      name: "Mostrar 1 subtarefa de T-13",
    });
    await userEvent.click(second);
    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(within(rows[2]).getByText("Anotar")).toBeInTheDocument();
    expect(rows[2]).toHaveAttribute("data-depth", "2");
  });

  it("a coluna Tarefa fica fixa na rolagem horizontal", () => {
    renderRow(row());
    const cell = screen
      .getByRole("link", { name: "Trocar disjuntor" })
      .closest("td");
    expect(cell).toHaveClass("sticky", "left-0", "bg-card");
  });
});

describe("data de conclusão (R7)", () => {
  const completed = {
    dueDate: "2026-03-10",
    completedOn: "2026-03-12",
    completedLate: true,
  };

  it("a linha mostra a data depois do vencimento e o selo de atraso", () => {
    renderRow(row(completed));
    const cells = screen.getAllByRole("cell");
    expect(cells.at(-2)).toHaveTextContent("10/03/2026");
    expect(cells.at(-1)).toHaveTextContent("12/03/2026");
    expect(screen.getByText("Concluída com atraso")).toBeInTheDocument();
  });

  it("em aberto, a coluna fica vazia e sem selo", () => {
    renderRow(row());
    expect(screen.getAllByRole("cell").at(-1)).toHaveTextContent("—");
    expect(screen.queryByText("Concluída com atraso")).toBeNull();
  });

  it("o cartão do celular também mostra o selo", () => {
    render(
      <ul>
        <TaskCard row={row(completed)} projectId="p1" />
      </ul>,
    );
    expect(screen.getByText("Concluída com atraso")).toBeInTheDocument();
  });
});

describe("sprint da tarefa", () => {
  const sprint = { id: "sp1", name: "Sprint 12", status: "ACTIVE" as const };

  it("a linha mostra a sprint, no mesmo contêiner de linha, com nome acessível", () => {
    renderRow(row({ sprint }));
    const badge = screen.getByText("Sprint 12");
    expect(badge.closest("[data-sprint]")).toHaveAccessibleName(
      "Sprint: Sprint 12",
    );
    const line = screen.getByRole("link", { name: "Trocar disjuntor" })
      .parentElement as HTMLElement;
    expect(line).toContainElement(badge);
  });

  it("sem sprint não há selo", () => {
    renderRow(row());
    expect(document.querySelector("[data-sprint]")).toBeNull();
  });

  it("o cartão do celular também mostra a sprint", () => {
    render(
      <ul>
        <TaskCard row={row({ sprint })} projectId="p1" />
      </ul>,
    );
    expect(screen.getByText("Sprint 12")).toBeInTheDocument();
  });

  it("subtarefa não leva o selo: a sprint é da tarefa principal", () => {
    renderRow(row({ depth: 1, number: 13, sprint }));
    expect(document.querySelector("[data-sprint]")).toBeNull();
  });
});

describe("avisos da página da sprint", () => {
  it("a linha avisa vencimento depois do fim da sprint e tarefa adicionada depois", () => {
    renderRow(row({ dueAfterSprintEnd: true, addedAfterStart: true }));
    expect(
      screen.getByText("Vence depois do fim da sprint"),
    ).toBeInTheDocument();
    expect(screen.getByText("Adicionada depois")).toBeInTheDocument();
  });

  it("o cartão do celular também mostra os avisos", () => {
    render(
      <ul>
        <TaskCard
          row={row({ dueAfterSprintEnd: true, addedAfterStart: true })}
          projectId="p1"
        />
      </ul>,
    );
    expect(
      screen.getByText("Vence depois do fim da sprint"),
    ).toBeInTheDocument();
    expect(screen.getByText("Adicionada depois")).toBeInTheDocument();
  });

  it("sem os marcadores, nenhum aviso aparece", () => {
    renderRow(row());
    expect(screen.queryByText("Vence depois do fim da sprint")).toBeNull();
    expect(screen.queryByText("Adicionada depois")).toBeNull();
  });
});
