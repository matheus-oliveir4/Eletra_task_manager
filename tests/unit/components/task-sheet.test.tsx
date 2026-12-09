import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  TaskOrderProvider,
  TaskOrderRegistrar,
} from "@/components/tasks/task-order";
import { TaskSheet } from "@/components/tasks/task-sheet";

const back = vi.fn();
const replace = vi.fn();
let pathname = "/projetos/p1/tarefas/9";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ back, replace }),
  useSearchParams: () => new URLSearchParams("aba=checklist"),
}));

function renderSheet(order: number[] = [], number = 9) {
  return render(
    <TaskOrderProvider>
      <TaskOrderRegistrar numbers={order} />
      <TaskSheet projectId="p1" number={number} title="Trocar disjuntor">
        <p>Conteúdo da tarefa</p>
      </TaskSheet>
    </TaskOrderProvider>,
  );
}

describe("TaskSheet", () => {
  beforeEach(() => {
    pathname = "/projetos/p1/tarefas/9";
    back.mockClear();
    replace.mockClear();
  });

  it("abre como diálogo com o número e o título da tarefa e mostra o conteúdo", () => {
    renderSheet();
    expect(
      screen.getByRole("dialog", { name: /T-9.*Trocar disjuntor/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("Conteúdo da tarefa")).toBeInTheDocument();
  });

  it.each(["/projetos/p1/tarefas", "/projetos/p1/tarefas/4"])(
    "some quando o endereço deixa de ser o da tarefa (%s)",
    (path) => {
      // Navegação suave (ex.: "Ver em quadro" no Ctrl+K): o Next conserva o slot montado.
      pathname = path;
      renderSheet();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(back).not.toHaveBeenCalled();
    },
  );

  it("o foco inicial vai para o painel, não para o primeiro campo do conteúdo", () => {
    render(
      <TaskOrderProvider>
        <TaskSheet projectId="p1" number={9} title="Trocar disjuntor">
          <textarea aria-label="Observação" />
        </TaskSheet>
      </TaskOrderProvider>,
    );
    expect(screen.getByRole("dialog")).toHaveFocus();
  });

  it("Esc e o botão Fechar voltam pelo histórico", async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.keyboard("{Escape}");
    expect(back).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Fechar" }));
    expect(back).toHaveBeenCalledTimes(2);
  });

  it("abre a página inteira por link comum, mantendo a aba do endereço", () => {
    renderSheet();
    expect(
      screen.getByRole("link", { name: "Abrir em página inteira" }),
    ).toHaveAttribute("href", "/projetos/p1/tarefas/9?aba=checklist");
  });

  it("sem ordem da lista não mostra anterior nem próxima", () => {
    renderSheet();
    expect(screen.queryByRole("link", { name: /anterior/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /anterior/i })).toBeNull();
  });

  it("anterior e próxima levam às vizinhas da ordem visível", () => {
    renderSheet([4, 9, 2]);
    expect(
      screen.getByRole("link", { name: "Tarefa anterior" }),
    ).toHaveAttribute("href", "/projetos/p1/tarefas/4");
    expect(
      screen.getByRole("link", { name: "Próxima tarefa" }),
    ).toHaveAttribute("href", "/projetos/p1/tarefas/2");
  });

  it("nas pontas o botão fica desabilitado", () => {
    renderSheet([9, 2], 9);
    expect(
      screen.getByRole("button", { name: "Tarefa anterior" }),
    ).toBeDisabled();
    expect(screen.getByRole("link", { name: "Próxima tarefa" })).toBeVisible();
  });

  it("ao fechar, devolve o foco ao link da tarefa na lista", async () => {
    const user = userEvent.setup();
    const link = document.createElement("a");
    link.href = "/projetos/p1/tarefas/9";
    link.dataset.tarefa = "9";
    link.textContent = "Trocar disjuntor";
    // O jsdom não faz layout: simula o link visível (o outro modo, tabela ou cartões, fica oculto).
    link.getClientRects = () => [{}] as unknown as DOMRectList;
    document.body.append(link);
    const { unmount } = renderSheet();
    await user.keyboard("{Escape}");
    // A rota troca o slot e o painel desmonta; o foco vai para o link de origem.
    unmount();
    await vi.waitFor(() => expect(link).toHaveFocus(), { timeout: 2000 });
    link.remove();
  });
  describe("setas ↑ ↓ com o foco no painel", () => {
    it("↓ vai para a próxima e ↑ para a anterior, sem empilhar histórico", async () => {
      const user = userEvent.setup();
      renderSheet([4, 9, 2]);
      screen.getByRole("dialog").focus();
      await user.keyboard("{ArrowDown}");
      expect(replace).toHaveBeenLastCalledWith("/projetos/p1/tarefas/2", {
        scroll: false,
      });
      await user.keyboard("{ArrowUp}");
      expect(replace).toHaveBeenLastCalledWith("/projetos/p1/tarefas/4", {
        scroll: false,
      });
    });

    it("nas pontas e sem ordem da lista não navega", async () => {
      const user = userEvent.setup();
      renderSheet([9, 2], 9);
      screen.getByRole("dialog").focus();
      await user.keyboard("{ArrowUp}");
      expect(replace).not.toHaveBeenCalled();
    });

    it("não dispara em campo de texto, nas abas nem com modificador", async () => {
      const user = userEvent.setup();
      render(
        <TaskOrderProvider>
          <TaskOrderRegistrar numbers={[4, 9, 2]} />
          <TaskSheet projectId="p1" number={9} title="Trocar disjuntor">
            <textarea aria-label="Observação" />
            <div role="tablist">
              <button role="tab" aria-selected="true">
                Detalhes
              </button>
            </div>
          </TaskSheet>
        </TaskOrderProvider>,
      );
      await user.click(screen.getByRole("textbox", { name: "Observação" }));
      await user.keyboard("{ArrowDown}{ArrowUp}");
      screen.getByRole("tab", { name: "Detalhes" }).focus();
      await user.keyboard("{ArrowDown}");
      screen.getByRole("dialog").focus();
      await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
      expect(replace).not.toHaveBeenCalled();
    });
  });
});
