import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TaskTable } from "@/components/tasks/task-table";
import type { TaskGroup, TaskRow } from "@/server/tasks/queries";

vi.mock("@/server/tasks/actions", () => ({
  quickCreateTaskAction: vi.fn(),
  batchUpdateAction: vi.fn(),
}));
vi.mock("@/server/tasks/workflow-actions", () => ({
  createFieldAction: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const todo = {
  id: "s1",
  name: "A fazer",
  color: "NEUTRAL" as const,
  category: "NOT_STARTED" as const,
};
const done = {
  id: "s2",
  name: "Concluída",
  color: "SUCCESS" as const,
  category: "DONE" as const,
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
      row({ id: "t2", number: 13, title: "Medir", status: done }),
      row({ id: "t3", number: 14, title: "Anotar", status: done }),
    ],
  },
  { key: "l2", label: "Obra", rows: [row({ id: "t4", number: 15 })] },
];

const lists = [
  { id: "l1", name: "Geral" },
  { id: "l2", name: "Obra" },
];

function table(props: Partial<Parameters<typeof TaskTable>[0]> = {}) {
  return render(
    <TaskTable
      projectId="p1"
      groups={groups}
      filtered={false}
      archived={false}
      canCreate
      lists={lists}
      groupBy="list"
      {...props}
    />,
  );
}

describe("TaskTable: grupos recolhíveis", () => {
  it("o botão recolhe e expande o grupo, com aria-expanded e aria-controls", async () => {
    table();
    const button = screen.getByRole("button", { name: "Grupo Geral" });
    expect(button).toHaveAttribute("aria-expanded", "true");
    const content = document.getElementById(
      button.getAttribute("aria-controls") as string,
    ) as HTMLElement;
    expect(content).toBeVisible();
    expect(
      within(within(content).getByRole("table")).getByRole("link", {
        name: "Trocar disjuntor",
      }),
    ).toBeInTheDocument();
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveAccessibleName("Grupo Geral");
    expect(content).not.toBeVisible();
    // O título do grupo continua existindo (foco e links usam o id).
    expect(
      screen.getByRole("heading", { level: 2, name: /Geral/ }),
    ).toHaveAttribute("id", "grupo-l1");
    await userEvent.click(button);
    expect(content).toBeVisible();
  });

  it("o cabeçalho mostra a quantidade e o progresso (concluídas/total)", () => {
    table();
    const geral = screen.getByRole("region", { name: /Geral/ });
    expect(within(geral).getByText("3 tarefas")).toBeInTheDocument();
    expect(within(geral).getByText("2 de 3 concluídas")).toBeInTheDocument();
    const obra = screen.getByRole("region", { name: /Obra/ });
    expect(within(obra).getByText("0 de 1 concluídas")).toBeInTheDocument();
  });
});

describe("TaskTable: criação rápida no rodapé", () => {
  it("agrupado por lista, cada grupo tem o rodapé ligado à sua lista", () => {
    table();
    // D3: uma criação na linha de rodapé da tabela e outra abaixo dos cartões (celular), ambas da mesma lista.
    const geral = screen.getByRole("region", { name: /Geral/ });
    const forms = within(geral).getAllByRole("form", {
      name: "Nova tarefa em Geral",
    });
    expect(forms).toHaveLength(2);
    expect(
      within(screen.getAllByRole("table")[0]).getAllByRole("form"),
    ).toHaveLength(1);
    for (const form of forms) {
      expect(
        (form.querySelector('input[name="listId"]') as HTMLInputElement).value,
      ).toBe("l1");
      expect(
        (form.querySelector('input[name="projectId"]') as HTMLInputElement)
          .value,
      ).toBe("p1");
    }
    const obra = screen.getByRole("region", { name: /Obra/ });
    const other = within(obra).getAllByRole("form", {
      name: "Nova tarefa em Obra",
    });
    expect(other).toHaveLength(2);
    expect(
      (other[0].querySelector('input[name="listId"]') as HTMLInputElement)
        .value,
    ).toBe("l2");
    // A criação rápida do topo não existe mais.
    expect(
      screen.queryByRole("form", { name: "Criação rápida de tarefa" }),
    ).toBeNull();
  });

  it("agrupado por status, sem rodapé", () => {
    table({ groupBy: "status" });
    expect(screen.queryByRole("form")).toBeNull();
  });

  it("sem canCreate e nas arquivadas, sem rodapé", () => {
    const { unmount } = table({ canCreate: false });
    expect(screen.queryByRole("form")).toBeNull();
    unmount();
    table({ archived: true });
    expect(screen.queryByRole("form")).toBeNull();
  });

  it("estado vazio sem filtro mostra a criação rápida completa, sem dizer 'acima'", () => {
    table({ groups: [] });
    expect(screen.getByText("Nenhuma tarefa ainda")).toBeInTheDocument();
    expect(screen.queryByText(/criação rápida acima/)).toBeNull();
    const form = screen.getByRole("form", { name: "Criação rápida de tarefa" });
    expect(within(form).getByLabelText("Lista")).toBeInTheDocument();
  });

  it("estado vazio com filtro, arquivadas ou sem permissão não mostra a criação", () => {
    const { unmount } = table({ groups: [], filtered: true });
    expect(screen.queryByRole("form")).toBeNull();
    unmount();
    const second = table({ groups: [], archived: true });
    expect(screen.queryByRole("form")).toBeNull();
    second.unmount();
    table({ groups: [], canCreate: false });
    expect(screen.queryByRole("form")).toBeNull();
  });
});

describe("TaskTable: densidade", () => {
  it("o contêiner leva data-densidade (confortável por padrão)", () => {
    table();
    expect(document.querySelector("[data-densidade]")).toHaveAttribute(
      "data-densidade",
      "confortavel",
    );
  });
});

describe("coluna Conclusão (R7)", () => {
  it("vem depois de Vencimento", () => {
    render(
      <TaskTable
        projectId="p1"
        groups={groups}
        filtered={false}
        archived={false}
        canCreate={false}
      />,
    );
    const headers = within(screen.getAllByRole("table")[0])
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    expect(headers.slice(-2)).toEqual(["Vencimento", "Conclusão"]);
  });
});

describe("botão de nova coluna no cabeçalho (R4)", () => {
  it("com a permissão, a tabela de cada grupo termina com o botão Nova coluna", () => {
    table({ canConfigureFields: true });
    const tables = screen.getAllByRole("table");
    expect(tables).toHaveLength(2);
    for (const each of tables) {
      const headers = within(each).getAllByRole("columnheader");
      expect(
        within(headers[headers.length - 1]).getByRole("button", {
          name: "Nova coluna",
        }),
      ).toBeInTheDocument();
    }
  });

  it("sem a permissão (padrão), não há botão nem cabeçalho a mais", () => {
    table();
    expect(screen.queryByRole("button", { name: "Nova coluna" })).toBeNull();
    const headers = within(screen.getAllByRole("table")[0]).getAllByRole(
      "columnheader",
    );
    expect(headers.map((header) => header.textContent)).toEqual([
      "Tarefa",
      "Status",
      "Responsável",
      "Prioridade",
      "Vencimento",
      "Conclusão",
    ]);
  });

  it("vem depois das colunas de campos", () => {
    table({
      canConfigureFields: true,
      columns: [
        {
          id: "f1",
          name: "Horas",
          type: "NUMBER",
          options: [],
        },
      ],
    });
    const headers = within(screen.getAllByRole("table")[0])
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    expect(headers.slice(-2)).toEqual(["Horas", "Nova coluna"]);
  });

  it("sem tarefas não há tabela, então não há botão", () => {
    table({ groups: [], canConfigureFields: true });
    expect(screen.queryByRole("button", { name: "Nova coluna" })).toBeNull();
  });
});
