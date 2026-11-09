import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import UsersPage from "@/app/(app)/admin/usuarios/page";
import Loading from "@/app/(app)/admin/usuarios/loading";

const requireUser = vi.fn();
const listUsers = vi.fn();
vi.mock("@/server/auth/session", () => ({ requireUser: () => requireUser() }));
vi.mock("@/server/users/queries", () => ({
  listUsers: (...args: unknown[]) => listUsers(...args),
  USER_LIST_LIMIT: 200,
}));
vi.mock("@/server/users/actions", () => ({
  createUserAction: vi.fn(),
  updateUserAction: vi.fn(),
  disableUserAction: vi.fn(),
  enableUserAction: vi.fn(),
  issueAccessLinkAction: vi.fn(),
  revokeAccessLinkAction: vi.fn(),
}));

const actor = {
  id: "u1",
  name: "Maria",
  role: "MASTER",
  status: "ACTIVE",
  organizationId: "o1",
  organization: { timezone: "America/Sao_Paulo" },
};

beforeEach(() => {
  requireUser.mockReset();
  listUsers.mockReset();
  requireUser.mockResolvedValue(actor);
  listUsers.mockResolvedValue({ rows: [], truncated: false });
});

describe("Administração de usuários", () => {
  it("mostra título e estado vazio para administrador", async () => {
    render(await UsersPage({ searchParams: Promise.resolve({}) }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Usuários" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Nenhum usuário cadastrado")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Novo usuário" }),
    ).toBeInTheDocument();
  });

  it("valida filtros antes da consulta e mostra vazio filtrado", async () => {
    render(
      await UsersPage({
        searchParams: Promise.resolve({
          q: "  Ana  ",
          role: ["ADMIN"],
          status: "OUTRO",
        }),
      }),
    );
    expect(listUsers).toHaveBeenCalledWith(
      expect.objectContaining({ role: "MASTER" }),
      { q: "Ana" },
    );
    expect(screen.getByText("Nenhum usuário encontrado")).toBeInTheDocument();
    expect(
      screen.getByRole("search", { name: "Filtrar usuários" }),
    ).toHaveAttribute("method", "get");
  });

  it("nega listagem a integrante sem consultar banco", async () => {
    requireUser.mockResolvedValue({ ...actor, role: "MEMBER" });
    render(await UsersPage({ searchParams: Promise.resolve({}) }));
    expect(
      screen.getByRole("heading", { level: 1, name: /não tem permissão/ }),
    ).toBeInTheDocument();
    expect(listUsers).not.toHaveBeenCalled();
  });

  it("mostra aviso de limite quando a consulta foi truncada", async () => {
    listUsers.mockResolvedValue({ rows: [], truncated: true });
    render(await UsersPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("note")).toHaveTextContent(
      "200 primeiros resultados",
    );
  });

  it("renderiza dados e oferece ações apenas nas linhas administráveis", async () => {
    const row = {
      id: "u2",
      name: "João Silva",
      matricula: "EL002",
      contactEmail: null,
      role: "MEMBER",
      status: "ACTIVE",
      version: 1,
      createdAt: new Date("2026-11-07T12:00:00Z"),
      latestLink: null,
      canManage: true,
    };
    listUsers.mockResolvedValue({
      rows: [
        row,
        {
          ...row,
          id: "u3",
          name: "Maria Master",
          role: "MASTER",
          canManage: false,
        },
      ],
      truncated: false,
    });
    render(await UsersPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getAllByText("João Silva")).toHaveLength(2);
    expect(
      screen.getAllByRole("button", { name: "Ações para João Silva" }),
    ).toHaveLength(2);
    expect(
      screen.queryByRole("button", { name: "Ações para Maria Master" }),
    ).toBeNull();
  });

  it("possui estado de carregamento acessível", () => {
    render(<Loading />);
    expect(screen.getByLabelText("Carregando usuários")).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });
});
