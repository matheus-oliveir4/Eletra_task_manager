import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/(app)/inicio/page";
import ProfilePage from "@/app/(app)/perfil/page";

const requireUser = vi.fn();
vi.mock("@/server/auth/session", () => ({
  requireUser: () => requireUser(),
}));
vi.mock("@/server/auth/actions", () => ({
  updateProfileAction: vi.fn(async () => ({ status: "idle" })),
  changeOwnPasswordAction: vi.fn(async () => ({ status: "idle" })),
}));

const user = (overrides: Record<string, unknown> = {}) => ({
  id: "u1",
  name: "Maria Souza",
  displayUsername: "EL001",
  role: "MEMBER",
  status: "ACTIVE",
  organizationId: "o1",
  version: 2,
  organization: { name: "Eletra", timezone: "America/Sao_Paulo" },
  ...overrides,
});

beforeEach(() => {
  requireUser.mockReset();
});

describe("Início", () => {
  it("mostra h1 com o primeiro nome e h2 nos atalhos, sem Usuários para integrante", async () => {
    requireUser.mockResolvedValue(user());
    render(await HomePage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Olá, Maria" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Meu perfil" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Usuários" }),
    ).not.toBeInTheDocument();
  });

  it.each(["MASTER", "ADMIN", "MEMBER", "GUEST"])(
    "papel %s vê o atalho Projetos",
    async (role) => {
      requireUser.mockResolvedValue(user({ role }));
      render(await HomePage());
      expect(
        screen.getByRole("heading", { level: 2, name: "Projetos" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /Projetos/ })).toHaveAttribute(
        "href",
        "/projetos",
      );
    },
  );

  it.each(["MASTER", "ADMIN"])(
    "papel %s vê o atalho Usuários",
    async (role) => {
      requireUser.mockResolvedValue(user({ role }));
      render(await HomePage());
      expect(
        screen.getByRole("heading", { level: 2, name: "Usuários" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /Usuários/ })).toHaveAttribute(
        "href",
        "/admin/usuarios",
      );
    },
  );
});

describe("Meu perfil", () => {
  it("mostra h1, h2 das seções, matrícula e papel", async () => {
    requireUser.mockResolvedValue(user());
    render(await ProfilePage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Meu perfil" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Dados pessoais" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Senha" }),
    ).toBeInTheDocument();
    expect(screen.getByText("EL001")).toBeInTheDocument();
    expect(screen.getByText(/Integrante/)).toBeInTheDocument();
  });

  it("matrícula nula não deixa separador solto", async () => {
    requireUser.mockResolvedValue(user({ displayUsername: null }));
    render(await ProfilePage());
    const line = screen.getByText("Integrante");
    expect(line.textContent).toBe("Integrante");
    expect(screen.queryByText(/Matrícula/)).not.toBeInTheDocument();
  });
});
