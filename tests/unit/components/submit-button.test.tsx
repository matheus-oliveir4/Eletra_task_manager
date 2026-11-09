import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SubmitButton } from "@/components/forms/submit-button";

describe("SubmitButton", () => {
  it("pending explícito desabilita e mostra o rótulo de espera", () => {
    render(
      <SubmitButton pending pendingLabel="Entrando…">
        Entrar
      </SubmitButton>,
    );
    const button = screen.getByRole("button", { name: "Entrando…" });
    expect(button).toBeDisabled();
    expect(button).not.toHaveAttribute("aria-disabled");
  });

  it("quem chama não consegue anular o bloqueio com disabled={false}", () => {
    render(
      <SubmitButton pending disabled={false}>
        Entrar
      </SubmitButton>,
    );
    expect(screen.getByRole("button")).toBeDisabled();
  });

  it("disabled do chamador é respeitado sem pending", () => {
    render(<SubmitButton disabled>Entrar</SubmitButton>);
    expect(screen.getByRole("button", { name: "Entrar" })).toBeDisabled();
  });
});
