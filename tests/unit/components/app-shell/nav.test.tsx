import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MobileNav } from "@/components/app-shell/mobile-nav";
import { navItemsFor } from "@/components/app-shell/nav-items";
import { SidebarNav } from "@/components/app-shell/sidebar-nav";
import { TooltipProvider } from "@/components/ui/tooltip";

// next/image exige StaticImageData que o Vitest não gera para PNGs (mesmo contorno de logo.test.tsx).
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt }: { alt: string }) => <img src="" alt={alt} />,
}));

let pathname = "/inicio";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

// O jsdom não implementa navegação; cancelamos o clique padrão dos links só nestes testes.
const cancelNavigation = (event: MouseEvent) => event.preventDefault();

beforeEach(() => {
  pathname = "/inicio";
  document.addEventListener("click", cancelNavigation);
});

afterEach(() => {
  document.removeEventListener("click", cancelNavigation);
});

describe("navItemsFor", () => {
  it("sem permissão de gerir usuários, Início e Projetos", () => {
    expect(navItemsFor({ canManageUsers: false }).map((i) => i.href)).toEqual([
      "/inicio",
      "/projetos",
    ]);
  });
  it("com gestão da organização, inclui Equipes e Espaços", () => {
    expect(
      navItemsFor({ canManageUsers: true, canManageOrg: true }).map(
        (i) => i.href,
      ),
    ).toEqual([
      "/inicio",
      "/projetos",
      "/admin/usuarios",
      "/admin/equipes",
      "/admin/espacos",
    ]);
  });
  it("com permissão, inclui Usuários", () => {
    expect(navItemsFor({ canManageUsers: true }).map((i) => i.href)).toEqual([
      "/inicio",
      "/projetos",
      "/admin/usuarios",
    ]);
  });
});

describe("SidebarNav", () => {
  it("tem rótulo em português e marca o item ativo com aria-current", () => {
    render(<SidebarNav canManageUsers />);
    expect(
      screen.getByRole("navigation", { name: "Principal" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Início" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Usuários" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("subrotas mantêm o item ativo", () => {
    pathname = "/admin/usuarios/abc";
    render(<SidebarNav canManageUsers />);
    expect(screen.getByRole("link", { name: "Usuários" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("mostra Equipes e Espaços só com gestão da organização", () => {
    pathname = "/admin/equipes/t1";
    const { unmount } = render(<SidebarNav canManageUsers canManageOrg />);
    expect(screen.getByRole("link", { name: "Equipes" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Espaços" })).toHaveAttribute(
      "href",
      "/admin/espacos",
    );
    unmount();
    render(<SidebarNav canManageUsers />);
    expect(screen.queryByRole("link", { name: "Equipes" })).toBeNull();
  });

  it("mostra Projetos para todos, ativo nas subrotas", () => {
    pathname = "/projetos/p1";
    render(<SidebarNav canManageUsers={false} />);
    const link = screen.getByRole("link", { name: "Projetos" });
    expect(link).toHaveAttribute("href", "/projetos");
    expect(link).toHaveAttribute("aria-current", "page");
  });

  it("não mostra Usuários sem permissão", () => {
    render(<SidebarNav canManageUsers={false} />);
    expect(
      screen.queryByRole("link", { name: "Usuários" }),
    ).not.toBeInTheDocument();
  });

  it("chama onNavigate ao clicar em um link", async () => {
    const onNavigate = vi.fn();
    render(<SidebarNav canManageUsers onNavigate={onNavigate} />);
    await userEvent.click(screen.getByRole("link", { name: "Usuários" }));
    expect(onNavigate).toHaveBeenCalled();
  });
});

describe("SidebarNav recolhida (só ícones)", () => {
  it("cada link tem nome acessível, ícone decorativo e aria-current", () => {
    pathname = "/projetos/p1";
    render(
      <TooltipProvider>
        <SidebarNav canManageUsers collapsed />
      </TooltipProvider>,
    );
    const link = screen.getByRole("link", { name: "Projetos" });
    expect(link).toHaveAttribute("aria-current", "page");
    expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("link", { name: "Início" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("mostra o nome num tooltip ao receber foco", async () => {
    render(
      <TooltipProvider>
        <SidebarNav canManageUsers collapsed />
      </TooltipProvider>,
    );
    await userEvent.tab();
    expect(screen.getByRole("link", { name: "Início" })).toHaveFocus();
    expect(
      await screen.findByRole("tooltip", { name: "Início" }),
    ).toBeInTheDocument();
  });
});

describe("MobileNav", () => {
  it("abre pelo botão rotulado, mostra a navegação e fecha", async () => {
    render(<MobileNav canManageUsers />);
    expect(
      screen.queryByRole("navigation", { name: "Principal" }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    expect(
      await screen.findByRole("dialog", { name: "Eletra Task Manager" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Principal" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await vi.waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("fecha ao navegar por um link", async () => {
    render(<MobileNav canManageUsers />);
    await userEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    await userEvent.click(
      await screen.findByRole("link", { name: "Usuários" }),
    );
    await vi.waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });
});
