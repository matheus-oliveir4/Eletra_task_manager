import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TaskProperties } from "@/components/tasks/task-properties";

describe("TaskProperties", () => {
  it("campos com valor sempre aparecem; os vazios ficam atrás do botão", async () => {
    render(
      <TaskProperties
        rows={[
          { id: "lista", label: "Lista", value: "Geral" },
          { id: "inicio", label: "Início", value: "—", empty: true },
          { id: "venc", label: "Vencimento", value: "—", empty: true },
        ]}
      />,
    );
    expect(screen.getByText("Geral")).toBeInTheDocument();
    expect(screen.queryByText("Início")).toBeNull();
    const toggle = screen.getByRole("button", {
      name: "Mostrar 2 campos vazios",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(toggle);
    expect(screen.getByText("Início")).toBeInTheDocument();
    expect(screen.getByText("Vencimento")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ocultar campos vazios" }),
    ).toHaveAttribute("aria-expanded", "true");

    await userEvent.click(
      screen.getByRole("button", { name: "Ocultar campos vazios" }),
    );
    expect(screen.queryByText("Início")).toBeNull();
  });

  it("singular com um campo vazio; sem vazios não há botão", () => {
    const { rerender } = render(
      <TaskProperties
        rows={[{ id: "a", label: "Início", value: "—", empty: true }]}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Mostrar 1 campo vazio" }),
    ).toBeInTheDocument();
    rerender(
      <TaskProperties rows={[{ id: "a", label: "Lista", value: "Geral" }]} />,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("controle com título próprio: o rótulo visível não é lido de novo", () => {
    render(
      <TaskProperties
        rows={[
          {
            id: "resp",
            label: "Responsável",
            control: true,
            value: <h3>Responsável</h3>,
          },
        ]}
      />,
    );
    expect(screen.getAllByText("Responsável")[0]).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(
      screen.getByRole("heading", { level: 3, name: "Responsável" }),
    ).toBeInTheDocument();
  });
});
