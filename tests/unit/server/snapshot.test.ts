import { describe, expect, it } from "vitest";
import { userSnapshot } from "@/server/users/snapshot";
import { changedFields, taskSnapshot } from "@/server/tasks/snapshot";

describe("userSnapshot", () => {
  it("não inclui e-mail interno nem username", () => {
    const snapshot = userSnapshot({
      name: "Ana",
      displayUsername: "AB123",
      role: "MEMBER",
      status: "ACTIVE",
      contactEmail: "ana@exemplo.com",
    });
    expect(Object.keys(snapshot)).not.toContain("email");
    expect(Object.keys(snapshot)).not.toContain("username");
    expect(snapshot).toEqual({
      name: "Ana",
      matricula: "AB123",
      role: "MEMBER",
      status: "ACTIVE",
      contactEmail: "ana@exemplo.com",
    });
  });
});

describe("taskSnapshot e changedFields", () => {
  const task = {
    number: 7,
    title: "Medir",
    description: null,
    type: "ACTIVITY",
    acceptanceCriteria: null,
    priority: "MEDIUM",
    statusId: "s1",
    listId: "l1",
    parentId: null,
    assigneeId: null,
    startDate: null,
    dueDate: new Date("2026-12-10T00:00:00.000Z"),
    estimateMinutes: 90,
    blockedReason: null,
    blockedOwnerId: null,
    archivedAt: null,
  };

  it("guarda datas como AAAA-MM-DD, nomes de status e lista e colaboradores ordenados", () => {
    expect(
      taskSnapshot(task, { statusName: "A fazer", listName: "Geral" }, [
        "u2",
        "u1",
      ]),
    ).toMatchObject({
      number: 7,
      dueDate: "2026-12-10",
      startDate: null,
      statusName: "A fazer",
      listName: "Geral",
      collaboratorIds: ["u1", "u2"],
      archived: false,
    });
  });

  it("changedFields devolve só as chaves alteradas, ou null", () => {
    const names = { statusName: "A fazer", listName: "Geral" };
    const before = taskSnapshot(task, names);
    expect(changedFields(before, before)).toBeNull();
    expect(
      changedFields(before, taskSnapshot({ ...task, title: "Novo" }, names)),
    ).toEqual({ before: { title: "Medir" }, after: { title: "Novo" } });
  });
});
