import { describe, expect, it } from "vitest";
import {
  backlogFlags,
  canTransition,
  formatSprintPeriod,
  isSprintEditable,
  isSprintOverdue,
  moveInOrder,
} from "@/lib/sprints";

describe("estados da sprint", () => {
  it("só as transições do contrato", () => {
    expect(canTransition("PLANNED", "ACTIVE")).toBe(true);
    expect(canTransition("PLANNED", "CANCELED")).toBe(true);
    expect(canTransition("ACTIVE", "CLOSED")).toBe(true);
    expect(canTransition("ACTIVE", "CANCELED")).toBe(true);
    expect(canTransition("PLANNED", "CLOSED")).toBe(false);
    expect(canTransition("CLOSED", "ACTIVE")).toBe(false);
    expect(canTransition("CANCELED", "PLANNED")).toBe(false);
  });
  it("editável só Planejada e Em andamento", () => {
    expect(isSprintEditable("PLANNED")).toBe(true);
    expect(isSprintEditable("ACTIVE")).toBe(true);
    expect(isSprintEditable("CLOSED")).toBe(false);
    expect(isSprintEditable("CANCELED")).toBe(false);
  });
  it("vencida só Em andamento com o fim no passado (R1)", () => {
    const endsAt = new Date("2026-12-28T12:00:00Z");
    const after = new Date("2026-12-28T12:00:01Z");
    expect(isSprintOverdue({ status: "ACTIVE", endsAt }, after)).toBe(true);
    expect(isSprintOverdue({ status: "ACTIVE", endsAt }, endsAt)).toBe(false);
    expect(isSprintOverdue({ status: "PLANNED", endsAt }, after)).toBe(false);
    expect(isSprintOverdue({ status: "CLOSED", endsAt }, after)).toBe(false);
  });
});

describe("marcadores do backlog (A2, A3)", () => {
  it("sem responsável, sem estimativa e sem descrição", () => {
    expect(
      backlogFlags({
        assigneeId: null,
        estimateMinutes: null,
        description: null,
      }),
    ).toEqual({ noAssignee: true, noEstimate: true, noDescription: true });
    expect(
      backlogFlags({ assigneeId: "u", estimateMinutes: 0, description: "  " }),
    ).toEqual({ noAssignee: false, noEstimate: false, noDescription: true });
    expect(
      backlogFlags({
        assigneeId: "u",
        estimateMinutes: 60,
        description: "Texto",
      }),
    ).toEqual({ noAssignee: false, noEstimate: false, noDescription: false });
  });
});

describe("moveInOrder", () => {
  const ids = ["a", "b", "c", "d"];
  it("sobe, desce e vai ao topo", () => {
    expect(moveInOrder(ids, "c", "up")).toEqual(["a", "c", "b", "d"]);
    expect(moveInOrder(ids, "b", "down")).toEqual(["a", "c", "b", "d"]);
    expect(moveInOrder(ids, "d", "top")).toEqual(["d", "a", "b", "c"]);
  });
  it("nos extremos não muda; id desconhecido não muda", () => {
    expect(moveInOrder(ids, "a", "up")).toEqual(ids);
    expect(moveInOrder(ids, "d", "down")).toEqual(ids);
    expect(moveInOrder(ids, "x", "top")).toEqual(ids);
  });
});

describe("formatSprintPeriod", () => {
  const zone = "America/Sao_Paulo";
  const now = new Date("2026-12-20T12:00:00Z");

  it("mostra dia/mês e hora no fuso da organização, com o fuso visível", () => {
    expect(
      formatSprintPeriod(
        new Date("2026-12-21T12:00:00Z"),
        new Date("2026-12-28T21:00:00Z"),
        zone,
        now,
      ),
    ).toBe("21/12 09:00 – 28/12 18:00 (America/Sao_Paulo)");
  });

  it("o dia vem do fuso, não do UTC", () => {
    // 01:30 UTC de 22/12 ainda é 21/12, 22:30, em São Paulo.
    expect(
      formatSprintPeriod(
        new Date("2026-12-22T01:30:00Z"),
        new Date("2026-12-29T01:30:00Z"),
        zone,
        now,
      ),
    ).toBe("21/12 22:30 – 28/12 22:30 (America/Sao_Paulo)");
  });

  it("acrescenta o ano quando ele difere do ano de referência", () => {
    expect(
      formatSprintPeriod(
        new Date("2026-12-28T12:00:00Z"),
        new Date("2027-01-04T21:00:00Z"),
        zone,
        now,
      ),
    ).toBe("28/12 09:00 – 04/01/2027 18:00 (America/Sao_Paulo)");
  });
});
