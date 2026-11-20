import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/app-shell/app-shell";
import type { CurrentUser } from "@/server/auth/session";

vi.mock("next/navigation", () => ({ usePathname: () => "/inicio" }));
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
});
