import { describe, expect, it } from "vitest";
import {
  PROJECT_PRIORITIES,
  PROJECT_PRIORITY_LABELS,
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
} from "@/lib/projects";

describe("situações e prioridades de projeto", () => {
  it("seguem a ordem do enum do banco", () => {
    expect(PROJECT_STATUSES).toEqual([
      "PLANNED",
      "IN_PROGRESS",
      "PAUSED",
      "DONE",
    ]);
    expect(PROJECT_PRIORITIES).toEqual(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
  });

  it("têm rótulos em português", () => {
    expect(PROJECT_STATUS_LABELS).toEqual({
      PLANNED: "Planejado",
      IN_PROGRESS: "Em andamento",
      PAUSED: "Pausado",
      DONE: "Concluído",
    });
    expect(PROJECT_PRIORITY_LABELS).toEqual({
      LOW: "Baixa",
      MEDIUM: "Média",
      HIGH: "Alta",
      CRITICAL: "Crítica",
    });
  });
});
