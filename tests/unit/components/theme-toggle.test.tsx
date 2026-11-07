import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeToggle } from "@/components/theme/theme-toggle";

const setTheme = vi.fn();
const themeState: { theme: string | undefined } = { theme: "light" };
vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: themeState.theme, setTheme }),
}));

beforeEach(() => {
  themeState.theme = "light";
  setTheme.mockClear();
});

describe("ThemeToggle", () => {
  it("renderiza um botão com rótulo acessível", () => {
    render(<ThemeToggle />);
    expect(
      screen.getByRole("button", { name: "Alterar tema" }),
    ).toBeInTheDocument();
  });

  it("abre o menu com Claro, Escuro e Sistema e aplica a escolha", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    await user.click(screen.getByRole("button", { name: "Alterar tema" }));
    expect(
      await screen.findByRole("menuitemradio", { name: /Claro/ }),
    ).toBeChecked();
    expect(
      screen.getByRole("menuitemradio", { name: /Escuro/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitemradio", { name: /Sistema/ }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("menuitemradio", { name: /Escuro/ }));
    expect(setTheme).toHaveBeenCalledWith("dark");
  });

  it("marca Sistema quando o tema ainda não foi definido", async () => {
    themeState.theme = undefined;
    const user = userEvent.setup();
    render(<ThemeToggle />);
    await user.click(screen.getByRole("button", { name: "Alterar tema" }));
    expect(
      await screen.findByRole("menuitemradio", { name: /Sistema/ }),
    ).toBeChecked();
    expect(
      screen.getByRole("menuitemradio", { name: /Claro/ }),
    ).not.toBeChecked();
  });
});
