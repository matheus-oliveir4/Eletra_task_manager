import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import { requireUser, type CurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { FORBIDDEN_MESSAGE, NOT_FOUND_MESSAGE } from "@/server/errors";
import {
  addTasksToSprintAction,
  moveTaskToSprintAction,
  removeTasksFromSprintAction,
  reorderBacklogAction,
} from "@/server/sprints/actions";
import { listBacklog, type BacklogFilters } from "@/server/sprints/queries";
import {
  createOrganization,
  createProject,
  createSpace,
  createSprint,
  createTask,
  createUser,
  openSprintTask,
  shareWith,
} from "./helpers/fixtures";

const IDLE = { status: "idle" } as const;
const PROJECT_ARCHIVED = "Este projeto está arquivado. Restaure-o para editar.";
const SPRINT_CLOSED = "Esta sprint já foi encerrada ou cancelada.";
const IN_OTHER_SPRINT = "Esta tarefa já está em outra sprint.";
const NOT_PLANNABLE =
  "Só tarefas principais abertas e sem sprint entram numa sprint.";

function form(values: Record<string, string | number>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values))
    data.set(key, String(value));
  return data;
}

type TestUser = Awaited<ReturnType<typeof createUser>>;

function actAs(user: TestUser) {
  const current: CurrentUser = {
    ...user,
    organization: { name: "Eletra Teste", timezone: "America/Sao_Paulo" },
  };
  vi.mocked(requireUser).mockResolvedValue(current);
}

async function world() {
  const org = await createOrganization();
  const organizationId = org.id;
  const user = (role: "MEMBER" | "GUEST", name: string) =>
    createUser({ organizationId, role, name });
  const manager = await user("MEMBER", "Gina Gestora");
  const editor = await user("MEMBER", "Edu Editor");
  const viewer = await user("MEMBER", "Vera Leitora");
  const outsider = await user("MEMBER", "Otto Fora");
  const space = await createSpace({ organizationId, createdById: manager.id });
  const project = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Alfa",
  });
  const other = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Beta",
  });
  for (const [userId, level] of [
    [editor.id, "EDIT"],
    [viewer.id, "VIEW"],
  ] as const)
    await shareWith({
      organizationId,
      projectId: project.id,
      createdById: manager.id,
      userId,
      level,
    });
  const task = (extra: Partial<Parameters<typeof createTask>[0]> = {}) =>
    createTask({ projectId: project.id, createdById: manager.id, ...extra });
  const a = await task({ title: "A" });
  const b = await task({ title: "B" });
  const c = await task({ title: "C" });
  const sprint = (
    name: string,
    status: "PLANNED" | "ACTIVE" | "CLOSED" = "PLANNED",
  ) =>
    createSprint({
      organizationId,
      projectId: project.id,
      ownerId: manager.id,
      name,
      status,
    });
  actAs(editor);
  return {
    organizationId,
    manager,
    editor,
    viewer,
    outsider,
    project,
    other,
    task,
    sprint,
    a,
    b,
    c,
  };
}

type World = Awaited<ReturnType<typeof world>>;

const backlog = async (w: World, filters: BacklogFilters = {}) =>
  listBacklog(await requireUser(), w.project.id, filters);

const titles = async (w: World, filters: BacklogFilters = {}) =>
  (await backlog(w, filters)).rows.map((row) => row.title);

const ids = (...tasks: { id: string }[]) => tasks.map((t) => t.id).join(",");

const add = (sprintId: string, ...tasks: { id: string }[]) =>
  addTasksToSprintAction(IDLE, form({ sprintId, taskIds: ids(...tasks) }));
const remove = (sprintId: string, ...tasks: { id: string }[]) =>
  removeTasksFromSprintAction(IDLE, form({ sprintId, taskIds: ids(...tasks) }));
const move = (w: World, task: { id: string }, direction: string) =>
  reorderBacklogAction(
    IDLE,
    form({ projectId: w.project.id, taskId: task.id, move: direction }),
  );

const openLinks = (taskId: string) =>
  db.sprintTask.findMany({ where: { taskId, removedAt: null } });

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("listBacklog (R2)", () => {
  it("só principais abertas, sem sprint e não arquivadas", async () => {
    const w = await world();
    await w.task({ title: "Sub", parentId: w.a.id });
    await w.task({ title: "Feita", statusName: "Concluído" });
    await w.task({ title: "Cancelada", statusName: "Cancelado" });
    await w.task({ title: "Arquivada", archived: true });
    await w.task({ title: "Em andamento", statusName: "Em andamento" });
    const inSprint = await w.task({ title: "Na sprint" });
    const sprint = await w.sprint("S1");
    await openSprintTask({
      organizationId: w.organizationId,
      sprintId: sprint.id,
      taskId: inSprint.id,
      addedById: w.manager.id,
    });
    await createTask({
      projectId: w.other.id,
      createdById: w.manager.id,
      title: "Outro projeto",
    });

    expect(await titles(w)).toEqual(["A", "B", "C", "Em andamento"]);
  });

  it("marcadores: sem responsável, sem estimativa e sem descrição", async () => {
    const w = await world();
    await db.task.update({
      where: { id: w.b.id },
      data: {
        assigneeId: w.editor.id,
        estimateMinutes: 120,
        description: "Texto",
      },
    });

    const { rows } = await backlog(w);

    expect(rows.find((row) => row.title === "A")?.flags).toEqual({
      noAssignee: true,
      noEstimate: true,
      noDescription: true,
    });
    expect(rows.find((row) => row.title === "B")?.flags).toEqual({
      noAssignee: false,
      noEstimate: false,
      noDescription: false,
    });
  });

  it("filtros por responsável (inclui 'none'), prioridade e marcador", async () => {
    const w = await world();
    await db.task.update({
      where: { id: w.a.id },
      data: { assigneeId: w.editor.id, priority: "HIGH" },
    });
    await db.task.update({
      where: { id: w.b.id },
      data: { estimateMinutes: 60 },
    });

    expect(await titles(w, { assigneeId: w.editor.id })).toEqual(["A"]);
    expect(await titles(w, { assigneeId: "none" })).toEqual(["B", "C"]);
    expect(await titles(w, { priority: "HIGH" })).toEqual(["A"]);
    expect(await titles(w, { flag: "noEstimate" })).toEqual(["A", "C"]);
    expect(await titles(w, { flag: "noAssignee", priority: "MEDIUM" })).toEqual(
      ["B", "C"],
    );
  });

  it("traz as sprints Planejadas e Em andamento e a permissão de planejar", async () => {
    const w = await world();
    await w.sprint("Planejada", "PLANNED");
    await w.sprint("Ativa", "ACTIVE");
    await w.sprint("Encerrada", "CLOSED");

    const result = await backlog(w);
    expect(result.sprints.map((sprint) => sprint.name).sort()).toEqual([
      "Ativa",
      "Planejada",
    ]);
    expect(result.can.plan).toBe(true);

    actAs(w.viewer);
    expect((await backlog(w)).can.plan).toBe(false);
  });

  it("quem não vê o projeto recebe 'não encontrado'", async () => {
    const w = await world();
    actAs(w.outsider);

    await expect(backlog(w)).rejects.toMatchObject({
      message: NOT_FOUND_MESSAGE,
    });
  });
});

describe("addTasksToSprintAction (R3)", () => {
  it("inclui, tira do backlog e registra as auditorias", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");

    const state = await add(sprint.id, w.a, w.c);

    expect(state).toMatchObject({
      status: "success",
      message: "Tarefas incluídas na sprint.",
    });
    expect(await titles(w)).toEqual(["B"]);
    expect((await openLinks(w.a.id))[0]).toMatchObject({
      sprintId: sprint.id,
      addedById: w.editor.id,
      baselineSet: false,
    });
    const planned = await db.auditLog.findFirstOrThrow({
      where: { entityId: sprint.id, action: "sprint.plan" },
    });
    expect(planned.after).toMatchObject({
      added: [w.a.number, w.c.number].sort((x, y) => x - y),
      whileActive: false,
    });
    expect(
      await db.auditLog.count({
        where: {
          entityType: "task",
          action: "task.sprint",
          entityId: { in: [w.a.id, w.c.id] },
        },
      }),
    ).toBe(2);
  });

  it("sprint Em andamento aceita e a auditoria marca whileActive", async () => {
    const w = await world();
    const sprint = await w.sprint("Ativa", "ACTIVE");

    expect(await add(sprint.id, w.a)).toMatchObject({ status: "success" });

    const audit = await db.auditLog.findFirstOrThrow({
      where: { entityId: sprint.id, action: "sprint.plan" },
    });
    expect(audit.after).toMatchObject({ whileActive: true });
  });

  it("recusa subtarefa, concluída, cancelada e arquivada sem gravar nada", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");
    const sub = await w.task({ parentId: w.a.id });
    const done = await w.task({ statusName: "Concluído" });
    const canceled = await w.task({ statusName: "Cancelado" });
    const archived = await w.task({ archived: true });

    for (const task of [sub, done, canceled, archived])
      expect(await add(sprint.id, w.b, task)).toMatchObject({
        status: "error",
        message: NOT_PLANNABLE,
      });
    expect(await db.sprintTask.count()).toBe(0);
  });

  it("tarefa de outro projeto que a pessoa não vê dá 'não encontrado'", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");
    const foreign = await createTask({
      projectId: w.other.id,
      createdById: w.manager.id,
    });

    expect(await add(sprint.id, w.a, foreign)).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
    expect(await db.sprintTask.count()).toBe(0);
  });

  it("tarefa visível de outro projeto é recusada como não planejável", async () => {
    const w = await world();
    await shareWith({
      organizationId: w.organizationId,
      projectId: w.other.id,
      createdById: w.manager.id,
      userId: w.editor.id,
      level: "EDIT",
    });
    const sprint = await w.sprint("S1");
    const foreign = await createTask({
      projectId: w.other.id,
      createdById: w.manager.id,
    });

    expect(await add(sprint.id, foreign)).toMatchObject({
      status: "error",
      message: NOT_PLANNABLE,
    });
    expect(await db.sprintTask.count()).toBe(0);
  });

  it("tarefa já em outra sprint é recusada", async () => {
    const w = await world();
    const first = await w.sprint("S1");
    const second = await w.sprint("S2");
    await add(first.id, w.a);

    expect(await add(second.id, w.a)).toMatchObject({
      status: "error",
      message: IN_OTHER_SPRINT,
    });
    expect(await openLinks(w.a.id)).toHaveLength(1);
  });

  it("corrida: a mesma tarefa em duas sprints entra em uma só", async () => {
    const w = await world();
    const first = await w.sprint("S1");
    const second = await w.sprint("S2");

    const states = await Promise.all([add(first.id, w.a), add(second.id, w.a)]);

    expect(states.filter((state) => state.status === "success")).toHaveLength(
      1,
    );
    const failed = states.find((state) => state.status === "error");
    expect(failed).toMatchObject({ message: IN_OTHER_SPRINT });
    expect(await openLinks(w.a.id)).toHaveLength(1);
  });

  it("sprint Encerrada recusa", async () => {
    const w = await world();
    const sprint = await w.sprint("Fim", "CLOSED");

    expect(await add(sprint.id, w.a)).toMatchObject({
      status: "error",
      message: SPRINT_CLOSED,
    });
  });

  it("leitora não planeja; quem não vê o projeto recebe 'não encontrado'", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");

    actAs(w.viewer);
    expect(await add(sprint.id, w.a)).toMatchObject({
      message: FORBIDDEN_MESSAGE,
    });
    actAs(w.outsider);
    expect(await add(sprint.id, w.a)).toMatchObject({
      message: NOT_FOUND_MESSAGE,
    });
    expect(await db.sprintTask.count()).toBe(0);
  });

  it("projeto arquivado recusa", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });

    expect(await add(sprint.id, w.a)).toMatchObject({
      status: "error",
      message: PROJECT_ARCHIVED,
    });
  });

  it("entrada inválida (lista vazia) é recusada", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");

    const state = await addTasksToSprintAction(
      IDLE,
      form({ sprintId: sprint.id, taskIds: " " }),
    );

    expect(state).toMatchObject({ status: "error" });
  });
});

describe("removeTasksFromSprintAction (R3)", () => {
  it("fecha a participação com RETURNED e a tarefa volta ao backlog na mesma posição", async () => {
    const w = await world();
    await db.task.update({
      where: { id: w.a.id },
      data: { backlogPosition: 1 },
    });
    await db.task.update({
      where: { id: w.b.id },
      data: { backlogPosition: 2 },
    });
    await db.task.update({
      where: { id: w.c.id },
      data: { backlogPosition: 3 },
    });
    const sprint = await w.sprint("S1");
    await add(sprint.id, w.b);
    expect(await titles(w)).toEqual(["A", "C"]);

    const state = await remove(sprint.id, w.b);

    expect(state).toMatchObject({
      status: "success",
      message: "Tarefas devolvidas ao backlog.",
    });
    const closed = await db.sprintTask.findFirstOrThrow({
      where: { taskId: w.b.id },
    });
    expect(closed).toMatchObject({
      outcome: "RETURNED",
      removedById: w.editor.id,
    });
    expect(closed.removedAt).not.toBeNull();
    expect(
      (await db.task.findUniqueOrThrow({ where: { id: w.b.id } }))
        .backlogPosition,
    ).toBe(2);
    expect(await titles(w)).toEqual(["A", "B", "C"]);
    expect(
      await db.auditLog.count({
        where: { entityId: sprint.id, action: "sprint.unplan" },
      }),
    ).toBe(1);
  });

  it("tarefa que não está na sprint dá 'não encontrado' e nada muda", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");
    const other = await w.sprint("S2");
    await add(other.id, w.a);

    expect(await remove(sprint.id, w.a)).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
    expect(await openLinks(w.a.id)).toHaveLength(1);
  });

  it("sprint Encerrada recusa; leitora não remove", async () => {
    const w = await world();
    const closed = await w.sprint("Fim", "CLOSED");
    expect(await remove(closed.id, w.a)).toMatchObject({
      message: SPRINT_CLOSED,
    });

    const sprint = await w.sprint("S1");
    await add(sprint.id, w.a);
    actAs(w.viewer);
    expect(await remove(sprint.id, w.a)).toMatchObject({
      message: FORBIDDEN_MESSAGE,
    });
  });
});

describe("reorderBacklogAction (R2)", () => {
  it("sobe, desce e vai ao topo; as posições ficam de 1 a n e persistem", async () => {
    const w = await world();

    expect(await move(w, w.c, "up")).toMatchObject({
      status: "success",
      message: "Ordem do backlog atualizada.",
    });
    expect(await titles(w)).toEqual(["A", "C", "B"]);

    await move(w, w.a, "down");
    expect(await titles(w)).toEqual(["C", "A", "B"]);

    await move(w, w.b, "top");
    expect(await titles(w)).toEqual(["B", "C", "A"]);

    const { rows } = await backlog(w);
    expect(rows.map((row) => row.position)).toEqual([1, 2, 3]);
  });

  it("nos extremos não muda a ordem", async () => {
    const w = await world();

    await move(w, w.a, "up");
    await move(w, w.c, "down");

    expect(await titles(w)).toEqual(["A", "B", "C"]);
  });

  it("tarefa fora do backlog dá 'não encontrado'", async () => {
    const w = await world();
    const sprint = await w.sprint("S1");
    await add(sprint.id, w.a);

    expect(await move(w, w.a, "top")).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
  });

  it("leitora não reordena; movimento inválido é recusado", async () => {
    const w = await world();

    expect(await move(w, w.b, "left")).toMatchObject({ status: "error" });
    actAs(w.viewer);
    expect(await move(w, w.b, "top")).toMatchObject({
      message: FORBIDDEN_MESSAGE,
    });
    expect(await titles(w)).toEqual(["A", "B", "C"]);
  });
});

describe("moveTaskToSprintAction (troca atômica de sprint)", () => {
  const swap = (from: string, to: string, task: { id: string }) =>
    moveTaskToSprintAction(
      IDLE,
      form({ taskId: task.id, fromSprintId: from, toSprintId: to }),
    );

  it("fecha a participação na origem (RETURNED) e abre na destino, com as auditorias", async () => {
    const w = await world();
    const from = await w.sprint("Origem");
    const to = await w.sprint("Destino");
    await add(from.id, w.a);

    const state = await swap(from.id, to.id, w.a);

    expect(state).toMatchObject({
      status: "success",
      message: "Tarefa movida de sprint.",
    });
    const links = await openLinks(w.a.id);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ sprintId: to.id, addedById: w.editor.id });
    const old = await db.sprintTask.findFirstOrThrow({
      where: { taskId: w.a.id, sprintId: from.id },
    });
    expect(old).toMatchObject({
      outcome: "RETURNED",
      removedById: w.editor.id,
    });
    const events = await db.auditLog.findMany({
      where: { entityId: w.a.id, action: "task.sprint" },
      orderBy: { createdAt: "asc" },
    });
    expect(events.map((e) => (e.after as { event: string }).event)).toEqual([
      "added",
      "removed",
      "added",
    ]);
  });

  it("destino recusa: a tarefa continua na origem, nada é gravado", async () => {
    const w = await world();
    const from = await w.sprint("Origem");
    const closed = await w.sprint("Fim", "CLOSED");
    await add(from.id, w.a);

    expect(await swap(from.id, closed.id, w.a)).toMatchObject({
      status: "error",
      message: SPRINT_CLOSED,
    });

    const links = await openLinks(w.a.id);
    expect(links).toHaveLength(1);
    expect(links[0]!.sprintId).toBe(from.id);
    expect(
      await db.auditLog.count({
        where: { entityId: w.a.id, action: "task.sprint" },
      }),
    ).toBe(1);
  });

  it("destino de outro projeto: recusa como não planejável e a tarefa fica onde estava", async () => {
    const w = await world();
    const from = await w.sprint("Origem");
    const foreign = await createSprint({
      organizationId: w.organizationId,
      projectId: w.other.id,
      ownerId: w.manager.id,
      name: "De outro projeto",
    });
    await add(from.id, w.a);

    const state = await swap(from.id, foreign.id, w.a);

    expect(state).toMatchObject({ status: "error" });
    const links = await openLinks(w.a.id);
    expect(links).toHaveLength(1);
    expect(links[0]!.sprintId).toBe(from.id);
  });

  it("tarefa que não está na origem dá 'não encontrado' e nada muda", async () => {
    const w = await world();
    const from = await w.sprint("Origem");
    const to = await w.sprint("Destino");
    const third = await w.sprint("Terceira");
    await add(third.id, w.a);

    expect(await swap(from.id, to.id, w.a)).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
    expect((await openLinks(w.a.id))[0]!.sprintId).toBe(third.id);
  });

  it("origem e destino iguais são recusados", async () => {
    const w = await world();
    const from = await w.sprint("Origem");
    await add(from.id, w.a);

    expect(await swap(from.id, from.id, w.a)).toMatchObject({
      status: "error",
    });
    expect(await openLinks(w.a.id)).toHaveLength(1);
  });

  it("leitora não troca; origem Encerrada recusa", async () => {
    const w = await world();
    const from = await w.sprint("Origem");
    const to = await w.sprint("Destino");
    await add(from.id, w.a);

    actAs(w.viewer);
    expect(await swap(from.id, to.id, w.a)).toMatchObject({
      message: FORBIDDEN_MESSAGE,
    });

    actAs(w.editor);
    await db.sprint.update({
      where: { id: from.id },
      data: { status: "CLOSED" },
    });
    expect(await swap(from.id, to.id, w.a)).toMatchObject({
      message: SPRINT_CLOSED,
    });
  });

  it("quem não vê o projeto recebe 'não encontrado'", async () => {
    const w = await world();
    const from = await w.sprint("Origem");
    const to = await w.sprint("Destino");
    await add(from.id, w.a);
    actAs(w.outsider);
    expect(await swap(from.id, to.id, w.a)).toMatchObject({
      message: NOT_FOUND_MESSAGE,
    });
  });

  it("entrada inválida (ids faltando) é recusada", async () => {
    const w = await world();
    expect(
      await moveTaskToSprintAction(IDLE, form({ taskId: w.a.id })),
    ).toMatchObject({
      status: "error",
    });
  });
});
