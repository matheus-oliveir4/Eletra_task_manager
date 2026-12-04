import { DensityScope } from "@/components/tasks/density-scope";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AppLayout from "@/app/(app)/layout";

const requireUser = vi.fn();
vi.mock("@/server/auth/session", () => ({
  requireUser: () => requireUser(),
}));
const getUiPrefs = vi.fn();
vi.mock("@/server/ui-prefs", () => ({ getUiPrefs: () => getUiPrefs() }));
vi.mock("@/components/app-shell/app-shell", () => ({
  AppShell: ({
    canManageUsers,
    canManageOrg,
    sidebar,
    children,
  }: {
    canManageUsers: boolean;
    canManageOrg: boolean;
    sidebar?: string;
    children: React.ReactNode;
  }) => (
    <div
      data-can-manage={String(canManageUsers)}
      data-can-manage-org={String(canManageOrg)}
      data-sidebar={String(sidebar)}
    >
      {children}
    </div>
  ),
}));

const user = (role: string) => ({
  id: "u1",
  name: "Maria",
  role,
  status: "ACTIVE",
  organizationId: "o1",
});

beforeEach(() => {
  requireUser.mockReset();
  getUiPrefs.mockReset();
  getUiPrefs.mockResolvedValue({ barra: "aberta", densidade: "confortavel" });
});

describe("(app)/layout", () => {
  it("sem usuário, propaga o redirecionamento para /login", async () => {
    requireUser.mockImplementation(async () => {
      throw new Error("NEXT_REDIRECT:/login");
    });
    await expect(AppLayout({ children: <p>x</p> })).rejects.toThrow(
      "NEXT_REDIRECT:/login",
    );
  });

  it.each([
    ["MASTER", "true"],
    ["ADMIN", "true"],
    ["MEMBER", "false"],
    ["GUEST", "false"],
  ])("papel %s: canManageUsers e canManageOrg=%s", async (role, expected) => {
    requireUser.mockResolvedValue(user(role));
    const { container } = render(
      await AppLayout({ children: <p>conteúdo</p> }),
    );
    expect(screen.getByText("conteúdo")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute(
      "data-can-manage",
      expected,
    );
    expect(container.firstElementChild).toHaveAttribute(
      "data-can-manage-org",
      expected,
    );
  });

  it.each(["aberta", "recolhida"])(
    "passa ao AppShell o estado da barra lido do cookie (%s)",
    async (barra) => {
      requireUser.mockResolvedValue(user("MEMBER"));
      getUiPrefs.mockResolvedValue({ barra, densidade: "confortavel" });
      const { container } = render(
        await AppLayout({ children: <p>conteúdo</p> }),
      );
      expect(container.firstElementChild).toHaveAttribute(
        "data-sidebar",
        barra,
      );
    },
  );

  it("fornece a densidade do cookie às telas (DensityProvider no layout)", async () => {
    requireUser.mockResolvedValue(user("MEMBER"));
    getUiPrefs.mockResolvedValue({ barra: "aberta", densidade: "compacta" });
    render(
      await AppLayout({
        children: <DensityScope>lista</DensityScope>,
      }),
    );
    expect(screen.getByText("lista")).toHaveAttribute(
      "data-densidade",
      "compacta",
    );
  });
});
