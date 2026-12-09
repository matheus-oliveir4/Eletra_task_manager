import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/app-shell/app-shell";
import type { CurrentUser } from "@/server/auth/session";

vi.mock("next/navigation", () => ({
  usePathname: () => "/inicio",
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt }: { alt: string }) => <img src="" alt={alt} />,
}));
vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "system", setTheme: vi.fn() }),
}));
vi.mock("@/server/auth/actions", () => ({ signOutAction: vi.fn() }));

const user: CurrentUser = {
  id: "u1",
  name: "Maria Souza",
  displayUsername: "EL001",
  role: "ADMIN",
  status: "ACTIVE",
  organizationId: "o1",
  version: 1,
  organization: { name: "Eletra", timezone: "America/Sao_Paulo" },
};

afterEach(() => {
  document.cookie = "eletra-barra=; path=/; max-age=0";
});

describe("AppShell", () => {
  it("tem um único main#conteudo, navegação rotulada e o menu do usuário", () => {
    render(
      <AppShell user={user} canManageUsers>
        <h1>Conteúdo</h1>
      </AppShell>,
    );
    const mains = screen.getAllByRole("main");
    expect(mains).toHaveLength(1);
    expect(mains[0]).toHaveAttribute("id", "conteudo");
    expect(mains[0]).toHaveAttribute("tabindex", "-1");
    expect(
      within(mains[0]).getByRole("heading", { name: "Conteúdo" }),
    ).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Principal" });
    expect(within(nav).getByRole("link", { name: "Usuários" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "MS Maria Souza — menu do usuário" }),
    ).toBeInTheDocument();
    expect(mains[0]).not.toContainElement(nav);
  });

  it("a barra lateral mostra a marca com o nome acessível Eletra Task Manager", () => {
    render(
      <AppShell user={user} canManageUsers>
        <p>x</p>
      </AppShell>,
    );
    const aside = screen.getByRole("complementary");
    expect(
      within(aside).getByRole("img", { name: "Eletra" }),
    ).toBeInTheDocument();
    expect(aside).toHaveTextContent("Task Manager");
  });

  it("tem o botão da busca rápida na barra superior (R8)", () => {
    render(
      <AppShell user={user} canManageUsers>
        <p>x</p>
      </AppShell>,
    );
    expect(screen.getByRole("banner")).toContainElement(
      screen.getByRole("button", { name: "Busca rápida (Ctrl+K)" }),
    );
  });

  it("repassa a gestão da organização ao menu", () => {
    render(
      <AppShell user={user} canManageUsers canManageOrg>
        <p>x</p>
      </AppShell>,
    );
    const nav = screen.getByRole("navigation", { name: "Principal" });
    expect(within(nav).getByRole("link", { name: "Equipes" })).toBeVisible();
    expect(within(nav).getByRole("link", { name: "Espaços" })).toBeVisible();
  });

  it("não mostra Usuários sem permissão", () => {
    render(
      <AppShell user={user} canManageUsers={false}>
        <p>x</p>
      </AppShell>,
    );
    expect(screen.queryByRole("link", { name: "Usuários" })).toBeNull();
  });

  it("o main não limita a largura (cada página escolhe pelo PageContainer)", () => {
    render(
      <AppShell user={user} canManageUsers>
        <p>x</p>
      </AppShell>,
    );
    const main = screen.getByRole("main");
    expect(main.className).not.toMatch(/max-w-/);
    expect(main).toHaveClass("px-4", "md:px-6");
  });

  it("por padrão a barra está aberta, com o nome e o botão Recolher", () => {
    render(
      <AppShell user={user} canManageUsers>
        <p>x</p>
      </AppShell>,
    );
    const aside = screen.getByRole("complementary");
    expect(aside).toHaveTextContent("Task Manager");
    const toggle = within(aside).getByRole("button", {
      name: "Recolher barra lateral",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute("aria-controls", aside.id);
    expect(aside.id).not.toBe("");
  });

  it("com barra=recolhida mostra só ícones, com nome acessível em cada item", () => {
    render(
      <AppShell user={user} canManageUsers canManageOrg sidebar="recolhida">
        <p>x</p>
      </AppShell>,
    );
    const aside = screen.getByRole("complementary");
    expect(aside).not.toHaveTextContent("Task Manager");
    expect(
      within(aside).getByRole("img", { name: "Eletra" }),
    ).toBeInTheDocument();
    const nav = within(aside).getByRole("navigation", { name: "Principal" });
    for (const name of ["Início", "Projetos", "Usuários", "Equipes", "Espaços"])
      expect(within(nav).getByRole("link", { name })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Início" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const toggle = within(aside).getByRole("button", {
      name: "Expandir barra lateral",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).not.toHaveAttribute("aria-pressed");
  });

  it("clicar no botão alterna nome, aria-expanded e grava o cookie", async () => {
    render(
      <AppShell user={user} canManageUsers>
        <p>x</p>
      </AppShell>,
    );
    const aside = screen.getByRole("complementary");
    await userEvent.click(
      within(aside).getByRole("button", { name: "Recolher barra lateral" }),
    );
    const expand = within(aside).getByRole("button", {
      name: "Expandir barra lateral",
    });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    expect(expand).toHaveFocus();
    expect(aside).not.toHaveTextContent("Task Manager");
    expect(document.cookie).toContain("eletra-barra=recolhida");

    await userEvent.click(expand);
    expect(
      within(aside).getByRole("button", { name: "Recolher barra lateral" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(aside).toHaveTextContent("Task Manager");
    expect(document.cookie).toContain("eletra-barra=aberta");
  });

  it("o botão da barra usa as cores da barra, sem fundo fixo quando aberta", () => {
    render(
      <AppShell user={user} canManageUsers>
        <p>x</p>
      </AppShell>,
    );
    const toggle = screen.getByRole("button", {
      name: "Recolher barra lateral",
    });
    expect(toggle).toHaveClass(
      "size-10",
      "text-sidebar-foreground",
      "hover:bg-sidebar-accent",
      "hover:text-sidebar-accent-foreground",
      "aria-expanded:bg-transparent",
    );
    expect(toggle.className).not.toMatch(
      /(^|\s)(aria-expanded:bg-muted|hover:bg-muted|size-9)(\s|$)/,
    );
  });
});
