import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  STATUS_COLOR_CLASSES,
  StatusBadge,
} from "@/components/tasks/status-badge";
import { STATUS_COLORS } from "@/lib/tasks";

describe("StatusBadge", () => {
  it("mostra o nome e marca a cor", () => {
    render(<StatusBadge name="Em andamento" color="INFO" />);
    expect(screen.getByText("Em andamento").parentElement).toHaveAttribute(
      "data-color",
      "INFO",
    );
  });

  it("todas as cores da paleta têm classes", () => {
    for (const color of STATUS_COLORS)
      expect(STATUS_COLOR_CLASSES[color]).toBeTruthy();
  });

  it("Primária usa texto foreground: text-primary sobre primary/10 fica no limite do AA (4,50:1)", () => {
    render(<StatusBadge name="Revisão" color="PRIMARY" />);
    const badge = screen.getByText("Revisão").parentElement!;
    expect(badge).toHaveClass("text-foreground", "bg-primary/10");
    expect(badge).not.toHaveClass("text-primary");
  });
});
