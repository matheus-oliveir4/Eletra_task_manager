import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TasksPage, {
  generateMetadata as tasksMetadata,
} from "@/app/(app)/projetos/[id]/tarefas/page";
import TasksLoading from "@/app/(app)/projetos/[id]/tarefas/loading";
import NewTaskPage from "@/app/(app)/projetos/[id]/tarefas/nova/page";
import TaskPage, {
  generateMetadata as taskMetadata,
} from "@/app/(app)/projetos/[id]/tarefas/[numero]/page";
import TaskNotFound from "@/app/(app)/projetos/[id]/tarefas/[numero]/not-found";
import { TaskFilters } from "@/components/tasks/task-filters";
import { TaskTable } from "@/components/tasks/task-table";
import { parseTaskListFilters } from "@/lib/validation/tasks";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";
import type {
  TaskDetail,
  TaskListResult,
  TaskRow,
} from "@/server/tasks/queries";
import { chooseOption, fieldValue } from "../../support/choose";

const requireUser = vi.fn();
const listTasks = vi.fn();
const getTaskDetail = vi.fn();
const getTaskFormContext = vi.fn();
const getTaskTimeline = vi.fn();
const getProjectOverview = vi.fn();
vi.mock("@/server/auth/session", () => ({ requireUser: () => requireUser() }));
vi.mock("@/server/tasks/queries", () => ({
  TASK_LIST_LIMIT: 200,
  listTasks: (...args: unknown[]) => listTasks(...args),
  getTaskDetail: (...args: unknown[]) => getTaskDetail(...args),
  getTaskFormContext: (...args: unknown[]) => getTaskFormContext(...args),
}));
vi.mock("@/server/tasks/timeline", () => ({
  getTaskTimeline: (...args: unknown[]) => getTaskTimeline(...args),
}));
vi.mock("@/server/projects/queries", () => ({
  getProjectOverview: (...args: unknown[]) => getProjectOverview(...args),
}));
const getTaskAccess = vi.fn();
vi.mock("@/server/authz/task-access", () => ({
  getTaskAccess: (...args: unknown[]) => getTaskAccess(...args),
}));
vi.mock("@/server/tasks/actions", () => ({
  createTaskAction: vi.fn(),
  quickCreateTaskAction: vi.fn(),
  updateTaskAction: vi.fn(),
  assignTaskAction: vi.fn(),
  addCollaboratorAction: vi.fn(),
  removeCollaboratorAction: vi.fn(),
  addChecklistItemAction: vi.fn(),
  updateChecklistItemAction: vi.fn(),
  toggleChecklistItemAction: vi.fn(),
  removeChecklistItemAction: vi.fn(),
  reorderChecklistAction: vi.fn(),
  convertChecklistItemAction: vi.fn(),
  blockTaskAction: vi.fn(),
  unblockTaskAction: vi.fn(),
  archiveTaskAction: vi.fn(),
  restoreTaskAction: vi.fn(),
  changeTaskStatusAction: vi.fn(),
  changeTaskPriorityAction: vi.fn(),
  changeTaskDueDateAction: vi.fn(),
  setTaskLabelsAction: vi.fn(),
  setTaskFieldValueAction: vi.fn(),
  addDependencyAction: vi.fn(),
  removeDependencyAction: vi.fn(),
  duplicateTaskAction: vi.fn(),
  batchUpdateAction: vi.fn(),
}));
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({
  notFound: () => notFound(),
  useRouter: () => ({ refresh: vi.fn() }),
  unstable_rethrow: () => {},
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const actor = {
  id: "u1",
  role: "MEMBER",
  status: "ACTIVE",
  organizationId: "o1",
  organization: { name: "Eletra", timezone: "America/Sao_Paulo" },
};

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

function listResult(extra: Partial<TaskListResult> = {}): TaskListResult {
  return {
    project: { id: "p1", name: "Subestação Norte", archived: false },
    groups: [{ key: "l1", label: "Geral", rows: [row()] }],
    total: 1,
    truncated: false,
    members: [{ id: "u2", name: "Ana" }],
    statuses: [todo],
    columns: [],
    sums: { l1: {} },
    lists: [{ id: "l1", name: "Geral" }],
    sprints: [],
    labels: [],
    filterFields: [],
    canCreate: true,
    canBatch: false,
    canConfigureFields: false,
    ...extra,
  };
}

function detail(extra: Partial<TaskDetail> = {}): TaskDetail {
  return {
    id: "t1",
    number: 12,
    title: "Trocar disjuntor",
    description: "Painel 3",
    type: "FIX",
    acceptanceCriteria: null,
    priority: "HIGH",
    status: todo,
    list: { id: "l1", name: "Geral", archived: false },
    depth: 0,
    startDate: null,
    dueDate: "2026-12-10",
    estimateMinutes: 90,
    overdue: true,
    completedOn: null,
    completedLate: false,
    blocked: false,
    block: null,
    archived: null,
    version: 3,
    createdBy: { id: "u1", name: "Gina" },
    createdAt: new Date("2026-11-20T12:00:00Z"),
    updatedAt: new Date("2026-11-21T12:00:00Z"),
    assignee: { id: "u2", name: "Ana", hasAccess: true },
    collaborators: [],
    trail: [],
    subtasks: [],
    progress: {
      total: 0,
      byCategory: { NOT_STARTED: 0, IN_PROGRESS: 0, DONE: 0, CANCELED: 0 },
      overdue: 0,
      blocked: 0,
      estimateTotalMinutes: 0,
      estimateDoneMinutes: 0,
    },
    checklist: [],
    labels: [],
    labelOptions: [],
    fields: [],
    dependencies: [],
    dependencyOptions: [],
    sprint: {
      applicable: true,
      current: null,
      history: [],
      options: [],
      canChange: false,
    },
    project: { id: "p1", name: "Subestação Norte", archived: false },
    permission: { level: "EDIT", finance: false },
    statuses: [todo],
    lists: [{ id: "l1", name: "Geral" }],
    members: [{ id: "u2", name: "Ana" }],
    can: {
      update: true,
      progress: true,
      createSubtask: true,
      checklist: true,
      convertItem: true,
      archive: true,
      restore: false,
      labels: true,
      fields: true,
      dependencies: true,
      duplicate: true,
    },
    ...extra,
  };
}

const params = (id: string, numero?: string) => ({
  params: Promise.resolve({ id, numero: numero ?? "" }),
});
const search = (values: Record<string, string> = {}) => Promise.resolve(values);

beforeEach(() => {
  for (const fn of [
    requireUser,
    listTasks,
    getTaskDetail,
    getTaskFormContext,
    getTaskTimeline,
    getProjectOverview,
    getTaskAccess,
  ])
    fn.mockReset();
  notFound.mockClear();
  requireUser.mockResolvedValue(actor);
  listTasks.mockResolvedValue(listResult());
  getTaskTimeline.mockResolvedValue([]);
});

describe("TaskTable", () => {
  it("agrupa com cabeçalho e contagem; subtarefas abrem com aria-expanded", async () => {
    const tree = row({
      subtasks: [
        row({
          id: "t2",
          number: 13,
          title: "Medir corrente",
          depth: 1,
          overdue: true,
          subtasks: [row({ id: "t3", number: 14, title: "Anotar", depth: 2 })],
        }),
      ],
    });
    render(
      <TaskTable
        projectId="p1"
        groups={[{ key: "l1", label: "Geral", rows: [tree] }]}
        filtered={false}
        archived={false}
        canCreate
      />,
    );
    const group = screen.getByRole("region", { name: /Geral/ });
    expect(within(group).getByText("1 tarefa")).toBeInTheDocument();
    const table = within(group).getByRole("table");
    expect(
      within(table).getByRole("link", { name: "Trocar disjuntor" }),
    ).toHaveAttribute("href", "/projetos/p1/tarefas/12");
    expect(within(table).getByText("T-12")).toBeInTheDocument();
    expect(within(table).queryByText("Medir corrente")).toBeNull();
    const toggle = within(table).getByRole("button", {
      name: "Mostrar 1 subtarefa de T-12",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(within(table).getByText("Medir corrente")).toBeInTheDocument();
    expect(within(table).getByText("Atrasada")).toBeInTheDocument();
    await userEvent.click(
      within(table).getByRole("button", {
        name: "Mostrar 1 subtarefa de T-13",
      }),
    );
    expect(within(table).getByText("Anotar")).toBeInTheDocument();
    // Cartões do celular também existem, com o mesmo conteúdo.
    expect(
      within(group).getByRole("list", { name: "Geral" }),
    ).toBeInTheDocument();
  });

  it("mostra até três etiquetas na linha e o resto como +N (R2)", () => {
    const labels = ["Cliente", "Urgente", "Garantia", "Legado", "Piloto"].map(
      (name, index) => ({ id: `e${index}`, name, color: "NEUTRAL" as const }),
    );
    render(
      <TaskTable
        projectId="p1"
        groups={[
          {
            key: "l1",
            label: "Geral",
            rows: [row({ labels }), row({ id: "t9", number: 19 })],
          },
        ]}
        filtered={false}
        archived={false}
        canCreate
      />,
    );
    const table = screen.getByRole("table");
    const chips = within(table).getByRole("list", {
      name: "Etiquetas de T-12",
    });
    expect(within(chips).getByText("Cliente")).toBeInTheDocument();
    expect(within(chips).getByText("Garantia")).toBeInTheDocument();
    expect(within(chips).queryByText("Legado")).toBeNull();
    expect(within(chips).getByText("+2")).toHaveAttribute(
      "title",
      "Legado, Piloto",
    );
    expect(
      within(chips).getByText("Mais 2 etiquetas: Legado, Piloto"),
    ).toHaveClass("sr-only");
    // Sem etiquetas, sem lista vazia.
    expect(
      within(table).queryByRole("list", { name: "Etiquetas de T-19" }),
    ).toBeNull();
    // O cartão do celular mostra as mesmas etiquetas.
    const cards = screen.getByRole("list", { name: "Geral" });
    expect(
      within(cards).getByRole("list", { name: "Etiquetas de T-12" }),
    ).toBeInTheDocument();
  });

  it("estados vazios: sem tarefas, por filtro e arquivadas", () => {
    const empty = (props: {
      filtered: boolean;
      archived: boolean;
      canCreate: boolean;
    }) => render(<TaskTable projectId="p1" groups={[]} {...props} />).unmount;
    let unmount = empty({ filtered: false, archived: false, canCreate: true });
    expect(screen.getByText("Nenhuma tarefa ainda")).toBeInTheDocument();
    expect(screen.getByText(/campo abaixo/)).toBeInTheDocument();
    expect(
      screen.getByRole("form", { name: "Criação rápida de tarefa" }),
    ).toBeInTheDocument();
    unmount();
    unmount = empty({ filtered: true, archived: false, canCreate: true });
    expect(screen.getByText("Nenhuma tarefa encontrada")).toBeInTheDocument();
    unmount();
    empty({ filtered: false, archived: true, canCreate: false });
    expect(screen.getByText("Nenhuma tarefa arquivada")).toBeInTheDocument();
  });
});

describe("TaskFilters", () => {
  it("o filtro Sprint oferece Backlog e as sprints do projeto, com a atual marcada", async () => {
    render(
      <TaskFilters
        filters={parseTaskListFilters({ sprint: "sp2" })}
        lists={[{ id: "l1", name: "Geral" }]}
        statuses={[todo]}
        members={[]}
        sprints={[
          { id: "sp1", name: "Sprint 11" },
          { id: "sp2", name: "Sprint 12" },
        ]}
      />,
    );
    const select = within(
      screen.getByRole("search", { name: "Filtrar tarefas" }),
    ).getByLabelText("Sprint");
    expect(fieldValue(select)).toBe("sp2");
    await userEvent.click(select);
    expect(
      screen.getAllByRole("option").map((option) => option.textContent),
    ).toEqual(["Todas", "Backlog (sem sprint)", "Sprint 11", "Sprint 12"]);
  });

  it("mostra os filtros atuais com os nomes de parâmetro da URL", () => {
    render(
      <TaskFilters
        filters={parseTaskListFilters({
          q: "disjuntor",
          resp: "eu",
          lista: "l1",
          atrasadas: "1",
          agrupar: "status",
          de: "2026-12-01",
        })}
        lists={[{ id: "l1", name: "Geral" }]}
        statuses={[todo]}
        members={[{ id: "u2", name: "Ana" }]}
      />,
    );
    const form = screen.getByRole("search", { name: "Filtrar tarefas" });
    // A busca e o agrupamento saíram para a barra (task-toolbar.test.tsx); aqui só os ocultos que os mantêm.
    expect(
      (form.querySelector('input[name="q"]') as HTMLInputElement).value,
    ).toBe("disjuntor");
    expect(fieldValue(within(form).getByLabelText("Responsável"))).toBe("eu");
    expect(fieldValue(within(form).getByLabelText("Lista"))).toBe("l1");
    expect(within(form).getByLabelText("Vence a partir de")).toHaveValue(
      "2026-12-01",
    );
    expect(within(form).getByLabelText("Atrasadas")).toBeChecked();
    expect(within(form).getByLabelText("Bloqueadas")).not.toBeChecked();
    expect(
      within(form).getByLabelText("Aguardando dependência"),
    ).not.toBeChecked();
    const names = [...form.querySelectorAll("[name]")].map((el) =>
      el.getAttribute("name"),
    );
    expect(names.sort()).toEqual(
      [
        "q",
        "agrupar",
        "lista",
        "resp",
        "status",
        "prioridade",
        "de",
        "ate",
        "atrasadas",
        "bloqueadas",
        "aguardando",
        "sprint",
        "arquivadas",
      ].sort(),
    );
    // Os nomes enviados são os que parseTaskListFilters lê.
    expect(
      parseTaskListFilters(
        Object.fromEntries(new FormData(form as HTMLFormElement)),
      ),
    ).toMatchObject({ q: "disjuntor", assignee: "me", groupBy: "status" });
  });
});

describe("TaskFilters (etiquetas e campos)", () => {
  /** Como o navegador monta a URL do GET: chaves repetidas viram lista. */
  function query(form: HTMLFormElement) {
    const out: Record<string, string | string[]> = {};
    for (const [key, value] of new FormData(form)) {
      const text = String(value);
      const prev = out[key];
      out[key] =
        prev === undefined
          ? text
          : Array.isArray(prev)
            ? [...prev, text]
            : [prev, text];
    }
    return out;
  }

  it("mostra as escolhas atuais e envia etiqueta e campo.<id> que o parser lê (R2, R3)", async () => {
    render(
      <TaskFilters
        filters={parseTaskListFilters({
          etiqueta: ["e1", "e2"],
          "campo.c1": "o2",
          "campo.c3": "true",
        })}
        lists={[{ id: "l1", name: "Geral" }]}
        statuses={[todo]}
        members={[]}
        labels={[
          { id: "e1", name: "Cliente", color: "INFO" },
          { id: "e2", name: "Urgente", color: "DANGER" },
          { id: "e3", name: "Garantia", color: "NEUTRAL" },
        ]}
        fields={[
          {
            id: "c1",
            name: "Fase",
            type: "SINGLE_SELECT",
            options: [
              { id: "o1", label: "Piloto" },
              { id: "o2", label: "Produção" },
            ],
          },
          {
            id: "c2",
            name: "Regiões",
            type: "MULTI_SELECT",
            options: [{ id: "r1", label: "Norte" }],
          },
          { id: "c3", name: "Homologado", type: "CHECKBOX", options: [] },
        ]}
      />,
    );
    const form = screen.getByRole("search", { name: "Filtrar tarefas" });
    const group = within(form).getByRole("group", { name: "Etiquetas" });
    expect(
      within(group).getByRole("checkbox", { name: "Cliente" }),
    ).toBeChecked();
    expect(
      within(group).getByRole("checkbox", { name: "Urgente" }),
    ).toBeChecked();
    expect(
      within(group).getByRole("checkbox", { name: "Garantia" }),
    ).not.toBeChecked();
    expect(fieldValue(within(form).getByLabelText("Fase"))).toBe("o2");
    expect(fieldValue(within(form).getByLabelText("Regiões"))).toBe("");
    expect(
      within(form).getByRole("checkbox", { name: "Homologado" }),
    ).toBeChecked();

    await userEvent.click(
      within(group).getByRole("checkbox", { name: "Urgente" }),
    );
    await chooseOption(
      userEvent,
      within(form).getByLabelText("Regiões"),
      "Norte",
    );
    expect(parseTaskListFilters(query(form as HTMLFormElement))).toMatchObject({
      labelIds: ["e1"],
      fieldFilters: [
        { fieldId: "c1", value: "o2" },
        { fieldId: "c2", value: "r1" },
        { fieldId: "c3", value: "true" },
      ],
    });
  });

  it("sem etiquetas e sem campos filtráveis, nada novo aparece", () => {
    render(
      <TaskFilters
        filters={parseTaskListFilters({})}
        lists={[]}
        statuses={[todo]}
        members={[]}
        labels={[]}
        fields={[]}
      />,
    );
    expect(screen.queryByRole("group", { name: "Etiquetas" })).toBeNull();
  });
});

describe("/projetos/[id]/tarefas", () => {
  it("h1, criação rápida no rodapé do grupo, botão Nova tarefa e filtros validados", async () => {
    render(
      await TasksPage({
        ...params("p1"),
        searchParams: search({ q: " disjuntor ", prioridade: "XX" }),
      }),
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Tarefas" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Subestação Norte" }),
    ).toHaveAttribute("href", "/projetos/p1");
    expect(screen.getByRole("link", { name: "Nova tarefa" })).toHaveAttribute(
      "href",
      "/projetos/p1/tarefas/nova",
    );
    // Na tabela (rodapé) e abaixo dos cartões (celular).
    expect(
      screen.getAllByRole("form", { name: "Nova tarefa em Geral" }),
    ).toHaveLength(2);
    expect(
      screen.queryByRole("form", { name: "Criação rápida de tarefa" }),
    ).toBeNull();
    expect(listTasks).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u1" }),
      "p1",
      expect.objectContaining({ q: "disjuntor", groupBy: "list" }),
    );
    expect(listTasks.mock.calls[0][2]).not.toHaveProperty("priority");
  });

  it("filtro só por etiqueta ou campo conta como filtrado (estado vazio certo)", async () => {
    listTasks.mockResolvedValue(
      listResult({
        groups: [],
        total: 0,
        labels: [{ id: "e1", name: "Cliente", color: "INFO" }],
      }),
    );
    render(
      await TasksPage({
        ...params("p1"),
        searchParams: search({ etiqueta: "e1" }),
      }),
    );
    expect(screen.getByText("Nenhuma tarefa encontrada")).toBeInTheDocument();
    // Os filtros ficam no popover (fechado); o ativo aparece como chip removível.
    expect(
      screen.getByRole("link", { name: "Remover filtro Etiqueta: Cliente" }),
    ).toBeInTheDocument();
  });

  it("filtro Aguardando dependência conta como filtrado (D23)", async () => {
    listTasks.mockResolvedValue(listResult({ groups: [], total: 0 }));
    render(
      await TasksPage({
        ...params("p1"),
        searchParams: search({ aguardando: "1" }),
      }),
    );
    expect(screen.getByText("Nenhuma tarefa encontrada")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Remover filtro Aguardando dependência",
      }),
    ).toBeInTheDocument();
  });

  it("descrição só no estado vazio; projeto arquivado mantém o aviso compacto", async () => {
    const description = /Tarefas e subtarefas do projeto, com responsável/;
    render(await TasksPage({ ...params("p1"), searchParams: search() }));
    expect(screen.queryByText(description)).toBeNull();
    cleanup();
    listTasks.mockResolvedValue(listResult({ groups: [], total: 0 }));
    render(await TasksPage({ ...params("p1"), searchParams: search() }));
    expect(screen.getByText(description)).toBeInTheDocument();
    cleanup();
    listTasks.mockResolvedValue(
      listResult({
        project: { id: "p1", name: "Subestação Norte", archived: true },
      }),
    );
    render(await TasksPage({ ...params("p1"), searchParams: search() }));
    expect(
      screen.getByText("Projeto arquivado: as tarefas são só leitura."),
    ).toBeInTheDocument();
  });

  it("quem só vê não cria; corte de 200 avisa", async () => {
    listTasks.mockResolvedValue(
      listResult({ canCreate: false, truncated: true }),
    );
    render(await TasksPage({ ...params("p1"), searchParams: search() }));
    expect(screen.queryByRole("link", { name: "Nova tarefa" })).toBeNull();
    expect(
      screen.queryByRole("form", { name: "Nova tarefa em Geral" }),
    ).toBeNull();
    expect(screen.getByRole("note")).toHaveTextContent(
      "Mostrando as 200 primeiras tarefas",
    );
  });

  it("sem acesso é 404; id inválido não consulta", async () => {
    listTasks.mockRejectedValue(
      new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE),
    );
    await expect(
      TasksPage({ ...params("p1"), searchParams: search() }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    listTasks.mockClear();
    await expect(
      TasksPage({ ...params("x".repeat(65)), searchParams: search() }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(listTasks).not.toHaveBeenCalled();
  });

  it("título da página leva o nome do projeto; carregamento acessível", async () => {
    getProjectOverview.mockResolvedValue({ name: "Subestação Norte" });
    expect(
      await tasksMetadata({ ...params("p1"), searchParams: search() }),
    ).toEqual({
      title: "Tarefas — Subestação Norte",
    });
    render(<TasksLoading />);
    // Anunciado como status (mesmo padrão de perfil/loading.tsx), sem nome numa div genérica.
    expect(screen.getByRole("status")).toHaveTextContent("Carregando…");
  });
});

describe("/projetos/[id]/tarefas/nova", () => {
  const context = {
    project: { id: "p1", name: "Subestação Norte" },
    lists: [{ id: "l1", name: "Geral" }],
    members: [{ id: "u2", name: "Ana" }],
    parent: null,
    blockedReason: null,
  };

  it("mostra o formulário completo de tarefa principal", async () => {
    getTaskFormContext.mockResolvedValue(context);
    render(await NewTaskPage({ ...params("p1"), searchParams: search() }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Nova tarefa" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Lista")).toBeInTheDocument();
    expect(getTaskFormContext).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u1" }),
      "p1",
      null,
    );
  });

  it("subtarefa: lê ?pai, volta para a principal e explica o último nível", async () => {
    getTaskFormContext.mockResolvedValue({
      ...context,
      lists: [],
      parent: { number: 12, title: "Trocar disjuntor" },
    });
    render(
      await NewTaskPage({
        ...params("p1"),
        searchParams: search({ pai: "12" }),
      }),
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Nova subtarefa" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "T-12 · Trocar disjuntor" }),
    ).toHaveAttribute("href", "/projetos/p1/tarefas/12");
    expect(screen.queryByLabelText("Lista")).toBeNull();
    expect(getTaskFormContext.mock.calls[0][2]).toBe(12);

    getTaskFormContext.mockResolvedValue({
      ...context,
      parent: { number: 14, title: "Neta" },
      blockedReason: "lastLevel",
    });
    render(
      await NewTaskPage({
        ...params("p1"),
        searchParams: search({ pai: "14" }),
      }),
    );
    expect(
      screen.getByText("Esta tarefa já está no último nível de subtarefas"),
    ).toBeInTheDocument();
  });

  it("sem permissão mostra o aviso; ?pai inválido é 404", async () => {
    getTaskFormContext.mockResolvedValue({
      ...context,
      blockedReason: "forbidden",
    });
    render(await NewTaskPage({ ...params("p1"), searchParams: search() }));
    expect(
      screen.getByRole("heading", {
        name: "Você não tem permissão para acessar esta página",
      }),
    ).toBeInTheDocument();
    await expect(
      NewTaskPage({ ...params("p1"), searchParams: search({ pai: "T-1" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("/projetos/[id]/tarefas/[numero]", () => {
  it("h1 com número e título, selos, dados, subtarefas e linha do tempo", async () => {
    getTaskDetail.mockResolvedValue(detail());
    getTaskTimeline.mockResolvedValue([
      {
        id: "a1",
        at: new Date("2026-11-21T12:00:00Z"),
        actor: "Gina",
        summary: ["Status: A fazer → Em andamento"],
      },
    ]);
    render(await TaskPage(params("p1", "12")));
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "T-12 · Trocar disjuntor",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Atrasada").length).toBeGreaterThan(0);
    expect(
      within(screen.getByRole("banner")).getByText("Correção"),
    ).toBeInTheDocument();
    expect(screen.getByText("1,5 h")).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Descrição" })).getByText(
        "Painel 3",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Editar dados da tarefa")).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toBeInTheDocument();
    // Subtarefas e Atividade ficam em abas próprias (L6): só aparecem com `?aba=`.
    expect(screen.queryByRole("link", { name: /Nova subtarefa/ })).toBeNull();
    expect(screen.queryByText("Status: A fazer → Em andamento")).toBeNull();
    cleanup();
    render(
      await TaskPage({
        ...params("p1", "12"),
        searchParams: search({ aba: "subtarefas" }),
      }),
    );
    expect(
      screen.getByRole("link", { name: /Nova subtarefa/ }),
    ).toHaveAttribute("href", "/projetos/p1/tarefas/nova?pai=12");
    cleanup();
    render(
      await TaskPage({
        ...params("p1", "12"),
        searchParams: search({ aba: "atividade" }),
      }),
    );
    expect(
      screen.getByText("Status: A fazer → Em andamento"),
    ).toBeInTheDocument();
    expect(getTaskDetail).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u1" }),
      "p1",
      12,
    );
    expect(getTaskTimeline).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u1" }),
      "t1",
    );
  });

  it("mostra etiquetas no painel e a seção Campos com os valores (D25, D27)", async () => {
    getTaskDetail.mockResolvedValue(
      detail({
        labels: [{ id: "e1", name: "Cliente", color: "INFO", archived: false }],
        labelOptions: [
          { id: "e1", name: "Cliente", color: "INFO", archived: false },
        ],
        fields: [
          {
            id: "c1",
            name: "Custo",
            type: "NUMBER",
            active: true,
            value: { numberValue: "1250.75" },
            options: [],
          },
        ],
      }),
    );
    getTaskTimeline.mockResolvedValue([]);
    render(await TaskPage(params("p1", "12")));
    expect(
      within(
        screen.getByRole("list", { name: "Etiquetas da tarefa" }),
      ).getByText("Cliente"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Editar etiquetas" }),
    ).toBeInTheDocument();
    const fields = screen.getByRole("region", { name: "Campos" });
    expect(fields).toHaveTextContent("1.250,75");
    expect(
      within(fields).getByRole("button", { name: "Editar Custo" }),
    ).toBeInTheDocument();
  });

  it("dependência impeditiva pendente: aviso no topo, selo Aguardando e seção Dependências (D23)", async () => {
    getTaskDetail.mockResolvedValue(
      detail({
        dependencies: [
          {
            id: "d1",
            version: 1,
            relation: "waits",
            effect: "BLOCK_START",
            pending: true,
            removable: true,
            task: {
              id: "t9",
              number: 9,
              title: "Projeto elétrico",
              status: todo,
              archived: false,
            },
          },
        ],
        dependencyOptions: [{ id: "t30", number: 30, title: "Ensaio" }],
      }),
    );
    render(
      await TaskPage({
        ...params("p1", "12"),
        searchParams: search({ aba: "subtarefas" }),
      }),
    );
    expect(
      screen.getByRole("region", { name: "Aguardando dependência" }),
    ).toHaveTextContent(
      "Não pode começar enquanto T-9 não for concluída ou cancelada.",
    );
    expect(screen.getByText("Aguardando")).toBeInTheDocument();
    const section = screen.getByRole("region", { name: "Dependências" });
    expect(
      within(section).getByRole("link", { name: /Projeto elétrico/ }),
    ).toHaveAttribute("href", "/projetos/p1/tarefas/9");
    expect(
      within(section).getByRole("button", { name: "Adicionar dependência" }),
    ).toBeInTheDocument();
  });

  it("concluída mostra a data de conclusão e o selo de atraso (R7)", async () => {
    getTaskDetail.mockResolvedValue(
      detail({
        overdue: false,
        completedOn: "2026-12-12",
        completedLate: true,
      }),
    );
    getTaskTimeline.mockResolvedValue([]);
    render(await TaskPage(params("p1", "12")));
    expect(screen.getByText("Conclusão")).toBeInTheDocument();
    expect(screen.getByText("12/12/2026")).toBeInTheDocument();
    expect(screen.getByText("Concluída com atraso")).toBeInTheDocument();
  });

  it("em aberto não mostra a linha Conclusão (R7)", async () => {
    getTaskDetail.mockResolvedValue(detail());
    getTaskTimeline.mockResolvedValue([]);
    render(await TaskPage(params("p1", "12")));
    expect(screen.queryByText("Conclusão")).toBeNull();
  });

  it("sem campos no projeto não mostra a seção Campos", async () => {
    getTaskDetail.mockResolvedValue(detail());
    getTaskTimeline.mockResolvedValue([]);
    render(await TaskPage(params("p1", "12")));
    expect(screen.queryByRole("region", { name: "Campos" })).toBeNull();
    // Sem etiquetas, sem responsável, datas e estimativa: campos vazios recolhidos (L6).
    expect(screen.queryByText("Sem etiquetas.")).toBeNull();
    expect(
      screen.getByRole("button", { name: /Mostrar \d+ campos vazios/ }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("bloqueada mostra a faixa com desbloqueio; quem edita vê arquivar; arquivada oferece restaurar", async () => {
    getTaskDetail.mockResolvedValue(
      detail({
        blocked: true,
        block: {
          reason: "Aguardando peça",
          owner: null,
          at: new Date("2026-11-20T12:00:00Z"),
          by: "Caio",
        },
      }),
    );
    const { unmount } = render(await TaskPage(params("p1", "12")));
    expect(screen.getByRole("status").textContent).toContain("Aguardando peça");
    // O desbloqueio fica na seção do bloqueio, fora da região viva.
    expect(
      within(screen.getByRole("region", { name: "Bloqueada" })).getByRole(
        "button",
        { name: "Desbloquear" },
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Bloquear" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Arquivar tarefa" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Duplicar" })).toBeTruthy();
    unmount();

    getTaskDetail.mockResolvedValue(
      detail({
        archived: { at: new Date("2026-11-22T12:00:00Z"), by: "Gina" },
        can: {
          update: false,
          progress: false,
          createSubtask: false,
          checklist: false,
          convertItem: false,
          archive: false,
          restore: true,
          labels: false,
          fields: false,
          dependencies: false,
          duplicate: false,
        },
      }),
    );
    render(await TaskPage(params("p1", "12")));
    expect(
      screen.getByRole("button", { name: "Restaurar tarefa" }),
    ).toBeTruthy();
    for (const name of ["Bloquear", "Arquivar tarefa", "Duplicar"])
      expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("subtarefa mostra a trilha; somente leitura esconde edição, status e atribuição", async () => {
    getTaskDetail.mockResolvedValue(
      detail({
        list: null,
        depth: 1,
        trail: [{ number: 10, title: "Comissionamento" }],
        can: {
          update: false,
          progress: false,
          createSubtask: false,
          checklist: false,
          convertItem: false,
          archive: false,
          restore: false,
          labels: false,
          fields: false,
          dependencies: false,
          duplicate: false,
        },
        archived: { at: new Date("2026-11-22T12:00:00Z"), by: "Gina" },
      }),
    );
    render(await TaskPage(params("p1", "12")));
    const trail = screen.getByRole("navigation", { name: "Trilha" });
    expect(
      within(trail).getByRole("link", { name: /Comissionamento/ }),
    ).toHaveAttribute("href", "/projetos/p1/tarefas/10");
    expect(
      screen.getByText("Tarefa arquivada — somente leitura"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Editar dados da tarefa")).toBeNull();
    expect(screen.queryByLabelText("Status")).toBeNull();
    expect(
      screen.queryByLabelText("Responsável", { selector: "button" }),
    ).toBeNull();
    expect(screen.queryByRole("link", { name: /Nova subtarefa/ })).toBeNull();
  });

  it("número inválido é 404 sem consultar; sem acesso também é 404", async () => {
    await expect(TaskPage(params("p1", "T-12"))).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(getTaskDetail).not.toHaveBeenCalled();
    getTaskDetail.mockRejectedValue(
      new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE),
    );
    await expect(TaskPage(params("p1", "12"))).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    getTaskDetail.mockReset();
    getTaskDetail.mockResolvedValue(detail());
    getTaskTimeline.mockRejectedValue(
      new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE),
    );
    // A tarefa pode sumir entre o detalhe e a linha do tempo: segue 404, não o error.tsx.
    await expect(TaskPage(params("p1", "12"))).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    render(<TaskNotFound />);
    expect(
      screen.getByRole("heading", { name: "Tarefa não encontrada" }),
    ).toBeInTheDocument();
  });

  it("Detalhes traz o campo Sprint: a atual com link, ou Backlog; subtarefa não tem o campo", async () => {
    getTaskTimeline.mockResolvedValue([]);
    getTaskDetail.mockResolvedValue(
      detail({
        sprint: {
          applicable: true,
          current: { id: "sp1", name: "Sprint Alfa", status: "ACTIVE" },
          history: [],
          options: [],
          canChange: false,
        },
      }),
    );
    render(await TaskPage(params("p1", "12")));
    expect(screen.getByText("Sprint")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sprint Alfa" })).toHaveAttribute(
      "href",
      "/projetos/p1/sprints/sp1",
    );
    cleanup();
    getTaskDetail.mockResolvedValue(detail());
    render(await TaskPage(params("p1", "12")));
    expect(screen.getByText("Sprint")).toBeInTheDocument();
    expect(screen.getByText("Backlog")).toBeInTheDocument();
    cleanup();
    getTaskDetail.mockResolvedValue(
      detail({
        sprint: {
          applicable: false,
          current: null,
          history: [],
          options: [],
          canChange: false,
        },
      }),
    );
    render(await TaskPage(params("p1", "12")));
    expect(screen.queryByText("Sprint")).toBeNull();
  });

  it("título: número, tarefa e projeto; sem acesso ou número inválido, genérico", async () => {
    getTaskAccess.mockResolvedValue({
      task: { number: 12, title: "Trocar disjuntor" },
      project: { name: "Subestação Norte" },
    });
    expect(await taskMetadata(params("p1", "12"))).toEqual({
      title: "T-12 · Trocar disjuntor — Subestação Norte",
    });
    expect(getTaskAccess).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u1" }),
      "p1",
      12,
    );
    getTaskAccess.mockRejectedValue(
      new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE),
    );
    expect(await taskMetadata(params("p1", "12"))).toEqual({
      title: "Tarefa não encontrada",
    });
    getTaskAccess.mockClear();
    expect(await taskMetadata(params("p1", "abc"))).toEqual({
      title: "Tarefa não encontrada",
    });
    expect(getTaskAccess).not.toHaveBeenCalled();
  });
});
