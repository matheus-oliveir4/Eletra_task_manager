import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Field } from "@/components/forms/field";

describe("Field", () => {
  it("liga dica e erro por aria-describedby e marca aria-invalid", () => {
    render(
      <Field label="Senha" name="senha" hint="Dica útil" errors={["Erro A"]} />,
    );
    const input = screen.getByLabelText("Senha");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const ids = input.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(ids).toHaveLength(2);
    const texts = ids.map((id) => document.getElementById(id)?.textContent);
    expect(texts).toEqual(["Dica útil", "Erro A"]);
  });

  it("sem erro não há aria-invalid", () => {
    render(<Field label="Senha" name="senha" />);
    const input = screen.getByLabelText("Senha");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).not.toHaveAttribute("aria-describedby");
  });

  it("junta o aria-describedby recebido aos ids internos", () => {
    render(
      <Field
        label="Senha"
        name="senha"
        aria-describedby="externo"
        errors={["Erro A"]}
      />,
    );
    const ids = screen
      .getByLabelText("Senha")
      .getAttribute("aria-describedby")
      ?.split(" ");
    expect(ids).toContain("externo");
    expect(ids).toContain("campo-senha-erro");
  });
});
