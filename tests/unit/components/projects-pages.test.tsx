import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProjectsPage from "@/app/(app)/projetos/page";
import ProjectsLoading from "@/app/(app)/projetos/loading";
import NewProjectPage from "@/app/(app)/projetos/novo/page";
import ProjectPage, { generateMetadata } from "@/app/(app)/projetos/[id]/page";
import ProjectNotFound from "@/app/(app)/projetos/[id]/not-found";
import ProjectSettingsPage from "@/app/(app)/projetos/[id]/configuracoes/page";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";
import type { ProjectOverview, ProjectRow } from "@/server/projects/queries";
import { fieldValue, optionNames } from "../../support/choose";

const requireUser = vi.fn();
const listProjects = vi.fn();
const getProjectOverview = vi.fn();
const listActiveSpacesWithFolders = vi.fn();
const listManagerCandidates = vi.fn();
const listProjectShares = vi.fn();
const listWorkflow = vi.fn();
const listLabels = vi.fn();
const listFields = vi.fn();
const listCopyableFields = vi.fn();
const projectTaskSummary = vi.fn();
vi.mock("@/server/auth/session", () => ({ requireUser: () => requireUser() }));
vi.mock("@/server/projects/queries", () => ({
  PROJECT_LIST_LIMIT: 200,
  listProjects: (...args: unknown[]) => listProjects(...args),
  getProjectOverview: (...args: unknown[]) => getProjectOverview(...args),
  listManagerCandidates: (...args: unknown[]) => listManagerCandidates(...args),
}));
vi.mock("@/server/projects/shares", () => ({
  listProjectShares: (...args: unknown[]) => listProjectShares(...args),
}));
vi.mock("@/server/projects/share-actions", () => ({
  shareProjectAction: vi.fn(),
  updateShareAction: vi.fn(),
  revokeShareAction: vi.fn(),
}));
vi.mock("@/server/spaces/queries", () => ({
  listActiveSpacesWithFolders: (...args: unknown[]) =>
    listActiveSpacesWithFolders(...args),
}));
vi.mock("@/server/tasks/queries", () => ({
  projectTaskSummary: (...args: unknown[]) => projectTaskSummary(...args),
}));
vi.mock("@/server/tasks/workflow", () => ({
  listWorkflow: (...args: unknown[]) => listWorkflow(...args),
}));
vi.mock("@/server/tasks/labels", () => ({
  listLabels: (...args: unknown[]) => listLabels(...args),
}));
vi.mock("@/server/tasks/fields", () => ({
  listFields: (...args: unknown[]) => listFields(...args),
  listCopyableFields: (...args: unknown[]) => listCopyableFields(...args),
}));
vi.mock("@/server/tasks/workflow-actions", () => ({
  createStatusAction: vi.fn(),
  updateStatusAction: vi.fn(),
  removeStatusAction: vi.fn(),
  reorderStatusesAction: vi.fn(),
  createListAction: vi.fn(),
  updateListAction: vi.fn(),
  archiveListAction: vi.fn(),
  restoreListAction: vi.fn(),
  reorderListsAction: vi.fn(),
  createLabelAction: vi.fn(),
  updateLabelAction: vi.fn(),
  archiveLabelAction: vi.fn(),
  restoreLabelAction: vi.fn(),
  reorderLabelsAction: vi.fn(),
  createFieldAction: vi.fn(),
  updateFieldAction: vi.fn(),
  setFieldActiveAction: vi.fn(),
  reorderFieldsAction: vi.fn(),
  addOptionAction: vi.fn(),
  updateOptionAction: vi.fn(),
  archiveOptionAction: vi.fn(),
  restoreOptionAction: vi.fn(),
  reorderOptionsAction: vi.fn(),
  copyFieldsAction: vi.fn(),
}));
vi.mock("@/server/projects/actions", () => ({
  createProjectAction: vi.fn(),
  updateProjectAction: vi.fn(),
  changeProjectManagerAction: vi.fn(),
  archiveProjectAction: vi.fn(),
  restoreProjectAction: vi.fn(),
}));
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({
  notFound: () => notFound(),
  useRouter: () => ({ refresh: vi.fn() }),
  unstable_rethrow: vi.fn(),
}));

const actor = {
  id: "u1",
  name: "Bia",
  role: "MEMBER",
  status: "ACTIVE",
  organizationId: "o1",
  organization: { timezone: "America/Sao_Paulo" },
};
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const search = (values: Record<string, string> = {}) => ({
  searchParams: Promise.resolve(values),
});
const spaces = [
  { id: "s1", name: "Obras", folders: [{ id: "f1", name: "Fase 1" }] },
];

const row: ProjectRow = {
  id: "p1",
  name: "Subestação Norte",
  space: { id: "s1", name: "Obras" },
  folder: { id: "f1", name: "Fase 1" },
  manager: { id: "u2", name: "Ada Adm" },
  status: "IN_PROGRESS",
  priority: "CRITICAL",
  plannedEnd: "2026-06-30",
  archived: false,
};

function overview(extra: Partial<ProjectOverview> = {}): ProjectOverview {
  return {
    id: "p1",
    name: "Subestação Norte",
    description: "Ampliação da subestação",
    objective: null,
    scope: "Linha 1 e 2",
    status: "IN_PROGRESS",
    priority: "HIGH",
    plannedStart: "2026-01-05",
    plannedEnd: "2026-06-30",
    space: { id: "s1", name: "Obras", archived: false },
    folder: { id: "f1", name: "Fase 1" },
    manager: { id: "u2", name: "Ada Adm" },
    createdBy: { id: "u2", name: "Ada Adm" },
    createdAt: new Date("2026-01-02T12:00:00Z"),
    updatedAt: new Date("2026-01-03T12:00:00Z"),
    archived: null,
    version: 3,
    permission: { level: "EDIT", finance: false },
    canUpdate: true,
    canChangeManager: false,
    canShare: false,
    canRevoke: false,
    canArchive: false,
    canRestore: false,
    canConfigureTasks: false,
    ...extra,
  };
}

const viewOnly = {
  permission: { level: "VIEW" as const, finance: false },
  canUpdate: false,
};

beforeEach(() => {
  for (const fn of [
    requireUser,
    listProjects,
    getProjectOverview,
    listActiveSpacesWithFolders,
    listManagerCandidates,
    listProjectShares,
    listWorkflow,
    listLabels,
    listFields,
    listCopyableFields,
    projectTaskSummary,
  ])
    fn.mockReset();
  listLabels.mockResolvedValue([]);
  listFields.mockResolvedValue([]);
  listCopyableFields.mockResolvedValue([]);
  projectTaskSummary.mockResolvedValue({
    total: 3,
    byCategory: { NOT_STARTED: 1, IN_PROGRESS: 1, DONE: 0, CANCELED: 1 },
    overdue: 2,
    blocked: 0,
  });
  notFound.mockClear();
  requireUser.mockResolvedValue(actor);
  listProjects.mockResolvedValue({ rows: [], truncated: false, spaces: [] });
  listActiveSpacesWithFolders.mockResolvedValue(spaces);
  listManagerCandidates.mockResolvedValue([
    { id: "u3", name: "Caio", matricula: null },
  ]);
  listProjectShares.mockResolvedValue({
    active: [],
    revoked: [],
    candidates: { users: [], teams: [] },
    canShare: true,
    canRevoke: true,
    canGrantFinance: true,
  });
});

describe("/projetos", () => {
  it("mostra título, botão Novo projeto e estado vazio para quem pode criar", async () => {
    render(await ProjectsPage(search()));
    expect(
      screen.getByRole("heading", { level: 1, name: "Projetos" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Novo projeto" })).toHaveAttribute(
      "href",
      "/projetos/novo",
    );
    expect(screen.getByText("Nenhum projeto ainda")).toBeInTheDocument();
  });

  it("convidado não vê o botão e não consulta espaços", async () => {
    requireUser.mockResolvedValue({ ...actor, role: "GUEST" });
    render(await ProjectsPage(search()));
    expect(screen.queryByRole("link", { name: "Novo projeto" })).toBeNull();
    expect(listActiveSpacesWithFolders).not.toHaveBeenCalled();
    expect(
      screen.getByText(/quando alguém compartilhar um projeto com você/i),
    ).toBeInTheDocument();
  });

  it("sem espaço ativo, não oferece criar projeto", async () => {
    listActiveSpacesWithFolders.mockResolvedValue([]);
    render(await ProjectsPage(search()));
    expect(screen.queryByRole("link", { name: "Novo projeto" })).toBeNull();
  });

  it("passa os filtros validados ao serviço e mostra o estado vazio do filtro", async () => {
    render(
      await ProjectsPage(
        search({ q: " norte ", situacao: "XX", espaco: "s1" }),
      ),
    );
    expect(listProjects).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u1" }),
      { q: "norte", spaceId: "s1", archived: false },
    );
    expect(screen.getByText("Nenhum projeto encontrado")).toBeInTheDocument();
    expect(screen.getByLabelText("Buscar por nome")).toHaveValue("norte");
  });

  it("arquivados vazios têm mensagem própria", async () => {
    render(await ProjectsPage(search({ arquivados: "1" })));
    expect(screen.getByText("Nenhum projeto arquivado")).toBeInTheDocument();
    expect(screen.getByLabelText("Somente arquivados")).toBeChecked();
  });

  it("lista projetos com link, espaço, gestor, selos e término previsto", async () => {
    listProjects.mockResolvedValue({
      rows: [row],
      truncated: true,
      spaces: [{ id: "s1", name: "Obras" }],
    });
    render(await ProjectsPage(search()));
    const links = screen.getAllByRole("link", { name: "Subestação Norte" });
    expect(links[0]).toHaveAttribute("href", "/projetos/p1");
    expect(screen.getAllByText("Em andamento").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Crítica/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/30\/06\/2026/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Ada Adm/).length).toBeGreaterThan(0);
    expect(screen.getByRole("note")).toHaveTextContent(/200 primeiros/);
  });

  it("o filtro de espaço oferece só os espaços devolvidos pelo serviço (D11)", async () => {
    listProjects.mockResolvedValue({
      rows: [row],
      truncated: false,
      spaces: [{ id: "s1", name: "Obras" }],
    });
    render(await ProjectsPage(search()));
    expect(
      await optionNames(userEvent, screen.getByLabelText("Espaço")),
    ).toEqual(["Todos", "Obras"]);
  });

  it("carregamento acessível", () => {
    render(<ProjectsLoading />);
    expect(screen.getByLabelText("Carregando projetos")).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });
});

describe("/projetos/novo", () => {
  it("mostra o formulário com os espaços ativos", async () => {
    render(await NewProjectPage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Novo projeto" }),
    ).toBeInTheDocument();
    expect(fieldValue(screen.getByLabelText("Espaço"))).toBe("s1");
    expect(
      screen.getByRole("button", { name: "Criar projeto" }),
    ).toBeInTheDocument();
  });

  it("convidado vê sem permissão, sem consultar", async () => {
    requireUser.mockResolvedValue({ ...actor, role: "GUEST" });
    render(await NewProjectPage());
    expect(
      screen.getByRole("heading", { level: 1, name: /não tem permissão/ }),
    ).toBeInTheDocument();
    expect(listActiveSpacesWithFolders).not.toHaveBeenCalled();
  });

  it("sem espaço ativo explica que um adm precisa criar um espaço", async () => {
    listActiveSpacesWithFolders.mockResolvedValue([]);
    render(await NewProjectPage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Novo projeto" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Nenhum espaço disponível")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Criar projeto" })).toBeNull();
  });
});

describe("/projetos/[id]", () => {
  it("mostra o nome no h1, selos, dados, nível de acesso e link de configurações", async () => {
    getProjectOverview.mockResolvedValue(overview());
    render(await ProjectPage(params("p1")));
    expect(
      screen.getByRole("heading", { level: 1, name: "Subestação Norte" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Em andamento")).toBeInTheDocument();
    expect(screen.getByText(/Alta/)).toBeInTheDocument();
    expect(screen.getByText("Ampliação da subestação")).toBeInTheDocument();
    expect(screen.getByText("Obras")).toBeInTheDocument();
    expect(screen.getByText("Fase 1")).toBeInTheDocument();
    expect(screen.getAllByText("Ada Adm").length).toBeGreaterThan(0);
    expect(screen.getByText("05/01/2026")).toBeInTheDocument();
    expect(screen.getByText(/Seu acesso: Editar/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Configurações/ })).toHaveAttribute(
      "href",
      "/projetos/p1/configuracoes",
    );
    expect(screen.getByRole("link", { name: /Projetos/ })).toHaveAttribute(
      "href",
      "/projetos",
    );
    expect(getProjectOverview).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u1" }),
      "p1",
    );
  });

  it("AC-06: mostra o cartão Tarefas com as contagens e os links para a lista", async () => {
    getProjectOverview.mockResolvedValue(overview(viewOnly));
    render(await ProjectPage(params("p1")));
    const card = screen.getByRole("region", { name: /Tarefas/ });
    expect(within(card).getByText("3 ativas")).toBeInTheDocument();
    const stat = (label: string) =>
      within(card).getByText(label).nextElementSibling?.textContent;
    expect(stat("Não iniciado")).toBe("1");
    expect(stat("Em execução")).toBe("1");
    expect(stat("Cancelado")).toBe("1");
    expect(stat("Atrasadas")).toBe("2");
    expect(
      within(card).getByRole("link", { name: /Ver tarefas/ }),
    ).toHaveAttribute("href", "/projetos/p1/tarefas");
    expect(screen.getByRole("link", { name: /^Tarefas$/ })).toHaveAttribute(
      "href",
      "/projetos/p1/tarefas",
    );
    expect(projectTaskSummary).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u1" }),
      "p1",
    );
  });

  it("quem só vê não recebe o link de configurações", async () => {
    getProjectOverview.mockResolvedValue(overview(viewOnly));
    render(await ProjectPage(params("p1")));
    expect(screen.queryByRole("link", { name: /Configurações/ })).toBeNull();
    expect(screen.getByText(/Seu acesso: Ver/)).toBeInTheDocument();
  });

  it("arquivado: quem pode restaurar vê o botão Restaurar; quem só vê, não", async () => {
    const archived = {
      archived: { at: new Date("2026-02-10T13:00:00Z"), by: "Ada Adm" },
      canUpdate: false,
    };
    getProjectOverview.mockResolvedValue(
      overview({
        ...archived,
        permission: { level: "ADMIN", finance: true },
        canRestore: true,
      }),
    );
    const { unmount } = render(await ProjectPage(params("p1")));
    expect(
      screen.getByRole("button", { name: "Restaurar projeto" }),
    ).toBeInTheDocument();
    unmount();
    getProjectOverview.mockResolvedValue(
      overview({ ...archived, ...viewOnly }),
    );
    render(await ProjectPage(params("p1")));
    expect(
      screen.queryByRole("button", { name: "Restaurar projeto" }),
    ).toBeNull();
  });

  it("arquivado mostra a faixa de somente leitura com quem e quando", async () => {
    getProjectOverview.mockResolvedValue(
      overview({
        archived: { at: new Date("2026-02-10T13:00:00Z"), by: "Ada Adm" },
        canUpdate: false,
      }),
    );
    render(await ProjectPage(params("p1")));
    expect(
      screen.getByText("Projeto arquivado — somente leitura"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Arquivado por Ada Adm em 10\/02\/2026/),
    ).toBeInTheDocument();
  });

  it("sem acesso ou inexistente responde 404", async () => {
    getProjectOverview.mockRejectedValue(
      new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE),
    );
    await expect(ProjectPage(params("p9"))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("id inválido responde 404 sem consultar", async () => {
    await expect(ProjectPage(params("x".repeat(65)))).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(getProjectOverview).not.toHaveBeenCalled();
  });

  it("outros erros não viram 404", async () => {
    getProjectOverview.mockRejectedValue(new Error("falha"));
    await expect(ProjectPage(params("p1"))).rejects.toThrow("falha");
    expect(notFound).not.toHaveBeenCalled();
  });

  it("o título só revela o nome depois da checagem de acesso", async () => {
    getProjectOverview.mockResolvedValue(overview());
    expect(await generateMetadata(params("p1"))).toEqual({
      title: "Subestação Norte",
    });
    getProjectOverview.mockRejectedValue(
      new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE),
    );
    expect(await generateMetadata(params("p9"))).toEqual({
      title: "Projeto não encontrado",
    });
    getProjectOverview.mockClear();
    expect(await generateMetadata(params("x".repeat(65)))).toEqual({
      title: "Projeto não encontrado",
    });
    expect(getProjectOverview).not.toHaveBeenCalled();
  });

  it("not-found dentro do shell repete a mensagem da 404", () => {
    render(<ProjectNotFound />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Página não encontrada" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Projetos/ })).toHaveAttribute(
      "href",
      "/projetos",
    );
  });
});

describe("/projetos/[id]/configuracoes", () => {
  const workflow = {
    statuses: [
      {
        id: "st1",
        name: "A fazer",
        color: "NEUTRAL",
        category: "NOT_STARTED",
        position: 0,
        version: 1,
        taskCount: 2,
      },
    ],
    lists: [
      {
        id: "l1",
        name: "Geral",
        position: 0,
        version: 1,
        archived: false,
        activeTaskCount: 2,
      },
    ],
  };

  it("quem administra vê as seções Status e Listas, editáveis", async () => {
    getProjectOverview.mockResolvedValue(
      overview({
        permission: { level: "ADMIN", finance: true },
        canConfigureTasks: true,
      }),
    );
    listWorkflow.mockResolvedValue(workflow);
    render(await ProjectSettingsPage(params("p1")));
    expect(listWorkflow).toHaveBeenCalledWith(actor, "p1");
    expect(
      screen.getByRole("heading", { level: 2, name: "Status das tarefas" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Listas" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Novo status")).toBeInTheDocument();
    expect(screen.getByLabelText("Nova lista")).toBeInTheDocument();
  });

  it("quem administra vê Etiquetas e Campos personalizados, editáveis, com copiar (D25, D29)", async () => {
    getProjectOverview.mockResolvedValue(
      overview({
        permission: { level: "ADMIN", finance: true },
        canConfigureTasks: true,
      }),
    );
    listWorkflow.mockResolvedValue(workflow);
    listCopyableFields.mockResolvedValue([
      {
        id: "p2",
        name: "Outro",
        fields: [{ id: "x1", name: "Fase", type: "TEXT", options: [] }],
      },
    ]);
    render(await ProjectSettingsPage(params("p1")));
    expect(listLabels).toHaveBeenCalledWith(actor, "p1");
    expect(listFields).toHaveBeenCalledWith(actor, "p1");
    expect(listCopyableFields).toHaveBeenCalledWith(actor, "p1");
    expect(
      screen.getByRole("heading", { level: 2, name: "Etiquetas" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Campos personalizados" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Nova etiqueta")).toBeInTheDocument();
    expect(screen.getByLabelText("Novo campo")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copiar de outro projeto" }),
    ).toBeInTheDocument();
  });

  it("arquivado com Administrar vê Etiquetas e Campos só leitura, sem buscar origens para copiar", async () => {
    getProjectOverview.mockResolvedValue(
      overview({
        permission: { level: "ADMIN", finance: true },
        archived: { at: new Date("2026-02-10T13:00:00Z"), by: "Ada Adm" },
        canUpdate: false,
        canRestore: true,
      }),
    );
    listWorkflow.mockResolvedValue(workflow);
    render(await ProjectSettingsPage(params("p1")));
    expect(screen.getByText("Etiquetas")).toBeInTheDocument();
    expect(screen.getByText("Campos personalizados")).toBeInTheDocument();
    expect(screen.queryByLabelText("Nova etiqueta")).toBeNull();
    expect(screen.queryByLabelText("Novo campo")).toBeNull();
    expect(listCopyableFields).not.toHaveBeenCalled();
  });

  it("Editar não vê Status e Listas; arquivado com Administrar vê só leitura", async () => {
    getProjectOverview.mockResolvedValue(overview());
    const { unmount } = render(await ProjectSettingsPage(params("p1")));
    expect(screen.queryByText("Status das tarefas")).toBeNull();
    expect(listWorkflow).not.toHaveBeenCalled();
    expect(listLabels).not.toHaveBeenCalled();
    expect(listFields).not.toHaveBeenCalled();
    unmount();
    getProjectOverview.mockResolvedValue(
      overview({
        permission: { level: "ADMIN", finance: true },
        archived: { at: new Date("2026-02-10T13:00:00Z"), by: "Ada Adm" },
        canUpdate: false,
        canRestore: true,
      }),
    );
    listWorkflow.mockResolvedValue(workflow);
    render(await ProjectSettingsPage(params("p1")));
    expect(screen.getByText("Status das tarefas")).toBeInTheDocument();
    expect(screen.queryByLabelText("Novo status")).toBeNull();
    expect(screen.queryByRole("button", { name: /Editar A fazer/ })).toBeNull();
  });

  it("quem edita vê o formulário preenchido", async () => {
    getProjectOverview.mockResolvedValue(overview());
    render(await ProjectSettingsPage(params("p1")));
    expect(
      screen.getByRole("heading", { level: 1, name: /Configurações/ }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveValue("Subestação Norte");
    expect(
      screen.getByRole("button", { name: "Salvar alterações" }),
    ).toBeInTheDocument();
  });

  it("espaço atual arquivado continua como opção", async () => {
    getProjectOverview.mockResolvedValue(
      overview({
        space: { id: "s9", name: "Antigo", archived: true },
        folder: null,
      }),
    );
    render(await ProjectSettingsPage(params("p1")));
    expect(fieldValue(screen.getByLabelText("Espaço"))).toBe("s9");
    expect(screen.getByLabelText("Espaço")).toHaveTextContent(
      "Antigo (arquivado)",
    );
  });

  it("quem só vê recebe sem permissão", async () => {
    getProjectOverview.mockResolvedValue(overview(viewOnly));
    render(await ProjectSettingsPage(params("p1")));
    expect(
      screen.getByRole("heading", { level: 1, name: /não tem permissão/ }),
    ).toBeInTheDocument();
    expect(listActiveSpacesWithFolders).not.toHaveBeenCalled();
  });

  it("projeto arquivado: aviso de somente leitura, sem formulário", async () => {
    getProjectOverview.mockResolvedValue(
      overview({
        archived: { at: new Date("2026-02-10T13:00:00Z"), by: "Ada Adm" },
        canUpdate: false,
      }),
    );
    render(await ProjectSettingsPage(params("p1")));
    expect(
      screen.getByText("Projeto arquivado — somente leitura"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Salvar alterações" }),
    ).toBeNull();
  });

  it("quem só edita não vê gestor nem compartilhamento e não consulta", async () => {
    getProjectOverview.mockResolvedValue(overview());
    render(await ProjectSettingsPage(params("p1")));
    expect(
      screen.queryByRole("heading", { level: 2, name: "Gestor" }),
    ).toBeNull();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Compartilhamento" }),
    ).toBeNull();
    expect(listManagerCandidates).not.toHaveBeenCalled();
    expect(listProjectShares).not.toHaveBeenCalled();
  });

  it("quem administra vê as seções Gestor e Compartilhamento", async () => {
    getProjectOverview.mockResolvedValue(
      overview({
        permission: { level: "ADMIN", finance: true },
        canChangeManager: true,
        canShare: true,
        canRevoke: true,
      }),
    );
    render(await ProjectSettingsPage(params("p1")));
    expect(
      screen.getByRole("heading", { level: 2, name: "Gestor" }),
    ).toBeInTheDocument();
    expect(fieldValue(screen.getByLabelText("Novo gestor"))).toBe("u3");
    expect(
      screen.getByRole("heading", { level: 2, name: "Compartilhamento" }),
    ).toBeInTheDocument();
    expect(listManagerCandidates).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u1" }),
      "p1",
    );
    expect(listProjectShares).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u1" }),
      "p1",
    );
  });

  it("arquivado: quem administra ainda revoga, sem trocar gestor", async () => {
    getProjectOverview.mockResolvedValue(
      overview({
        archived: { at: new Date("2026-02-10T13:00:00Z"), by: "Ada Adm" },
        permission: { level: "ADMIN", finance: true },
        canUpdate: false,
        canRevoke: true,
      }),
    );
    listProjectShares.mockResolvedValue({
      active: [],
      revoked: [],
      candidates: { users: [], teams: [] },
      canShare: false,
      canRevoke: true,
      canGrantFinance: false,
    });
    render(await ProjectSettingsPage(params("p1")));
    expect(
      screen.getByRole("heading", { level: 2, name: "Compartilhamento" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Gestor" }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Compartilhar" })).toBeNull();
  });

  it("quem administra vê a seção Arquivamento com o botão Arquivar", async () => {
    getProjectOverview.mockResolvedValue(
      overview({
        permission: { level: "ADMIN", finance: true },
        canArchive: true,
      }),
    );
    render(await ProjectSettingsPage(params("p1")));
    expect(
      screen.getByRole("heading", { level: 2, name: "Arquivamento" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Arquivar projeto" }),
    ).toBeInTheDocument();
  });

  it("quem só edita não vê Arquivamento", async () => {
    getProjectOverview.mockResolvedValue(overview());
    render(await ProjectSettingsPage(params("p1")));
    expect(
      screen.queryByRole("heading", { level: 2, name: "Arquivamento" }),
    ).toBeNull();
  });

  it("arquivado: quem pode restaurar vê Restaurar nas configurações", async () => {
    getProjectOverview.mockResolvedValue(
      overview({
        archived: { at: new Date("2026-02-10T13:00:00Z"), by: "Ada Adm" },
        permission: { level: "ADMIN", finance: true },
        canUpdate: false,
        canRevoke: true,
        canRestore: true,
      }),
    );
    render(await ProjectSettingsPage(params("p1")));
    expect(
      screen.getByRole("heading", { level: 2, name: "Arquivamento" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Restaurar projeto" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Arquivar projeto" }),
    ).toBeNull();
  });

  it("sem acesso responde 404", async () => {
    getProjectOverview.mockRejectedValue(
      new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE),
    );
    await expect(ProjectSettingsPage(params("p9"))).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
  });
});
