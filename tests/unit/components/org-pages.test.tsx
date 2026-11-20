import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TeamsPage from "@/app/(app)/admin/equipes/page";
import TeamsLoading from "@/app/(app)/admin/equipes/loading";
import TeamPage from "@/app/(app)/admin/equipes/[id]/page";
import SpacesPage from "@/app/(app)/admin/espacos/page";
import SpacesLoading from "@/app/(app)/admin/espacos/loading";
import SpacePage from "@/app/(app)/admin/espacos/[id]/page";
import { DomainError, NOT_FOUND_MESSAGE } from "@/server/errors";

const requireUser = vi.fn();
const listTeams = vi.fn();
const getTeamDetail = vi.fn();
const listSpaces = vi.fn();
const getSpaceDetail = vi.fn();
vi.mock("@/server/auth/session", () => ({ requireUser: () => requireUser() }));
vi.mock("@/server/teams/queries", () => ({
  listTeams: (...args: unknown[]) => listTeams(...args),
  getTeamDetail: (...args: unknown[]) => getTeamDetail(...args),
}));
vi.mock("@/server/spaces/queries", () => ({
  listSpaces: (...args: unknown[]) => listSpaces(...args),
  getSpaceDetail: (...args: unknown[]) => getSpaceDetail(...args),
}));
vi.mock("@/server/teams/actions", () => ({
  createTeamAction: vi.fn(),
  updateTeamAction: vi.fn(),
  disableTeamAction: vi.fn(),
  enableTeamAction: vi.fn(),
  addTeamMemberAction: vi.fn(),
  removeTeamMemberAction: vi.fn(),
}));
vi.mock("@/server/spaces/actions", () => ({
  createSpaceAction: vi.fn(),
  updateSpaceAction: vi.fn(),
  archiveSpaceAction: vi.fn(),
  restoreSpaceAction: vi.fn(),
  createFolderAction: vi.fn(),
  renameFolderAction: vi.fn(),
}));
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({
  notFound: () => notFound(),
  useRouter: () => ({ refresh: vi.fn() }),
}));

const actor = {
  id: "u1",
  name: "Ada",
  role: "ADMIN",
  status: "ACTIVE",
  organizationId: "o1",
  organization: { timezone: "America/Sao_Paulo" },
};
const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  for (const fn of [
    requireUser,
    listTeams,
    getTeamDetail,
    listSpaces,
    getSpaceDetail,
  ])
    fn.mockReset();
  notFound.mockClear();
  requireUser.mockResolvedValue(actor);
  listTeams.mockResolvedValue([]);
  listSpaces.mockResolvedValue([]);
});

describe("/admin/equipes", () => {
  it("mostra título, botão de criar e estado vazio", async () => {
    render(await TeamsPage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Equipes" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Nova equipe" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Nenhuma equipe ainda")).toBeInTheDocument();
  });

  it("lista equipes com link para o detalhe, contagem, situação e ações", async () => {
    listTeams.mockResolvedValue([
      {
        id: "t1",
        name: "Engenharia",
        description: null,
        disabled: true,
        memberCount: 3,
        version: 2,
      },
    ]);
    render(await TeamsPage());
    const links = screen.getAllByRole("link", { name: "Engenharia" });
    expect(links[0]).toHaveAttribute("href", "/admin/equipes/t1");
    expect(screen.getAllByText("Desativada").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/3 integrantes/).length).toBeGreaterThan(0);
    expect(
      screen.getAllByRole("button", { name: "Ações para Engenharia" }).length,
    ).toBeGreaterThan(0);
  });

  it.each(["MEMBER", "GUEST"])(
    "%s vê sem permissão, sem consultar",
    async (role) => {
      requireUser.mockResolvedValue({ ...actor, role });
      render(await TeamsPage());
      expect(
        screen.getByRole("heading", { level: 1, name: /não tem permissão/ }),
      ).toBeInTheDocument();
      expect(listTeams).not.toHaveBeenCalled();
    },
  );

  it("carregamento acessível", () => {
    render(<TeamsLoading />);
    expect(screen.getByLabelText("Carregando equipes")).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });
});

describe("/admin/equipes/[id]", () => {
  const detail = {
    id: "t1",
    name: "Engenharia",
    description: "Projetos elétricos",
    disabled: false,
    memberCount: 0,
    version: 1,
    members: [],
    candidates: [],
  };

  it("mostra o nome no h1, a descrição e a seção de integrantes", async () => {
    getTeamDetail.mockResolvedValue(detail);
    render(await TeamPage(params("t1")));
    expect(
      screen.getByRole("heading", { level: 1, name: "Engenharia" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Projetos elétricos")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Integrantes" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Equipes/ })).toHaveAttribute(
      "href",
      "/admin/equipes",
    );
    expect(getTeamDetail).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u1" }),
      "t1",
    );
  });

  it("equipe inexistente ou de outra organização responde 404", async () => {
    getTeamDetail.mockRejectedValue(
      new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE),
    );
    await expect(TeamPage(params("t9"))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("id inválido responde 404 sem consultar", async () => {
    await expect(TeamPage(params("x".repeat(65)))).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(getTeamDetail).not.toHaveBeenCalled();
  });

  it("outros erros não viram 404", async () => {
    getTeamDetail.mockRejectedValue(new Error("falha"));
    await expect(TeamPage(params("t1"))).rejects.toThrow("falha");
    expect(notFound).not.toHaveBeenCalled();
  });

  it("integrante vê sem permissão", async () => {
    requireUser.mockResolvedValue({ ...actor, role: "MEMBER" });
    render(await TeamPage(params("t1")));
    expect(
      screen.getByRole("heading", { level: 1, name: /não tem permissão/ }),
    ).toBeInTheDocument();
    expect(getTeamDetail).not.toHaveBeenCalled();
  });
});

describe("/admin/espacos", () => {
  it("mostra título, botão de criar e estado vazio", async () => {
    render(await SpacesPage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Espaços" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Novo espaço" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Nenhum espaço ainda")).toBeInTheDocument();
  });

  it("lista espaços com link, pastas e situação", async () => {
    listSpaces.mockResolvedValue([
      {
        id: "s1",
        name: "Obras",
        description: null,
        archived: true,
        folderCount: 1,
        version: 1,
      },
    ]);
    render(await SpacesPage());
    expect(screen.getAllByRole("link", { name: "Obras" })[0]).toHaveAttribute(
      "href",
      "/admin/espacos/s1",
    );
    expect(screen.getAllByText("Arquivado").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1 pasta$/).length).toBeGreaterThan(0);
  });

  it("integrante vê sem permissão", async () => {
    requireUser.mockResolvedValue({ ...actor, role: "MEMBER" });
    render(await SpacesPage());
    expect(
      screen.getByRole("heading", { level: 1, name: /não tem permissão/ }),
    ).toBeInTheDocument();
    expect(listSpaces).not.toHaveBeenCalled();
  });

  it("carregamento acessível", () => {
    render(<SpacesLoading />);
    expect(screen.getByLabelText("Carregando espaços")).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });
});

describe("/admin/espacos/[id]", () => {
  it("mostra o nome no h1 e a seção de pastas; arquivado avisa", async () => {
    getSpaceDetail.mockResolvedValue({
      id: "s1",
      name: "Obras",
      description: null,
      archived: true,
      folderCount: 0,
      version: 2,
      folders: [],
    });
    render(await SpacePage(params("s1")));
    expect(
      screen.getByRole("heading", { level: 1, name: "Obras" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Pastas" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Arquivado").length).toBeGreaterThan(0);
  });

  it("espaço inexistente responde 404", async () => {
    getSpaceDetail.mockRejectedValue(
      new DomainError("NOT_FOUND", NOT_FOUND_MESSAGE),
    );
    await expect(SpacePage(params("s9"))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("integrante vê sem permissão", async () => {
    requireUser.mockResolvedValue({ ...actor, role: "MEMBER" });
    render(await SpacePage(params("s1")));
    expect(
      screen.getByRole("heading", { level: 1, name: /não tem permissão/ }),
    ).toBeInTheDocument();
    expect(getSpaceDetail).not.toHaveBeenCalled();
  });
});
