import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SprintHeader } from "@/components/sprints/sprint-header";
import { SprintIndicators } from "@/components/sprints/sprint-indicators";
import type { SprintDetails } from "@/server/sprints/queries";

vi.mock("next/navigation", () => ({ usePathname: () => "/x" }));

const sprint: SprintDetails = {
  id: "sp1",
  name: "Sprint 12",
  status: "ACTIVE",
  overdue: false,
  goal: "Fechar o piloto",
  description: null,
  startsAt: new Date("2026-12-21T12:00:00Z"),
  endsAt: new Date("2026-12-28T21:00:00Z"),
  timeZone: "America/Sao_Paulo",
  owner: { id: "u1", name: "Ana Souza" },
  summary: null,
  version: 1,
};

describe("SprintIndicators", () => {
  it("mostra concluídas/total e a soma da estimativa em horas", () => {
    render(
      <SprintIndicators
        counts={{ total: 5, done: 2 }}
        estimateMinutes={450}
        addedAfterStart={0}
      />,
    );
    const group = screen.getByRole("group", { name: "Indicadores da sprint" });
    expect(within(group).getByText("2 de 5 concluídas")).toBeInTheDocument();
    expect(within(group).getByText("7,5 h")).toBeInTheDocument();
    expect(within(group).queryByText(/depois do início/)).toBeNull();
  });

  it("sem estimativa em nenhuma tarefa diz 'sem dados', não zero (critério 14)", () => {
    render(
      <SprintIndicators
        counts={{ total: 3, done: 0 }}
        estimateMinutes={null}
        addedAfterStart={0}
      />,
    );
    expect(screen.getByText("sem dados")).toBeInTheDocument();
    expect(screen.queryByText("0 h")).toBeNull();
  });

  it("avisa quantas tarefas entraram depois do início", () => {
    render(
      <SprintIndicators
        counts={{ total: 3, done: 0 }}
        estimateMinutes={60}
        addedAfterStart={2}
      />,
    );
    expect(
      screen.getByText("2 adicionadas depois do início"),
    ).toBeInTheDocument();
  });

  it("sprint vazia não quebra: 0 de 0 concluídas", () => {
    render(
      <SprintIndicators
        counts={{ total: 0, done: 0 }}
        estimateMinutes={null}
        addedAfterStart={0}
      />,
    );
    expect(screen.getByText("0 de 0 concluídas")).toBeInTheDocument();
  });
});

describe("SprintHeader", () => {
  const props = { projectId: "p1", sprint, actions: <button>Ação</button> };

  it("uma linha: voltar, nome, estado e ações; o nome é o título da página", () => {
    render(<SprintHeader {...props} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Sprint 12" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Todas as sprints" }),
    ).toHaveAttribute("href", "/projetos/p1/sprints");
    expect(screen.getByText("Em andamento")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ação" })).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Seções do projeto" }),
    ).toBeInTheDocument();
  });

  it("objetivo e período ficam recolhidos, com o fuso à vista", () => {
    render(<SprintHeader {...props} />);
    const details = screen.getByText("Objetivo e período").closest("details");
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute("open");
    expect(
      within(details as HTMLElement).getByText("Fechar o piloto"),
    ).toBeInTheDocument();
    expect(
      within(details as HTMLElement).getByText(/21\/12 09:00 – 28\/12 18:00/),
    ).toBeInTheDocument();
    expect(
      within(details as HTMLElement).getByText(/America\/Sao_Paulo/),
    ).toBeInTheDocument();
    expect(
      within(details as HTMLElement).getByText("Ana Souza"),
    ).toBeInTheDocument();
  });

  it("sem objetivo diz que não há; o selo Vencida aparece quando calculado", () => {
    render(
      <SprintHeader
        {...props}
        sprint={{ ...sprint, goal: null, overdue: true }}
      />,
    );
    expect(screen.getByText("Sem objetivo definido.")).toBeInTheDocument();
    expect(screen.getByText("Vencida")).toBeInTheDocument();
  });

  it("encerrada mostra o resumo do ciclo", () => {
    render(
      <SprintHeader
        {...props}
        sprint={{ ...sprint, status: "CLOSED", summary: "Entregamos tudo." }}
      />,
    );
    expect(screen.getByText("Resumo do ciclo")).toBeInTheDocument();
    expect(screen.getByText("Entregamos tudo.")).toBeInTheDocument();
  });
});
