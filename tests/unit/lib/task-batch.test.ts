import { describe, expect, it } from "vitest";
import { batchSummary } from "@/lib/task-batch";

const failure = { number: 1, reason: "x" };

describe("batchSummary (D31)", () => {
  it("conta alteradas, sem mudança e com falha, no singular e no plural", () => {
    expect(batchSummary({ updated: 1, unchanged: 0, failed: [] })).toBe(
      "1 tarefa alterada.",
    );
    expect(batchSummary({ updated: 3, unchanged: 0, failed: [] })).toBe(
      "3 tarefas alteradas.",
    );
    expect(batchSummary({ updated: 2, unchanged: 1, failed: [failure] })).toBe(
      "2 tarefas alteradas, 1 sem mudança, 1 com falha.",
    );
    expect(
      batchSummary({ updated: 0, unchanged: 2, failed: [failure, failure] }),
    ).toBe("Nenhuma tarefa alterada, 2 sem mudança, 2 com falha.");
    expect(batchSummary({ updated: 0, unchanged: 0, failed: [] })).toBe(
      "Nenhuma tarefa alterada.",
    );
  });
});
