import { describe, expect, it } from "vitest";
import { backlogChips, parseBacklogFilters } from "@/lib/backlog-filter-chips";

const members = [
  { id: "u1", name: "Ana Souza" },
  { id: "u2", name: "Bruno Lima" },
];

describe("parseBacklogFilters", () => {
  it("lê responsável, prioridade e marcador", () => {
    expect(
      parseBacklogFilters({
        resp: "ckabcdefghijklmnopqrstuv0",
        prioridade: "HIGH",
        marcador: "sem-estimativa",
      }),
    ).toEqual({
      assigneeId: "ckabcdefghijklmnopqrstuv0",
      priority: "HIGH",
      flag: "noEstimate",
    });
  });

  it("'nenhum' vira 'none' e cada marcador mapeia para a sua marca", () => {
    expect(parseBacklogFilters({ resp: "nenhum" })).toEqual({
      assigneeId: "none",
    });
    expect(parseBacklogFilters({ marcador: "sem-responsavel" }).flag).toBe(
      "noAssignee",
    );
    expect(parseBacklogFilters({ marcador: "sem-descricao" }).flag).toBe(
      "noDescription",
    );
  });

  it("valores inválidos ou repetidos são ignorados, cada filtro isoladamente", () => {
    expect(
      parseBacklogFilters({
        resp: ["a", "b"],
        prioridade: "ENORME",
        marcador: "qualquer",
      }),
    ).toEqual({});
    expect(parseBacklogFilters({ resp: "nenhum", prioridade: "x" })).toEqual({
      assigneeId: "none",
    });
  });
});

describe("backlogChips", () => {
  const base = "/projetos/p1/backlog";

  it("sem filtros não há chips nem contagem", () => {
    expect(backlogChips({}, members, base)).toEqual({
      chips: [],
      clearHref: base,
      count: 0,
    });
  });

  it("cada filtro vira um chip cujo endereço mantém os outros", () => {
    const { chips, clearHref, count } = backlogChips(
      { assigneeId: "u2", priority: "HIGH", flag: "noDescription" },
      members,
      base,
    );
    expect(count).toBe(3);
    expect(chips.map((chip) => chip.label)).toEqual([
      "Responsável: Bruno Lima",
      "Prioridade: Alta",
      "Marcador: Sem descrição",
    ]);
    expect(chips[0].href).toBe(
      `${base}?prioridade=HIGH&marcador=sem-descricao`,
    );
    expect(chips[2].href).toBe(`${base}?resp=u2&prioridade=HIGH`);
    expect(clearHref).toBe(base);
  });

  it("responsável 'none' e pessoa que saiu do projeto têm rótulo próprio", () => {
    expect(
      backlogChips({ assigneeId: "none" }, members, base).chips[0].label,
    ).toBe("Responsável: Sem responsável");
    expect(
      backlogChips({ assigneeId: "gone" }, members, base).chips[0].label,
    ).toBe("Responsável: não encontrado");
  });
});
