import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import BacklogError from "@/app/(app)/projetos/[id]/backlog/error";
import SprintsError from "@/app/(app)/projetos/[id]/sprints/error";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "p1" }),
}));

describe.each([
  ["Backlog", BacklogError],
  ["Sprints", SprintsError],
])("error.tsx de %s", (_name, RouteError) => {
  it("não expõe error.message, tenta de novo e volta ao projeto", async () => {
    const retry = vi.fn();
    render(
      <RouteError
        error={new Error("segredo interno: tabela sprint")}
        retry={retry}
      />,
    );
    expect(screen.queryByText(/segredo interno/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Algo deu errado" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Voltar ao projeto" }),
    ).toHaveAttribute("href", "/projetos/p1");
    await userEvent.click(
      screen.getByRole("button", { name: "Tentar novamente" }),
    );
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
