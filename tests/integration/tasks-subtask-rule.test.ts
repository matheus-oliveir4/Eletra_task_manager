import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { requireUser, type CurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { batchUpdate } from "@/server/tasks/batch";
import { changeTaskStatusAction } from "@/server/tasks/actions";
import {
  addChecklistItem,
  convertChecklistItem,
} from "@/server/tasks/checklist";
import { duplicateTask } from "@/server/tasks/duplicate";
import {
  changeTaskStatus,
  createTask as createTaskService,
  restoreTask,
} from "@/server/tasks/mutations";
import {
  createOrganization,
  createProject,
  createSpace,
  createTask,
  createUser,
} from "./helpers/fixtures";

type TestUser = Awaited<ReturnType<typeof createUser>>;
type TestTask = Awaited<ReturnType<typeof createTask>>;

const actor = (user: TestUser) => ({
  id: user.id,
  role: user.role,
  status: user.status,
  organizationId: user.organizationId,
});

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
  const statuses = await db.taskStatus.findMany({
    where: { projectId: project.id },
  });
  const statusId = (name: string) => {
    const status = statuses.find((item) => item.name === name);
    if (!status) throw new Error(`Status ausente: ${name}`);
    return status.id;
  };
  const task = (options: Partial<Parameters<typeof createTask>[0]> = {}) =>
    createTask({
      projectId: project.id,
      createdById: manager.id,
      ...options,
    });
  const current: CurrentUser = {
    ...manager,
    organization: { name: "Eletra Teste", timezone: "America/Sao_Paulo" },
  };
  vi.mocked(requireUser).mockResolvedValue(current);
  return { manager: actor(manager), project, statusId, task };
}

let w: Awaited<ReturnType<typeof world>>;

beforeEach(async () => {
  w = await world();
});

const reload = (task: TestTask) =>
  db.task.findUniqueOrThrow({
    where: { id: task.id },
    include: { status: true },
  });

const move = async (task: TestTask, status: string) =>
  changeTaskStatus(w.manager, {
    taskId: task.id,
    version: (await reload(task)).version,
    statusId: w.statusId(status),
  });

const open = (...numbers: number[]) =>
  numbers.length === 1
    ? `Subtarefa em aberto: T-${numbers[0]}. Conclua ou cancele antes.`
    : `Subtarefas em aberto: ${numbers.map((n) => `T-${n}`).join(" e ")}. Conclua ou cancele antes.`;
const reopenFirst = (task: TestTask) =>
  `A tarefa principal T-${task.number} está concluída. Reabra-a antes.`;

describe("concluir exige as subtarefas encerradas", () => {
  it("recusa com a lista das subtarefas em aberto e não grava nada", async () => {
    const parent = await w.task({ statusName: "Em andamento" });
    const first = await w.task({ parentId: parent.id });
    const second = await w.task({
      parentId: parent.id,
      statusName: "Em revisão",
    });
    await w.task({ parentId: parent.id, statusName: "Concluído" });

    await expect(move(parent, "Concluído")).rejects.toThrow(
      open(first.number, second.number),
    );
    const after = await reload(parent);
    expect(after.status.name).toBe("Em andamento");
    expect(after.version).toBe(parent.version);
  });

  it("a action devolve o motivo no campo de status", async () => {
    const parent = await w.task();
    const child = await w.task({ parentId: parent.id });
    const data = new FormData();
    data.set("taskId", parent.id);
    data.set("version", String(parent.version));
    data.set("statusId", w.statusId("Concluído"));
    expect(
      await changeTaskStatusAction({ status: "idle" }, data),
    ).toMatchObject({
      status: "error",
      message: open(child.number),
      fieldErrors: { statusId: [open(child.number)] },
    });
  });

  it("vale também para a sub-subtarefa, mesmo sob subtarefa cancelada", async () => {
    const parent = await w.task();
    const child = await w.task({
      parentId: parent.id,
      statusName: "Cancelado",
    });
    const grandchild = await w.task({ parentId: child.id });
    await expect(move(parent, "Concluído")).rejects.toThrow(
      open(grandchild.number),
    );
  });

  it("subtarefa concluída, cancelada ou arquivada não segura", async () => {
    const parent = await w.task();
    await w.task({ parentId: parent.id, statusName: "Concluído" });
    await w.task({ parentId: parent.id, statusName: "Cancelado" });
    await w.task({ parentId: parent.id, archived: true });
    await move(parent, "Concluído");
    expect((await reload(parent)).status.name).toBe("Concluído");
  });

  it("cancelar a principal não exige nada das subtarefas", async () => {
    const parent = await w.task();
    await w.task({ parentId: parent.id });
    await move(parent, "Cancelado");
    expect((await reload(parent)).status.name).toBe("Cancelado");
  });

  it("no lote, a principal e as subtarefas marcadas concluem juntas", async () => {
    const parent = await w.task();
    const child = await w.task({ parentId: parent.id });
    const grandchild = await w.task({ parentId: child.id });
    const result = await batchUpdate(w.manager, {
      projectId: w.project.id,
      action: "status",
      statusId: w.statusId("Concluído"),
      items: [parent, child, grandchild].map((task) => ({
        taskId: task.id,
        version: task.version,
      })),
    });
    expect(result).toMatchObject({ updated: 3, failed: [] });
  });
});

describe("principal concluída não recebe trabalho aberto", () => {
  it("recusa reabrir a subtarefa, também quando a concluída é a avó", async () => {
    const parent = await w.task({ statusName: "Concluído" });
    const child = await w.task({
      parentId: parent.id,
      statusName: "Concluído",
    });
    const middle = await w.task({
      parentId: parent.id,
      statusName: "Cancelado",
    });
    const grandchild = await w.task({
      parentId: middle.id,
      statusName: "Concluído",
    });
    await expect(move(child, "Em andamento")).rejects.toThrow(
      reopenFirst(parent),
    );
    await expect(move(grandchild, "A fazer")).rejects.toThrow(
      reopenFirst(parent),
    );
    expect((await reload(child)).status.name).toBe("Concluído");
  });

  it("deixa encerrar a subtarefa que já estava aberta (dados anteriores à regra)", async () => {
    const parent = await w.task({ statusName: "Concluído" });
    const child = await w.task({
      parentId: parent.id,
      statusName: "Em revisão",
    });
    await move(child, "Em andamento");
    await move(child, "Cancelado");
    expect((await reload(child)).status.name).toBe("Cancelado");
  });

  it("recusa criar subtarefa", async () => {
    const parent = await w.task({ statusName: "Concluído" });
    await expect(
      createTaskService(w.manager, {
        projectId: w.project.id,
        parentNumber: parent.number,
        listId: null,
        title: "Nova",
        description: null,
        type: "ACTIVITY",
        acceptanceCriteria: null,
        priority: "MEDIUM",
        startDate: null,
        dueDate: null,
        estimate: null,
        assigneeId: null,
      }),
    ).rejects.toThrow(reopenFirst(parent));
    expect(await db.task.count({ where: { parentId: parent.id } })).toBe(0);
  });

  it("recusa converter item da checklist, e o item fica", async () => {
    const parent = await w.task({ statusName: "Concluído" });
    await addChecklistItem(w.manager, { taskId: parent.id, text: "Lacres" });
    const item = await db.checklistItem.findFirstOrThrow({
      where: { taskId: parent.id },
    });
    await expect(
      convertChecklistItem(w.manager, {
        itemId: item.id,
        version: item.version,
      }),
    ).rejects.toThrow(reopenFirst(parent));
    expect(await db.checklistItem.count({ where: { id: item.id } })).toBe(1);
  });

  it("recusa duplicar a subtarefa, porque a cópia nasce aberta", async () => {
    const parent = await w.task({ statusName: "Concluído" });
    const child = await w.task({
      parentId: parent.id,
      statusName: "Concluído",
    });
    await expect(
      duplicateTask(w.manager, { taskId: child.id, includeSubtasks: false }),
    ).rejects.toThrow(reopenFirst(parent));
  });

  it("recusa restaurar subtarefa aberta, e aceita a concluída", async () => {
    const parent = await w.task({ statusName: "Concluído" });
    const pending = await w.task({ parentId: parent.id, archived: true });
    const done = await w.task({
      parentId: parent.id,
      statusName: "Concluído",
      archived: true,
    });
    await expect(
      restoreTask(w.manager, { taskId: pending.id, version: pending.version }),
    ).rejects.toThrow(reopenFirst(parent));
    expect((await reload(pending)).archivedAt).not.toBeNull();

    await restoreTask(w.manager, { taskId: done.id, version: done.version });
    expect((await reload(done)).archivedAt).toBeNull();
  });

  it("concluir a principal e reabrir a subtarefa ao mesmo tempo nunca deixa as duas coisas", async () => {
    for (let round = 0; round < 5; round += 1) {
      const parent = await w.task();
      const child = await w.task({
        parentId: parent.id,
        statusName: "Concluído",
      });
      await Promise.allSettled([
        move(parent, "Concluído"),
        move(child, "Em andamento"),
      ]);
      const both =
        (await reload(parent)).status.name === "Concluído" &&
        (await reload(child)).status.name === "Em andamento";
      expect(both).toBe(false);
    }
  });
});
