import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ErrorFallback } from "@/components/feedback/error-fallback";

describe("ErrorFallback", () => {
  it("mostra h1 e alerta em português e o botão chama retry", async () => {
    const retry = vi.fn();
    render(<ErrorFallback retry={retry} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Algo deu errado" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível carregar esta página. Tente novamente.",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Tentar novamente" }),
    );
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("sem destino de volta não mostra link; com destino mostra o link", () => {
    const { rerender } = render(<ErrorFallback retry={vi.fn()} />);
    expect(screen.queryByRole("link")).toBeNull();
    rerender(
      <ErrorFallback
        retry={vi.fn()}
        back={{ href: "/projetos/p1", label: "Voltar ao projeto" }}
      />,
    );
    expect(
      screen.getByRole("link", { name: "Voltar ao projeto" }),
    ).toHaveAttribute("href", "/projetos/p1");
  });
});
