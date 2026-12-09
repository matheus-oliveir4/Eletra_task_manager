import { describe, expect, it } from "vitest";
import { taskNeighbors } from "@/lib/task-neighbors";

describe("taskNeighbors", () => {
  const order = [4, 9, 2, 7];

  it("devolve a anterior e a próxima na ordem visível da lista", () => {
    expect(taskNeighbors(order, 9)).toEqual({ previous: 4, next: 2 });
  });

  it("nas pontas falta um dos lados", () => {
    expect(taskNeighbors(order, 4)).toEqual({ previous: null, next: 9 });
    expect(taskNeighbors(order, 7)).toEqual({ previous: 2, next: null });
  });

  it("sem ordem ou fora dela não há navegação", () => {
    expect(taskNeighbors([], 9)).toBeNull();
    expect(taskNeighbors(order, 99)).toBeNull();
  });
});
