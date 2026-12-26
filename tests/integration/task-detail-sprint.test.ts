import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { db } from "@/server/db";
import { getTaskDetail } from "@/server/tasks/queries";
import { getTaskTimeline } from "@/server/tasks/timeline";
import {
  addTasksToSprintAction,
  closeSprintAction,
} from "@/server/sprints/actions";
import { requireUser, type CurrentUser } from "@/server/auth/session";
import {
  createOrganization,
  createProject,
  createSpace,
  createSprint,
  createTask,
  createUser,
  shareWith,
} from "./helpers/fixtures";

const IDLE = { status: "idle" } as const;

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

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
  await shareWith({
    organizationId,
    projectId: project.id,
    userId: viewer.id,
    level: "VIEW",
    createdById: manager.id,
  });
  const actAs = (user: typeof manager) => {
    const current: CurrentUser = {
      ...user,
      organization: { name: "Eletra Teste", timezone: "America/Sao_Paulo" },
    };
    vi.mocked(requireUser).mockResolvedValue(current);
    return {
      id: user.id,
      role: user.role,
      status: user.status,
      organizationId: user.organizationId,
    };
  };
  const sprint = (
    name: string,
    status: "PLANNED" | "ACTIVE" | "CLOSED" | "CANCELED" = "PLANNED",
  ) =>
    createSprint({
      organizationId,
      projectId: project.id,
      ownerId: manager.id,
      name,
      status,
    });
  const task = (title: string, extra: { statusName?: string } = {}) =>
    createTask({
      projectId: project.id,
      createdById: manager.id,
      title,
      ...extra,
    });
  return { manager, viewer, project, actAs, sprint, task };
}

let w: Awaited<ReturnType<typeof world>>;

beforeEach(async () => {
  w = await world();
});

describe("getTaskDetail: sprint da tarefa (Task 5.4)", () => {
  it("sem sprint: backlog, com as sprints planejadas e ativas como opções", async () => {
    const actor = w.actAs(w.manager);
    await w.sprint("Planejada", "PLANNED");
    await w.sprint("Ativa", "ACTIVE");
    await w.sprint("Encerrada", "CLOSED");
    const task = await w.task("Solta");

    const { sprint } = await getTaskDetail(actor, w.project.id, task.number);

    expect(sprint.current).toBeNull();
    expect(sprint.history).toEqual([]);
    expect(sprint.canChange).toBe(true);
    expect(sprint.options.map((option) => option.name)).toEqual([
      "Ativa",
      "Planejada",
    ]);
  });

  it("na sprint: a atual com estado e participações fechadas no histórico, com o resultado", async () => {
    const actor = w.actAs(w.manager);
    const old = await w.sprint("Velha", "CLOSED");
    const current = await w.sprint("Atual", "ACTIVE");
    const task = await w.task("Viajante");
    const closed = await db.sprintTask.create({
      data: {
        organizationId: w.project.organizationId,
        sprintId: old.id,
        taskId: task.id,
        addedById: w.manager.id,
        removedAt: new Date("2026-12-10T12:00:00Z"),
        removedById: w.manager.id,
        outcome: "TRANSFERRED",
      },
    });
    await db.sprintTask.create({
      data: {
        organizationId: w.project.organizationId,
        sprintId: current.id,
        taskId: task.id,
        addedById: w.manager.id,
      },
    });

    const { sprint } = await getTaskDetail(actor, w.project.id, task.number);

    expect(sprint.current).toEqual({
      id: current.id,
      name: "Atual",
      status: "ACTIVE",
    });
    expect(sprint.history).toEqual([
      {
        id: closed.id,
        sprintId: old.id,
        name: "Velha",
        outcome: "TRANSFERRED",
        at: new Date("2026-12-10T12:00:00Z"),
      },
    ]);
  });

  it("quem só visualiza vê a sprint, mas não troca", async () => {
    const task = await w.task("Vista");
    const sprint = await w.sprint("Alfa", "PLANNED");
    await db.sprintTask.create({
      data: {
        organizationId: w.project.organizationId,
        sprintId: sprint.id,
        taskId: task.id,
        addedById: w.manager.id,
      },
    });
    const actor = w.actAs(w.viewer);

    const detail = await getTaskDetail(actor, w.project.id, task.number);

    expect(detail.sprint.current?.name).toBe("Alfa");
    expect(detail.sprint.canChange).toBe(false);
    expect(detail.sprint.options).toEqual([]);
  });

  it("subtarefa e tarefa concluída não trocam de sprint", async () => {
    const actor = w.actAs(w.manager);
    await w.sprint("Alfa", "PLANNED");
    const parent = await w.task("Principal");
    const child = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: parent.id,
    });
    const done = await w.task("Feita", { statusName: "Concluído" });

    const childDetail = await getTaskDetail(actor, w.project.id, child.number);
    const doneDetail = await getTaskDetail(actor, w.project.id, done.number);

    expect(childDetail.sprint.applicable).toBe(false);
    expect(childDetail.sprint.canChange).toBe(false);
    expect(doneDetail.sprint.applicable).toBe(true);
    expect(doneDetail.sprint.canChange).toBe(false);
  });

  it("projeto arquivado: só leitura", async () => {
    const actor = w.actAs(w.manager);
    const task = await w.task("Antes de arquivar");
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });

    const { sprint } = await getTaskDetail(actor, w.project.id, task.number);

    expect(sprint.canChange).toBe(false);
  });
});

describe("atividade da tarefa: eventos de sprint (Task 5.4)", () => {
  it("incluir e encerrar a sprint aparecem na linha do tempo", async () => {
    const actor = w.actAs(w.manager);
    const sprint = await w.sprint("Sprint A", "PLANNED");
    const task = await w.task("Com histórico");
    await addTasksToSprintAction(
      IDLE,
      form({ sprintId: sprint.id, taskIds: task.id }),
    );
    // Em andamento para poder encerrar; a participação aberta já existe.
    await db.sprint.update({
      where: { id: sprint.id },
      data: { status: "ACTIVE", startedAt: new Date() },
    });
    const result = await closeSprintAction(
      IDLE,
      form({
        sprintId: sprint.id,
        version: "1",
        summary: "Fechou.",
        decisions: `${task.id}:RETURN`,
      }),
    );
    expect(result.status).toBe("success");

    const timeline = await getTaskTimeline(actor, task.id);
    const lines = timeline.flatMap((entry) => entry.summary);

    expect(lines).toContain("Entrou na sprint Sprint A");
    expect(lines).toContain("Sprint Sprint A encerrada");
  });
});
