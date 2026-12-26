import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { parseTaskListFilters } from "@/lib/validation/tasks";
import { db } from "@/server/db";
import { DomainError } from "@/server/errors";
import { getCloseSprintPage, getSprintPage } from "@/server/sprints/queries";
import { listTasks } from "@/server/tasks/queries";
import {
  createOrganization,
  createProject,
  createSpace,
  createSprint,
  createTask,
  createUser,
  shareWith,
} from "./helpers/fixtures";

async function world() {
  const org = await createOrganization();
  const organizationId = org.id;
  const manager = await createUser({
    organizationId,
    role: "MEMBER",
    name: "Gina Gestora",
  });
  const viewer = await createUser({
    organizationId,
    role: "MEMBER",
    name: "Vera Leitora",
  });
  const space = await createSpace({ organizationId, createdById: manager.id });
  const project = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
  });
  const other = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Outro",
  });
  await shareWith({
    organizationId,
    projectId: project.id,
    userId: viewer.id,
    level: "VIEW",
    createdById: manager.id,
  });
  const asActor = (user: typeof manager) => ({
    id: user.id,
    role: user.role,
    status: user.status,
    organizationId: user.organizationId,
  });
  const task = (title: string, extra: { statusName?: string } = {}) =>
    createTask({
      projectId: project.id,
      createdById: manager.id,
      title,
      ...extra,
    });
  const sprint = (
    name: string,
    status: "PLANNED" | "ACTIVE" | "CLOSED" | "CANCELED" = "ACTIVE",
    projectId = project.id,
  ) =>
    createSprint({
      organizationId,
      projectId,
      ownerId: manager.id,
      name,
      status,
    });
  const join = (taskId: string, sprintId: string, baselineSet = false) =>
    db.sprintTask.create({
      data: {
        organizationId,
        sprintId,
        taskId,
        addedById: manager.id,
        baselineSet,
      },
    });
  return {
    org,
    manager,
    viewer,
    project,
    other,
    actor: asActor(manager),
    viewerActor: asActor(viewer),
    task,
    sprint,
    join,
  };
}

let w: Awaited<ReturnType<typeof world>>;

beforeEach(async () => {
  w = await world();
});

describe("getSprintPage (Task 5.2)", () => {
  it("devolve a sprint, o fuso da organização e as permissões", async () => {
    const sprint = await w.sprint("Sprint A");

    const page = await getSprintPage(w.actor, w.project.id, sprint.id);

    expect(page.sprint).toMatchObject({
      id: sprint.id,
      name: "Sprint A",
      status: "ACTIVE",
      overdue: false,
      timeZone: "America/Sao_Paulo",
      owner: { id: w.manager.id, name: "Gina Gestora" },
    });
    expect(page.project).toMatchObject({ id: w.project.id, archived: false });
    expect(page.can).toEqual({ manage: true, plan: true, create: true });
  });

  it("indicadores: concluídas/total e soma da estimativa; 'sem dados' sem estimativas", async () => {
    const sprint = await w.sprint("Sprint A");
    const open = await w.task("Aberta");
    const done = await w.task("Feita", { statusName: "Concluído" });
    await w.join(open.id, sprint.id);
    await w.join(done.id, sprint.id);

    const none = await getSprintPage(w.actor, w.project.id, sprint.id);
    expect(none.counts).toEqual({ total: 2, done: 1 });
    expect(none.estimateMinutes).toBeNull();

    await db.task.update({
      where: { id: open.id },
      data: { estimateMinutes: 90 },
    });
    await db.task.update({
      where: { id: done.id },
      data: { estimateMinutes: 30 },
    });
    const some = await getSprintPage(w.actor, w.project.id, sprint.id);
    expect(some.estimateMinutes).toBe(120);
  });

  it("lista as tarefas adicionadas depois do início (sem linha de base)", async () => {
    const sprint = await w.sprint("Sprint A");
    const original = await w.task("Original");
    const later = await w.task("Depois");
    await w.join(original.id, sprint.id, true);
    await w.join(later.id, sprint.id, false);

    const page = await getSprintPage(w.actor, w.project.id, sprint.id);

    expect(page.addedAfterStart).toEqual([later.id]);
  });

  it("Planejada não tem 'adicionada depois'", async () => {
    const sprint = await w.sprint("Sprint A", "PLANNED");
    const task = await w.task("Planejada");
    await w.join(task.id, sprint.id);

    const page = await getSprintPage(w.actor, w.project.id, sprint.id);

    expect(page.addedAfterStart).toEqual([]);
  });

  it("quem só visualiza vê a página, sem permissão de gerir ou planejar", async () => {
    const sprint = await w.sprint("Sprint A");

    const page = await getSprintPage(w.viewerActor, w.project.id, sprint.id);

    expect(page.can).toEqual({
      manage: false,
      plan: false,
      create: false,
    });
  });

  it("sprint de outro projeto ou inexistente: não encontrada", async () => {
    const foreign = await w.sprint("Alheia", "PLANNED", w.other.id);

    await expect(
      getSprintPage(w.actor, w.project.id, foreign.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      getSprintPage(w.actor, w.project.id, "inexistente"),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it("encerrada: indicadores pelo desfecho do ciclo, sem as removidas antes", async () => {
    const closedAt = new Date("2026-12-28T12:00:00Z");
    const sprint = await w.sprint("Velha", "CLOSED");
    await db.sprint.update({
      where: { id: sprint.id },
      data: { closedAt, closedById: w.manager.id, summary: "Fechou." },
    });
    const completed = await w.task("Concluída");
    const returned = await w.task("Devolvida");
    const earlier = await w.task("Tirada no planejamento");
    for (const [task, outcome, removedAt] of [
      [completed, "COMPLETED", closedAt],
      [returned, "RETURNED", closedAt],
      [earlier, "RETURNED", new Date("2026-12-20T12:00:00Z")],
    ] as const) {
      const link = await w.join(task.id, sprint.id, true);
      await db.sprintTask.update({
        where: { id: link.id },
        data: { removedAt, removedById: w.manager.id, outcome },
      });
    }

    const page = await getSprintPage(w.actor, w.project.id, sprint.id);

    expect(page.counts).toEqual({ total: 2, done: 1 });
    expect(page.sprint.summary).toBe("Fechou.");
    // A lista da sprint encerrada traz o ciclo conciliado.
    const result = await listTasks(
      w.actor,
      w.project.id,
      parseTaskListFilters({ sprint: sprint.id }),
    );
    expect(
      result.groups.flatMap((group) => group.rows.map((row) => row.title)),
    ).toEqual(expect.arrayContaining(["Concluída", "Devolvida"]));
    expect(result.total).toBe(2);
  });
});

describe("getCloseSprintPage (Task 5.3)", () => {
  it("resume o ciclo e lista só as pendências; concluída e cancelada fecham sozinhas", async () => {
    const sprint = await w.sprint("Sprint A");
    const done = await w.task("Feita", { statusName: "Concluído" });
    const canceled = await w.task("Cancelada", { statusName: "Cancelado" });
    const open = await w.task("Aberta");
    const blocked = await w.task("Travada");
    await db.task.update({
      where: { id: blocked.id },
      data: {
        blockedAt: new Date(),
        blockedReason: "Falta peça",
        blockedById: w.manager.id,
      },
    });
    for (const task of [done, canceled, open, blocked])
      await w.join(task.id, sprint.id, true);

    const page = await getCloseSprintPage(w.actor, w.project.id, sprint.id);

    expect(page.counts).toEqual({
      completed: 1,
      canceled: 1,
      blocked: 1,
      pending: 2,
    });
    expect(page.pending.map((task) => task.title)).toEqual([
      "Aberta",
      "Travada",
    ]);
    expect(page.pending.find((task) => task.title === "Travada")).toMatchObject(
      { blocked: true, status: expect.any(String) },
    );
    expect(page.sprint).toMatchObject({
      id: sprint.id,
      status: "ACTIVE",
      version: 1,
    });
    expect(page.can.manage).toBe(true);
  });

  it("destinos da transferência: só outras sprints Planejadas do mesmo projeto", async () => {
    const sprint = await w.sprint("Atual", "ACTIVE");
    await w.sprint("Planejada B", "PLANNED");
    await w.sprint("Ativa C", "ACTIVE");
    await w.sprint("Encerrada D", "CLOSED");
    await w.sprint("Planejada alheia", "PLANNED", w.other.id);

    const page = await getCloseSprintPage(w.actor, w.project.id, sprint.id);

    expect(page.targets.map((target) => target.name)).toEqual(["Planejada B"]);
  });

  it("quem só visualiza recebe a página sem permissão de gerir", async () => {
    const sprint = await w.sprint("Sprint A");

    const page = await getCloseSprintPage(
      w.viewerActor,
      w.project.id,
      sprint.id,
    );

    expect(page.can.manage).toBe(false);
  });

  it("sprint de outro projeto: não encontrada", async () => {
    const foreign = await w.sprint("Alheia", "PLANNED", w.other.id);

    await expect(
      getCloseSprintPage(w.actor, w.project.id, foreign.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
