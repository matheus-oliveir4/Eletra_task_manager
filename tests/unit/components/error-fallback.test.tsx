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
});
