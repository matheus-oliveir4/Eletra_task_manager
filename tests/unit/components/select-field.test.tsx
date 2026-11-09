import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SelectField } from "@/components/forms/select-field";

const options = [{ value: "a", label: "Opção A" }];

describe("SelectField", () => {
  it("liga dica, erro e aria-describedby externo", () => {
    render(
      <SelectField
        label="Papel"
        name="papel"
        options={options}
        hint="Dica"
        errors={["Erro"]}
        aria-describedby="externo"
      />,
    );
    const select = screen.getByLabelText("Papel");
    expect(select).toHaveAttribute("aria-invalid", "true");
    const ids = select.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(ids).toEqual(["externo", "campo-papel-dica", "campo-papel-erro"]);
  });

  it("sem erro nem dica não há aria-invalid nem aria-describedby", () => {
    render(<SelectField label="Papel" name="papel" options={options} />);
    const select = screen.getByLabelText("Papel");
    expect(select).not.toHaveAttribute("aria-invalid");
    expect(select).not.toHaveAttribute("aria-describedby");
  });
});
