import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { requireUser, type CurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { listTasks } from "@/server/tasks/queries";
import { parseTaskListFilters } from "@/lib/validation/tasks";
import {
  createOrganization,
  createProject,
  createSpace,
  createSprint,
  createTask,
  createUser,
  openSprintTask,
} from "./helpers/fixtures";

async function world() {
  const org = await createOrganization();
  const manager = await createUser({
    organizationId: org.id,
    role: "MEMBER",
    name: "Gina Gestora",
  });
  const space = await createSpace({
    organizationId: org.id,
    createdById: manager.id,
  });
  const project = await createProject({
    organizationId: org.id,
    spaceId: space.id,
    managerId: manager.id,
  });
  const other = await createProject({
    organizationId: org.id,
    spaceId: space.id,
    managerId: manager.id,
    name: "Outro",
  });
  const current: CurrentUser = {
    ...manager,
    organization: { name: "Eletra Teste", timezone: "America/Sao_Paulo" },
  };
  vi.mocked(requireUser).mockResolvedValue(current);
  const actor = {
    id: manager.id,
    role: manager.role,
    status: manager.status,
    organizationId: manager.organizationId,
  };
  const task = (title: string, projectId = project.id) =>
    createTask({ projectId, createdById: manager.id, title });
  const sprint = (
    name: string,
    status: "PLANNED" | "ACTIVE" | "CLOSED" | "CANCELED" = "PLANNED",
    projectId = project.id,
    startsAt?: Date,
  ) =>
    createSprint({
      organizationId: org.id,
      projectId,
      ownerId: manager.id,
      name,
      status,
      startsAt,
    });
  const join = (taskId: string, sprintId: string) =>
    openSprintTask({
      organizationId: org.id,
      sprintId,
      taskId,
      addedById: manager.id,
    });
  const list = (filters: Record<string, string> = {}, projectId = project.id) =>
    listTasks(actor, projectId, parseTaskListFilters(filters));
  return { actor, project, other, org, manager, task, sprint, join, list };
}

let w: Awaited<ReturnType<typeof world>>;

beforeEach(async () => {
  w = await world();
});

const titles = (result: Awaited<ReturnType<typeof listTasks>>) =>
  result.groups.flatMap((group) => group.rows.map((row) => row.title));

describe("filtro por sprint na lista (Task 5.1)", () => {
  it("?sprint=<id> traz só as tarefas com participação aberta nela", async () => {
    const sprint = await w.sprint("Sprint A");
    const inside = await w.task("Dentro");
    await w.task("Fora");
    await w.join(inside.id, sprint.id);

    expect(titles(await w.list({ sprint: sprint.id }))).toEqual(["Dentro"]);
  });

  it("participação fechada (removida) não conta como estar na sprint", async () => {
    const sprint = await w.sprint("Sprint A");
    const left = await w.task("Saiu");
    const link = await w.join(left.id, sprint.id);
    await db.sprintTask.update({
      where: { id: link.id },
      data: {
        removedAt: new Date(),
        removedById: w.manager.id,
        outcome: "RETURNED",
      },
    });

    expect(titles(await w.list({ sprint: sprint.id }))).toEqual([]);
    expect(titles(await w.list({ sprint: "backlog" }))).toEqual(["Saiu"]);
  });

  it("as subtarefas acompanham a principal da sprint, sem participação própria (critério 3)", async () => {
    const sprint = await w.sprint("Sprint A");
    const parent = await w.task("Principal");
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      title: "Filha",
      parentId: parent.id,
    });
    await w.join(parent.id, sprint.id);

    const result = await w.list({ sprint: sprint.id });
    expect(titles(result)).toEqual(["Principal"]);
    const row = result.groups.flatMap((group) => group.rows)[0];
    expect(row.subtasks.map((sub) => sub.title)).toEqual(["Filha"]);
    expect(await db.sprintTask.count({ where: { sprintId: sprint.id } })).toBe(
      1,
    );
  });

  it("?sprint=backlog pega as tarefas sem sprint", async () => {
    const sprint = await w.sprint("Sprint A");
    const inside = await w.task("Dentro");
    await w.task("Solta");
    await w.join(inside.id, sprint.id);

    expect(titles(await w.list({ sprint: "backlog" }))).toEqual(["Solta"]);
  });

  it("sprint de outro projeto não traz nenhuma tarefa", async () => {
    const foreign = await w.sprint("Alheia", "PLANNED", w.other.id);
    const foreignTask = await w.task("Do outro", w.other.id);
    await w.join(foreignTask.id, foreign.id);
    await w.task("Daqui");

    expect(titles(await w.list({ sprint: foreign.id }))).toEqual([]);
  });

  it("devolve as sprints Planejada e Em andamento do projeto para o filtro", async () => {
    await w.sprint("Planejada", "PLANNED");
    await w.sprint("Ativa", "ACTIVE");
    await w.sprint("Encerrada", "CLOSED");
    await w.sprint("Cancelada", "CANCELED");
    await w.sprint("Alheia", "PLANNED", w.other.id);

    const { sprints } = await w.list();

    expect(sprints.map((sprint) => sprint.name)).toEqual([
      "Ativa",
      "Planejada",
    ]);
  });
});

describe("agrupar por sprint (Task 5.1)", () => {
  it("um grupo por sprint (Em andamento, depois Planejadas) e o Backlog por último", async () => {
    const planned = await w.sprint(
      "Planejada",
      "PLANNED",
      w.project.id,
      new Date("2026-01-10T12:00:00Z"),
    );
    const active = await w.sprint(
      "Ativa",
      "ACTIVE",
      w.project.id,
      new Date("2026-02-10T12:00:00Z"),
    );
    await w.sprint("Vazia", "PLANNED");
    const a = await w.task("T-planejada");
    const b = await w.task("T-ativa");
    await w.task("T-solta");
    await w.join(a.id, planned.id);
    await w.join(b.id, active.id);

    const { groups, sums } = await w.list({ agrupar: "sprint" });

    expect(groups.map((group) => group.label)).toEqual([
      "Ativa",
      "Planejada",
      "Backlog",
    ]);
    expect(groups.map((group) => group.key)).toEqual([
      active.id,
      planned.id,
      "backlog",
    ]);
    expect(groups.map((group) => group.rows.map((row) => row.title))).toEqual([
      ["T-ativa"],
      ["T-planejada"],
      ["T-solta"],
    ]);
    expect(Object.keys(sums)).toEqual(groups.map((group) => group.key));
  });

  it("tarefa de sprint encerrada volta ao grupo Backlog", async () => {
    const closed = await w.sprint("Velha", "CLOSED");
    const task = await w.task("Sobrou");
    const link = await w.join(task.id, closed.id);
    await db.sprintTask.update({
      where: { id: link.id },
      data: {
        removedAt: new Date(),
        removedById: w.manager.id,
        outcome: "RETURNED",
      },
    });

    const { groups } = await w.list({ agrupar: "sprint" });

    expect(groups.map((group) => group.label)).toEqual(["Backlog"]);
  });

  it("cada linha informa a sprint em que está (ou nenhuma)", async () => {
    const sprint = await w.sprint("Sprint A", "ACTIVE");
    const inside = await w.task("Dentro");
    await w.task("Solta");
    await w.join(inside.id, sprint.id);

    const { groups } = await w.list();
    const rows = groups.flatMap((group) => group.rows);

    expect(rows.find((row) => row.title === "Dentro")?.sprint).toEqual({
      id: sprint.id,
      name: "Sprint A",
      status: "ACTIVE",
    });
    expect(rows.find((row) => row.title === "Solta")?.sprint).toBeNull();
  });
});
