import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SprintList } from "@/components/sprints/sprint-list";
import type { SprintRow } from "@/server/sprints/queries";

const sprint = (extra: Partial<SprintRow> = {}): SprintRow => ({
  id: "s1",
  name: "Sprint 12",
  status: "ACTIVE",
  overdue: false,
  goal: null,
  startsAt: new Date("2026-12-21T12:00:00Z"),
  endsAt: new Date("2026-12-28T21:00:00Z"),
  timeZone: "America/Sao_Paulo",
  owner: { id: "u1", name: "Ana Souza" },
  counts: { total: 5, done: 2 },
  estimateMinutes: 600,
  version: 1,
  can: { manage: true, plan: true },
  ...extra,
});

const now = new Date("2026-12-20T12:00:00Z");

function setup(sprints: SprintRow[], canCreate = true) {
  render(
    <SprintList
      projectId="p1"
      sprints={sprints}
      canCreate={canCreate}
      now={now}
    />,
  );
}

describe("SprintList", () => {
  it("mostra nome, estado, período com o fuso, responsável e concluídas/total", () => {
    setup([sprint()]);
    const row = within(screen.getByRole("table")).getAllByRole("row")[1];
    expect(within(row).getByText("Sprint 12")).toBeInTheDocument();
    expect(within(row).getByText("Em andamento")).toBeInTheDocument();
    expect(
      within(row).getByText("21/12 09:00 – 28/12 18:00 (America/Sao_Paulo)"),
    ).toBeInTheDocument();
    expect(within(row).getByText("Ana Souza")).toBeInTheDocument();
    expect(within(row).getByText("2 de 5 concluídas")).toBeInTheDocument();
    expect(within(row).getByText("10 h")).toBeInTheDocument();
  });

  it("o nome leva à página da sprint, na tabela e nos cartões", () => {
    setup([sprint({ id: "s9", name: "Sprint 9" })]);
    const links = screen.getAllByRole("link", { name: "Sprint 9" });
    expect(links).toHaveLength(2);
    for (const link of links)
      expect(link).toHaveAttribute("href", "/projetos/p1/sprints/s9");
  });

  it("o selo Vencida só aparece quando o servidor marca a sprint como vencida", () => {
    setup([
      sprint({ id: "a", name: "Atrasada", overdue: true }),
      sprint({ id: "b", name: "Em dia" }),
      sprint({ id: "c", name: "Encerrada", status: "CLOSED" }),
    ]);
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Vencida")).toBeInTheDocument();
    expect(within(rows[1]).queryByText("Vencida")).toBeNull();
    expect(within(rows[2]).queryByText("Vencida")).toBeNull();
  });

  it("sem estimativa não inventa horas", () => {
    setup([sprint({ estimateMinutes: null })]);
    expect(within(screen.getByRole("table")).queryByText(/ h$/)).toBeNull();
  });

  it("no celular as sprints viram cartões", () => {
    setup([sprint(), sprint({ id: "s2", name: "Sprint 13" })]);
    const cards = screen.getByRole("list", { name: "Sprints" });
    expect(within(cards).getAllByRole("listitem")).toHaveLength(2);
    expect(cards).toHaveClass("md:hidden");
  });

  it("vazio: explica e, para quem cria, aponta o botão", () => {
    setup([], true);
    expect(screen.getByText("Nenhuma sprint ainda")).toBeVisible();
    expect(screen.getByText(/Nova sprint/)).toBeVisible();
  });

  it("vazio para quem só vê não menciona criação", () => {
    setup([], false);
    expect(screen.getByText("Nenhuma sprint ainda")).toBeVisible();
    expect(screen.queryByText(/Nova sprint/)).toBeNull();
  });
});
