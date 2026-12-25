import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProjectTabs } from "@/components/projects/project-tabs";

describe("ProjectTabs", () => {
  it("lista Tarefas, Backlog e Sprints, com os endereços do projeto", () => {
    render(<ProjectTabs projectId="p1" current="backlog" />);
    const nav = screen.getByRole("navigation", { name: "Seções do projeto" });
    const links = nav.querySelectorAll("a");
    expect([...links].map((link) => link.textContent)).toEqual([
      "Tarefas",
      "Backlog",
      "Sprints",
    ]);
    expect(screen.getByRole("link", { name: "Tarefas" })).toHaveAttribute(
      "href",
      "/projetos/p1/tarefas",
    );
    expect(screen.getByRole("link", { name: "Sprints" })).toHaveAttribute(
      "href",
      "/projetos/p1/sprints",
    );
  });

  it.each([
    ["tarefas", "Tarefas"],
    ["backlog", "Backlog"],
    ["sprints", "Sprints"],
  ] as const)("marca só a aba %s com aria-current", (current, name) => {
    render(<ProjectTabs projectId="p1" current={current} />);
    const marked = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveTextContent(name);
  });
});
