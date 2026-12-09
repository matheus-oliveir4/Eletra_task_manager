import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TaskTabs } from "@/components/tasks/task-tabs";
import { parseTaskTab, type TaskTab } from "@/lib/task-tabs";

const replaceState = vi.spyOn(window.history, "replaceState");

const panels: Record<TaskTab, React.ReactNode> = {
  detalhes: <p>conteúdo detalhes</p>,
  subtarefas: <p>conteúdo subtarefas</p>,
  checklist: <p>conteúdo checklist</p>,
  atividade: <p>conteúdo atividade</p>,
};

beforeEach(() => {
  replaceState.mockClear();
  window.history.replaceState(null, "", "/projetos/p1/tarefas/12");
  replaceState.mockClear();
});

describe("parseTaskTab", () => {
  it("aceita as quatro abas; o resto cai em Detalhes", () => {
    expect(parseTaskTab("checklist")).toBe("checklist");
    expect(parseTaskTab("atividade")).toBe("atividade");
    expect(parseTaskTab("nada")).toBe("detalhes");
    expect(parseTaskTab(undefined)).toBe("detalhes");
    expect(parseTaskTab(["subtarefas", "checklist"])).toBe("subtarefas");
  });
});

describe("TaskTabs", () => {
  it("mostra as quatro abas e só o conteúdo da aba ativa", () => {
    render(<TaskTabs value="detalhes" panels={panels} />);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Detalhes",
      "Subtarefas",
      "Checklist",
      "Atividade",
    ]);
    expect(screen.getByRole("tab", { name: "Detalhes" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("conteúdo detalhes")).toBeInTheDocument();
    expect(screen.queryByText("conteúdo checklist")).toBeNull();
  });

  it("abre na aba pedida (?aba=checklist)", () => {
    render(<TaskTabs value="checklist" panels={panels} />);
    expect(screen.getByRole("tab", { name: "Checklist" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("conteúdo checklist")).toBeInTheDocument();
  });

  it("mostra a quantidade quando há itens", () => {
    render(
      <TaskTabs
        value="detalhes"
        panels={panels}
        counts={{ subtarefas: 3, checklist: 0 }}
      />,
    );
    expect(screen.getByRole("tab", { name: /Subtarefas/ })).toHaveTextContent(
      "Subtarefas3",
    );
    expect(screen.getByRole("tab", { name: "Checklist" })).toBeInTheDocument();
  });

  it("clicar troca a aba e grava ?aba= com replace, mantendo os outros parâmetros", async () => {
    window.history.replaceState(null, "", "/projetos/p1/tarefas/12?x=1");
    render(<TaskTabs value="detalhes" panels={panels} />);
    await userEvent.click(screen.getByRole("tab", { name: "Atividade" }));
    expect(screen.getByText("conteúdo atividade")).toBeInTheDocument();
    expect(replaceState).toHaveBeenLastCalledWith(
      null,
      "",
      "/projetos/p1/tarefas/12?x=1&aba=atividade",
    );
  });

  it("voltar a Detalhes remove o parâmetro", async () => {
    window.history.replaceState(
      null,
      "",
      "/projetos/p1/tarefas/12?aba=checklist",
    );
    render(<TaskTabs value="checklist" panels={panels} />);
    await userEvent.click(screen.getByRole("tab", { name: "Detalhes" }));
    expect(replaceState).toHaveBeenLastCalledWith(
      null,
      "",
      "/projetos/p1/tarefas/12",
    );
  });

  it("teclado do Radix: setas, Home e End movem o foco entre as abas", async () => {
    render(<TaskTabs value="detalhes" panels={panels} />);
    await userEvent.tab();
    expect(screen.getByRole("tab", { name: "Detalhes" })).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: /Subtarefas/ })).toHaveFocus();
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Atividade" })).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "Detalhes" })).toHaveFocus();
  });
});
