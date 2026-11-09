import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { UserMenu } from "@/components/app-shell/user-menu";

const signOutAction = vi.fn(async () => {});
vi.mock("@/server/auth/actions", () => ({
  signOutAction: () => signOutAction(),
}));

const props = {
  name: "Maria Souza",
  matricula: "EL001",
  roleLabel: "Integrante",
};

describe("UserMenu", () => {
  it("o gatilho identifica o usuário", () => {
    render(<UserMenu {...props} />);
    expect(
      screen.getByRole("button", { name: "MS Maria Souza — menu do usuário" }),
    ).toBeInTheDocument();
    expect(screen.getByText("MS")).toBeInTheDocument();
  });

  it("ao abrir mostra papel, matrícula e o link Meu perfil", async () => {
    render(<UserMenu {...props} />);
    await userEvent.click(screen.getByRole("button"));
    expect(await screen.findByText(/Integrante/)).toBeInTheDocument();
    expect(screen.getByText("EL001")).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: /Meu perfil/ }),
    ).toHaveAttribute("href", "/perfil");
  });

  it("Sair dispara signOutAction", async () => {
    render(<UserMenu {...props} />);
    await userEvent.click(screen.getByRole("button"));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /Sair/ }),
    );
    await vi.waitFor(() => expect(signOutAction).toHaveBeenCalledTimes(1));
  });
});
