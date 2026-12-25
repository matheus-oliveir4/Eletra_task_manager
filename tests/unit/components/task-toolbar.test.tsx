import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FilterChips } from "@/components/tasks/filter-chips";
import { TaskToolbar } from "@/components/tasks/task-toolbar";
import { filterChips, type FilterLookups } from "@/lib/task-filter-chips";
import { parseTaskListFilters } from "@/lib/validation/tasks";
import { chooseOption } from "../../support/choose";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
}));

const base = "/projetos/p1/tarefas";
const lookups: FilterLookups = {
  lists: [{ id: "l1", name: "Geral" }],
  statuses: [{ id: "s1", name: "Em andamento" }],
  members: [{ id: "u2", name: "Ana" }],
  sprints: [],
  labels: [],
  fields: [],
};

function toolbar(input: Record<string, unknown>, view?: string) {
  const filters = parseTaskListFilters(input);
  const { count } = filterChips(filters, lookups, { basePath: base, view });
  return render(
    <TaskToolbar
      basePath={base}
      filters={filters}
      view={view}
      activeCount={count}
      lists={lookups.lists}
      statuses={lookups.statuses}
      members={lookups.members}
      labels={[]}
      fields={[]}
    />,
  );
}

const hidden = (form: HTMLElement) =>
  [...form.querySelectorAll<HTMLInputElement>('input[type="hidden"]')].map(
    (input) => [input.name, input.value],
  );

beforeEach(() => push.mockClear());

describe("TaskToolbar", () => {
  it("as abas Lista e Quadro apontam para as duas visões; a atual leva aria-current", () => {
    toolbar({ q: "x" });
    expect(screen.getByRole("link", { name: "Quadro" })).toHaveAttribute(
      "href",
      `${base}?q=x&agrupar=status&visao=quadro`,
    );
    expect(screen.getByRole("link", { name: "Quadro" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("no quadro: Quadro é a aba atual, Lista volta agrupada por lista e a densidade some", () => {
    toolbar({ agrupar: "status", visao: "quadro" }, "quadro");
    expect(screen.getByRole("link", { name: "Quadro" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Lista" })).toHaveAttribute(
      "href",
      base,
    );
    expect(screen.queryByRole("group", { name: /densidade/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /compacta/i })).toBeNull();
  });

  it("a aba Lista é a atual", () => {
    toolbar({});
    expect(screen.getByRole("link", { name: "Lista" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("botão Filtro fechado, sem filtros: sem contador", () => {
    toolbar({});
    const button = screen.getByRole("button", { name: "Filtro" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveTextContent(/^Filtro$/);
  });

  it("contador de filtros ativos no texto e no nome acessível", () => {
    toolbar({ q: "x", status: "s1", atrasadas: "1" });
    const button = screen.getByRole("button", {
      name: /^Filtro\s*2\s*ativos$/,
    });
    expect(within(button).getByText("2")).toBeInTheDocument();
    expect(button).toHaveTextContent(/^Filtro 2 ativos$/);
  });

  it("singular com um filtro", () => {
    toolbar({ status: "s1" });
    expect(
      screen.getByRole("button", { name: /^Filtro\s*1\s*ativo$/ }),
    ).toBeInTheDocument();
  });

  it("o popover aberto traz o formulário Filtrar tarefas com os mesmos nomes e os ocultos da busca e do agrupamento", async () => {
    toolbar({ q: "disjuntor", agrupar: "status", status: "s1" }, "quadro");
    const button = screen.getByRole("button", { name: /^Filtro\s*1\s*ativo$/ });
    expect(
      screen.queryByRole("search", { name: "Filtrar tarefas" }),
    ).toBeNull();
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const form = await screen.findByRole("search", { name: "Filtrar tarefas" });
    expect(form).toHaveAttribute("method", "get");
    const names = [...form.querySelectorAll("[name]")]
      .map((el) => el.getAttribute("name"))
      .sort();
    expect(names).toEqual(
      [
        "q",
        "agrupar",
        "visao",
        "lista",
        "resp",
        "status",
        "prioridade",
        "de",
        "ate",
        "atrasadas",
        "bloqueadas",
        "aguardando",
        "sprint",
        "arquivadas",
      ].sort(),
    );
    expect(hidden(form)).toEqual(
      expect.arrayContaining([
        ["q", "disjuntor"],
        ["agrupar", "status"],
        ["visao", "quadro"],
      ]),
    );
    // Esc fecha e o foco volta ao botão Filtro.
    await userEvent.keyboard("{Escape}");
    expect(
      screen.queryByRole("search", { name: "Filtrar tarefas" }),
    ).toBeNull();
    expect(button).toHaveFocus();
  });

  it("a busca da barra envia q e leva os filtros ativos como campos ocultos", () => {
    toolbar(
      { q: "disjuntor", agrupar: "status", status: "s1", etiqueta: ["a", "b"] },
      "quadro",
    );
    const form = screen.getByRole("search", { name: "Buscar tarefas" });
    expect(form).toHaveAttribute("method", "get");
    const input = within(form).getByLabelText("Buscar tarefas");
    expect(input).toHaveValue("disjuntor");
    expect(input).toHaveAttribute("name", "q");
    expect(input).toHaveAttribute("maxlength", "100");
    expect(input).toHaveAttribute(
      "placeholder",
      "Título, descrição ou número (T-12)",
    );
    expect(hidden(form)).toEqual([
      ["agrupar", "status"],
      ["visao", "quadro"],
      ["status", "s1"],
      ["etiqueta", "a"],
      ["etiqueta", "b"],
    ]);
    expect(
      parseTaskListFilters(
        Object.fromEntries(new FormData(form as HTMLFormElement)),
      ),
    ).toMatchObject({ q: "disjuntor", statusId: "s1", groupBy: "status" });
  });

  it("trocar o agrupamento navega mantendo os demais parâmetros", async () => {
    toolbar({ q: "disjuntor", status: "s1" });
    await chooseOption(userEvent, "Agrupar por", "Status");
    expect(push).toHaveBeenCalledWith(
      `${base}?q=disjuntor&agrupar=status&status=s1`,
    );
  });
});

describe("FilterChips", () => {
  function chips(input: Record<string, unknown>) {
    const filters = parseTaskListFilters(input);
    const out = filterChips(filters, lookups, { basePath: base });
    return render(<FilterChips chips={out.chips} clearHref={out.clearHref} />);
  }

  it("não renderiza nada sem filtros", () => {
    const { container } = chips({});
    expect(container).toBeEmptyDOMElement();
  });

  it("links com nome acessível completo e href sem o parâmetro", () => {
    chips({ status: "s1", prioridade: "HIGH", agrupar: "status" });
    const list = screen.getByRole("list", { name: "Filtros ativos" });
    const link = within(list).getByRole("link", {
      name: "Remover filtro Status: Em andamento",
    });
    expect(link).toHaveAttribute(
      "href",
      `${base}?agrupar=status&prioridade=HIGH`,
    );
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(
      screen.getByRole("link", { name: "Limpar filtros" }),
    ).toHaveAttribute("href", `${base}?agrupar=status`);
  });
});
