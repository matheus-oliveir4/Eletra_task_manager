import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/app/(auth)/login/login-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: { signIn: { username: vi.fn() } },
}));

describe("LoginForm antes da hidratação", () => {
  it("declara method=post para que um envio nativo nunca ponha a senha na URL", () => {
    const { container } = render(<LoginForm passwordJustSet={false} />);
    expect(container.querySelector("form")).toHaveAttribute("method", "post");
  });

  it("o HTML do servidor traz o botão Entrar desativado", () => {
    const html = renderToString(<LoginForm passwordJustSet={false} />);
    const doc = new DOMParser().parseFromString(html, "text/html");
    const button = [...doc.querySelectorAll("button")].find(
      (b) => b.textContent === "Entrar",
    );
    expect(button).toBeDefined();
    expect(button).toHaveProperty("disabled", true);
  });

  it("depois da hidratação o botão Entrar fica ativo", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const container = document.createElement("div");
    container.innerHTML = renderToString(<LoginForm passwordJustSet={false} />);
    document.body.appendChild(container);
    expect(screen.getByRole("button", { name: "Entrar" })).toBeDisabled();
    render(<LoginForm passwordJustSet={false} />, {
      container,
      hydrate: true,
    });
    expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
    container.remove();
  });
});
