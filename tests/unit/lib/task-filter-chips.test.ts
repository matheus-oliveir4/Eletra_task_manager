import { describe, expect, it } from "vitest";
import {
  boardTabHref,
  filterChips,
  filtersFormFields,
  groupByHref,
  listTabHref,
  searchFormFields,
  type FilterLookups,
} from "@/lib/task-filter-chips";
import { parseTaskListFilters } from "@/lib/validation/tasks";

const base = "/projetos/p1/tarefas";
const lookups: FilterLookups = {
  lists: [{ id: "l1", name: "Geral" }],
  statuses: [{ id: "s1", name: "Em andamento" }],
  members: [{ id: "u2", name: "Ana" }],
  sprints: [{ id: "sp1", name: "Sprint 12" }],
  labels: [
    { id: "e1", name: "Cliente" },
    { id: "e2", name: "Urgente" },
  ],
  fields: [
    {
      id: "c1",
      name: "Fase",
      type: "SINGLE_SELECT",
      options: [{ id: "o1", label: "Piloto" }],
    },
    { id: "c3", name: "Homologado", type: "CHECKBOX", options: [] },
  ],
};

const chipsFor = (input: Record<string, unknown>, view?: string) =>
  filterChips(parseTaskListFilters(input), lookups, { basePath: base, view });

/** Parâmetros de uma URL de chip, como lista de pares. */
const pairs = (href: string) => [
  ...new URL(href, "http://x").searchParams.entries(),
];

describe("filterChips", () => {
  it("sem filtros não há chips nem contador", () => {
    const out = chipsFor({});
    expect(out.chips).toEqual([]);
    expect(out.count).toBe(0);
    expect(out.clearHref).toBe(base);
  });

  it("cada filtro vira um chip em português com a URL sem aquele parâmetro", () => {
    const out = chipsFor({
      q: "disjuntor",
      status: "s1",
      lista: "l1",
      resp: "u2",
      prioridade: "HIGH",
      de: "2026-12-01",
      ate: "2026-12-31",
      atrasadas: "1",
      bloqueadas: "1",
      aguardando: "1",
      arquivadas: "1",
      "campo.c1": "o1",
      "campo.c3": "true",
    });
    expect(out.chips.map((chip) => chip.label)).toEqual([
      "Busca: disjuntor",
      "Lista: Geral",
      "Responsável: Ana",
      "Status: Em andamento",
      "Prioridade: Alta",
      "Vence a partir de: 01/12/2026",
      "Vence até: 31/12/2026",
      "Atrasadas",
      "Bloqueadas",
      "Aguardando dependência",
      "Somente arquivadas",
      "Fase: Piloto",
      "Homologado: Sim",
    ]);
    const status = out.chips.find((chip) => chip.label.startsWith("Status"))!;
    const names = pairs(status.href).map(([key]) => key);
    expect(names).not.toContain("status");
    expect(names).toContain("lista");
    expect(names).toContain("q");
    expect(status.href.startsWith(`${base}?`)).toBe(true);
  });

  it("responsável Eu e Sem responsável", () => {
    expect(chipsFor({ resp: "eu" }).chips[0].label).toBe("Responsável: Eu");
    expect(chipsFor({ resp: "nenhum" }).chips[0].label).toBe(
      "Responsável: Sem responsável",
    );
  });

  it("remover o último filtro leva à página sem parâmetros", () => {
    expect(chipsFor({ status: "s1" }).chips[0].href).toBe(base);
  });

  it("etiquetas e campos repetíveis tiram só o valor clicado", () => {
    const out = chipsFor({ etiqueta: ["e1", "e2"] });
    expect(out.chips.map((chip) => chip.label)).toEqual([
      "Etiqueta: Cliente",
      "Etiqueta: Urgente",
    ]);
    expect(pairs(out.chips[0].href)).toEqual([["etiqueta", "e2"]]);
    expect(pairs(out.chips[1].href)).toEqual([["etiqueta", "e1"]]);
  });

  it("id desconhecido ainda vira chip removível", () => {
    const out = chipsFor({
      status: "zz",
      lista: "zz",
      resp: "zz",
      etiqueta: "zz",
      "campo.zz": "yy",
      "campo.c1": "yy",
    });
    expect(out.chips.map((chip) => chip.label)).toEqual([
      "Lista: não encontrada",
      "Responsável: não encontrado",
      "Status: não encontrado",
      "Etiqueta: não encontrada",
      "Campo: não encontrado",
      "Fase: opção não encontrada",
    ]);
    expect(pairs(out.chips[2].href).map(([key]) => key)).not.toContain(
      "status",
    );
  });

  it("Limpar filtros tira filtros e busca e mantém agrupar e visao", () => {
    const out = chipsFor(
      { q: "x", status: "s1", etiqueta: "e1", agrupar: "status" },
      "quadro",
    );
    expect(pairs(out.clearHref)).toEqual([
      ["agrupar", "status"],
      ["visao", "quadro"],
    ]);
  });

  it("o contador conta só os filtros do popover (sem a busca)", () => {
    expect(chipsFor({ q: "x" }).count).toBe(0);
    expect(
      chipsFor({ q: "x", status: "s1", etiqueta: ["e1", "e2"] }).count,
    ).toBe(3);
  });

  it("remover um chip mantém agrupar e visao", () => {
    const out = chipsFor({ status: "s1", agrupar: "status" }, "quadro");
    expect(pairs(out.chips[0].href)).toEqual([
      ["agrupar", "status"],
      ["visao", "quadro"],
    ]);
  });
});

describe("filtro e agrupamento por sprint", () => {
  it("a sprint vira o chip 'Sprint: nome' e o backlog, 'Sprint: Backlog'", () => {
    const named = chipsFor({ sprint: "sp1" });
    expect(named.chips.map((chip) => chip.label)).toEqual([
      "Sprint: Sprint 12",
    ]);
    expect(named.count).toBe(1);
    expect(pairs(named.chips[0].href)).toEqual([]);
    expect(chipsFor({ sprint: "backlog" }).chips[0].label).toBe(
      "Sprint: Backlog",
    );
    expect(chipsFor({ sprint: "xx" }).chips[0].label).toBe(
      "Sprint: não encontrada",
    );
  });

  it("agrupar por sprint vai ao endereço e sobrevive a 'Limpar filtros'", () => {
    const filters = parseTaskListFilters({ agrupar: "sprint", sprint: "sp1" });
    expect(pairs(groupByHref(base, filters, undefined, "sprint"))).toEqual([
      ["agrupar", "sprint"],
      ["sprint", "sp1"],
    ]);
    const out = chipsFor({ agrupar: "sprint", sprint: "sp1" });
    expect(pairs(out.clearHref)).toEqual([["agrupar", "sprint"]]);
    expect(out.chips).toHaveLength(1);
  });
});

describe("envios que preservam os outros parâmetros", () => {
  const filters = parseTaskListFilters({
    q: "disjuntor",
    agrupar: "status",
    status: "s1",
    etiqueta: ["e1", "e2"],
    "campo.c1": "o1",
    atrasadas: "1",
  });

  it("a busca leva filtros, agrupamento e visão, mas não o q", () => {
    expect(searchFormFields(filters, "quadro")).toEqual([
      ["agrupar", "status"],
      ["visao", "quadro"],
      ["status", "s1"],
      ["atrasadas", "1"],
      ["etiqueta", "e1"],
      ["etiqueta", "e2"],
      ["campo.c1", "o1"],
    ]);
  });

  it("o formulário de filtros leva só q, agrupar e visao", () => {
    expect(filtersFormFields(filters, "quadro")).toEqual([
      ["q", "disjuntor"],
      ["agrupar", "status"],
      ["visao", "quadro"],
    ]);
    expect(filtersFormFields(parseTaskListFilters({}), undefined)).toEqual([]);
  });

  it("trocar o agrupamento mantém os demais parâmetros", () => {
    const href = groupByHref(base, filters, "quadro", "list");
    // No quadro o padrão é status: voltar para lista precisa estar explícito no endereço.
    expect(pairs(href)).toEqual([
      ["q", "disjuntor"],
      ["agrupar", "list"],
      ["visao", "quadro"],
      ["status", "s1"],
      ["atrasadas", "1"],
      ["etiqueta", "e1"],
      ["etiqueta", "e2"],
      ["campo.c1", "o1"],
    ]);
    expect(
      pairs(groupByHref(base, parseTaskListFilters({}), undefined, "status")),
    ).toEqual([["agrupar", "status"]]);
  });

  it("a aba Lista mantém filtros e agrupamento, sem a visão", () => {
    expect(pairs(listTabHref(base, filters))).toEqual([
      ["q", "disjuntor"],
      ["agrupar", "status"],
      ["status", "s1"],
      ["atrasadas", "1"],
      ["etiqueta", "e1"],
      ["etiqueta", "e2"],
      ["campo.c1", "o1"],
    ]);
    expect(listTabHref(base, parseTaskListFilters({}))).toBe(base);
  });
});

describe("aba Quadro", () => {
  it("abre o quadro agrupado por status, com busca e filtros mantidos", () => {
    const filters = parseTaskListFilters({ q: "x", status: "s1" });
    expect(pairs(boardTabHref(base, filters))).toEqual([
      ["q", "x"],
      ["agrupar", "status"],
      ["visao", "quadro"],
      ["status", "s1"],
    ]);
  });

  it("agrupar por lista no quadro leva agrupar=list", () => {
    const filters = parseTaskListFilters({ agrupar: "list", visao: "quadro" });
    expect(pairs(groupByHref(base, filters, "quadro", "list"))).toEqual([
      ["agrupar", "list"],
      ["visao", "quadro"],
    ]);
    expect(pairs(groupByHref(base, filters, "quadro", "status"))).toEqual([
      ["agrupar", "status"],
      ["visao", "quadro"],
    ]);
  });
});
