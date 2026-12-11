import { describe, expect, it } from "vitest";
import {
  completionChange,
  formatTaskNumber,
  hoursToMinutes,
  isCompletedLate,
  isOverdue,
  minutesToHours,
  parseTaskNumber,
  summarizeProgress,
  todayInTimeZone,
} from "@/lib/tasks";

describe("número da tarefa", () => {
  it("formata como T-<número>", () => {
    expect(formatTaskNumber(1042)).toBe("T-1042");
  });
  it.each([
    ["T-12", 12],
    ["t-12", 12],
    ["#12", 12],
    [" 12 ", 12],
    ["T12", null],
    ["12a", null],
    ["", null],
    ["0", null],
    ["1234567890", null],
  ])("parseTaskNumber(%j) = %j", (input, expected) => {
    expect(parseTaskNumber(input)).toBe(expected);
  });
});

describe("atraso (D12)", () => {
  it("hoje no fuso da organização, inclusive na virada do dia", () => {
    // 02:30 UTC de 25/11 ainda é 24/11 em São Paulo (UTC-3).
    const now = new Date("2026-11-25T02:30:00Z");
    expect(todayInTimeZone("America/Sao_Paulo", now)).toBe("2026-11-24");
    expect(todayInTimeZone("UTC", now)).toBe("2026-11-25");
  });
  it.each([
    ["2026-11-23", "NOT_STARTED", true],
    ["2026-11-23", "IN_PROGRESS", true],
    ["2026-11-23", "DONE", false],
    ["2026-11-23", "CANCELED", false],
    ["2026-11-24", "IN_PROGRESS", false],
    [null, "IN_PROGRESS", false],
  ] as const)("vencimento %s em %s → %s", (due, category, expected) => {
    expect(isOverdue(due, category, "2026-11-24")).toBe(expected);
  });
});

describe("data de conclusão (R7)", () => {
  const now = new Date("2026-03-10T12:00:00.000Z");

  it.each([
    ["NOT_STARTED", "DONE", now],
    ["CANCELED", "DONE", now],
    ["DONE", "IN_PROGRESS", null],
    ["DONE", "CANCELED", null],
    ["DONE", "DONE", undefined],
    ["NOT_STARTED", "IN_PROGRESS", undefined],
  ] as const)("de %s para %s → %s", (from, to, expected) => {
    expect(completionChange(from, to, now)).toBe(expected);
  });

  it.each([
    ["2026-03-11", "2026-03-10", true],
    ["2026-03-10", "2026-03-10", false],
    ["2026-03-09", "2026-03-10", false],
    ["2026-03-11", null, false],
    [null, "2026-03-10", false],
  ] as const)(
    "concluída em %s, vencimento %s: atraso %s",
    (completedOn, dueDate, expected) => {
      expect(isCompletedLate(completedOn, dueDate)).toBe(expected);
    },
  );
});

describe("andamento consolidado (D13)", () => {
  it("conta por categoria e soma a estimativa sem as canceladas", () => {
    expect(
      summarizeProgress([
        {
          category: "DONE",
          overdue: false,
          blocked: false,
          estimateMinutes: 60,
        },
        {
          category: "IN_PROGRESS",
          overdue: true,
          blocked: true,
          estimateMinutes: 30,
        },
        {
          category: "CANCELED",
          overdue: false,
          blocked: false,
          estimateMinutes: 120,
        },
        {
          category: "NOT_STARTED",
          overdue: false,
          blocked: false,
          estimateMinutes: null,
        },
      ]),
    ).toEqual({
      total: 4,
      byCategory: { NOT_STARTED: 1, IN_PROGRESS: 1, DONE: 1, CANCELED: 1 },
      overdue: 1,
      blocked: 1,
      estimateTotalMinutes: 90,
      estimateDoneMinutes: 60,
    });
  });
  it("lista vazia dá zeros", () => {
    expect(summarizeProgress([]).total).toBe(0);
  });
});

describe("horas e minutos", () => {
  it.each([
    ["1", 60],
    ["1,5", 90],
    ["1.25", 75],
    ["0", 0],
  ])("hoursToMinutes(%j) = %j", (input, expected) => {
    expect(hoursToMinutes(input)).toBe(expected);
  });
  it.each(["", "abc", "-1", "1,234", "100000"])(
    "hoursToMinutes(%j) = null",
    (input) => {
      expect(hoursToMinutes(input)).toBeNull();
    },
  );
  it("minutesToHours usa vírgula e até duas casas", () => {
    expect(minutesToHours(90)).toBe("1,5");
    expect(minutesToHours(75)).toBe("1,25");
    expect(minutesToHours(60)).toBe("1");
  });
});
