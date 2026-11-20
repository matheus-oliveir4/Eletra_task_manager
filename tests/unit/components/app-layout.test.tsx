import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AppLayout from "@/app/(app)/layout";

const requireUser = vi.fn();
vi.mock("@/server/auth/session", () => ({
  requireUser: () => requireUser(),
}));
vi.mock("@/components/app-shell/app-shell", () => ({
  AppShell: ({
    canManageUsers,
    canManageOrg,
    children,
  }: {
    canManageUsers: boolean;
    canManageOrg: boolean;
    children: React.ReactNode;
  }) => (
    <div
      data-can-manage={String(canManageUsers)}
      data-can-manage-org={String(canManageOrg)}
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
});
