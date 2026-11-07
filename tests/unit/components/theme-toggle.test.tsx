import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ThemeToggle } from "@/components/theme/theme-toggle";

const setTheme = vi.fn();
vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "light", setTheme }),
}));

beforeAll(() => {
  // O Radix usa APIs que o jsdom não implementa.
  window.HTMLElement.prototype.hasPointerCapture ??= () => false;
  window.HTMLElement.prototype.scrollIntoView ??= () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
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
});
