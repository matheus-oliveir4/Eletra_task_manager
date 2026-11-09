import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import AppError from "@/app/(app)/error";

describe("(app)/error", () => {
  it("não expõe error.message e o botão chama reset", async () => {
    const reset = vi.fn();
    render(
      <AppError
        error={new Error("segredo interno: tabela users")}
        reset={reset}
      />,
    );
    expect(screen.queryByText(/segredo interno/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Algo deu errado" }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Tentar novamente" }),
    );
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
