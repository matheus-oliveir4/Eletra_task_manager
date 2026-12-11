import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { requireUser, type CurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { batchUpdate } from "@/server/tasks/batch";
import { changeTaskStatus } from "@/server/tasks/mutations";
import { getTaskDetail, listTasks } from "@/server/tasks/queries";
import { removeStatus, updateStatus } from "@/server/tasks/workflow";
import { parseTaskListFilters } from "@/lib/validation/tasks";
import {
  createOrganization,
  createProject,
  createSpace,
  createTask,
  createUser,
} from "./helpers/fixtures";

type TestTask = Awaited<ReturnType<typeof createTask>>;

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
  // Segundo status concluído, para a passagem entre concluídos.
  await db.taskStatus.create({
    data: {
      organizationId: org.id,
      projectId: project.id,
      name: "Entregue",
      nameKey: "entregue",
      color: "SUCCESS",
      category: "DONE",
      position: 10,
    },
  });
  const status = (name: string) =>
    db.taskStatus.findFirstOrThrow({
      where: { projectId: project.id, name },
    });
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
  const actor = {
    id: manager.id,
    role: manager.role,
    status: manager.status,
    organizationId: manager.organizationId,
  };
  return { actor, project, status, task };
}

let w: Awaited<ReturnType<typeof world>>;

beforeEach(async () => {
  w = await world();
});

const reload = (task: TestTask) =>
  db.task.findUniqueOrThrow({ where: { id: task.id } });
const completedAt = async (task: TestTask) => (await reload(task)).completedAt;

const move = async (task: TestTask, name: string) =>
  changeTaskStatus(w.actor, {
    taskId: task.id,
    version: (await reload(task)).version,
    statusId: (await w.status(name)).id,
  });

const OLD = new Date("2026-03-02T15:00:00.000Z");
const setCompletedAt = (task: TestTask, value: Date) =>
  db.task.update({ where: { id: task.id }, data: { completedAt: value } });

const setCategory = async (
  name: string,
  category: "NOT_STARTED" | "IN_PROGRESS" | "DONE" | "CANCELED",
) => {
  const status = await w.status(name);
  await updateStatus(w.actor, {
    projectId: w.project.id,
    statusId: status.id,
    version: status.version,
    name: status.name,
    color: status.color,
    category,
  });
};

const remove = async (name: string, target: string) =>
  removeStatus(w.actor, {
    projectId: w.project.id,
    statusId: (await w.status(name)).id,
    targetStatusId: (await w.status(target)).id,
  });

const entry = async (task: TestTask, name: string, at: Date) =>
  db.auditLog.create({
    data: {
      organizationId: w.actor.organizationId,
      actorId: w.actor.id,
      action: "task.status",
      entityType: "task",
      entityId: task.id,
      after: { statusId: (await w.status(name)).id, statusName: name },
      createdAt: at,
    },
  });

describe("mudança de status", () => {
  it("grava a data ao concluir e apaga ao sair do concluído", async () => {
    const task = await w.task();
    const before = Date.now();
    await move(task, "Concluído");
    const done = await completedAt(task);
    expect(done?.getTime()).toBeGreaterThanOrEqual(before);
    expect(done?.getTime()).toBeLessThanOrEqual(Date.now());

    await move(task, "Em andamento");
    expect(await completedAt(task)).toBeNull();
  });

  it("de um concluído para outro, a data fica", async () => {
    const task = await w.task({ statusName: "Concluído" });
    await setCompletedAt(task, OLD);
    await move(task, "Entregue");
    expect(await completedAt(task)).toEqual(OLD);
  });

  it("cancelar não é concluir", async () => {
    const task = await w.task();
    await move(task, "Cancelado");
    expect(await completedAt(task)).toBeNull();
  });

  it("o lote também grava", async () => {
    const task = await w.task();
    const result = await batchUpdate(w.actor, {
      projectId: w.project.id,
      items: [{ taskId: task.id, version: task.version }],
      action: "status",
      statusId: (await w.status("Concluído")).id,
    });
    expect(result).toMatchObject({ updated: 1, failed: [] });
    expect(await completedAt(task)).toBeInstanceOf(Date);
  });
});

describe("remoção de status", () => {
  it("para um concluído, grava a data do momento, também nas arquivadas", async () => {
    const task = await w.task({ statusName: "Em revisão" });
    const archived = await w.task({
      statusName: "Em revisão",
      archived: true,
    });
    const before = Date.now();
    await remove("Em revisão", "Concluído");
    for (const item of [task, archived])
      expect((await completedAt(item))?.getTime()).toBeGreaterThanOrEqual(
        before,
      );
  });

  it("entre concluídos mantém; para fora do concluído apaga", async () => {
    const task = await w.task({ statusName: "Concluído" });
    await setCompletedAt(task, OLD);
    await remove("Concluído", "Entregue");
    expect(await completedAt(task)).toEqual(OLD);
    await remove("Entregue", "Em andamento");
    expect(await completedAt(task)).toBeNull();
  });
});

describe("categoria do status nas configurações", () => {
  it("ao virar concluído, usa a data em que a tarefa entrou no status", async () => {
    const entered = await w.task({ statusName: "Em revisão" });
    await entry(entered, "Em revisão", new Date("2026-02-01T12:00:00.000Z"));
    await entry(entered, "Em revisão", OLD);
    await entry(entered, "A fazer", new Date("2026-03-20T12:00:00.000Z"));
    const born = await w.task({ statusName: "Em revisão" });
    const other = await w.task({ statusName: "Em andamento" });

    await setCategory("Em revisão", "DONE");

    expect(await completedAt(entered)).toEqual(OLD);
    expect(await completedAt(born)).toEqual((await reload(born)).createdAt);
    expect(await completedAt(other)).toBeNull();
    // Não é edição da tarefa: versão e "atualizada em" ficam como estavam.
    expect(await reload(entered)).toMatchObject({
      version: entered.version,
      updatedAt: entered.updatedAt,
    });
  });

  it("ao deixar de ser concluído, apaga; entre concluídos nada muda", async () => {
    const task = await w.task({ statusName: "Concluído" });
    await setCompletedAt(task, OLD);
    await setCategory("Concluído", "DONE");
    expect(await completedAt(task)).toEqual(OLD);
    await setCategory("Concluído", "IN_PROGRESS");
    expect(await completedAt(task)).toBeNull();
  });
});

describe("consultas", () => {
  const rows = async () =>
    (
      await listTasks(w.actor, w.project.id, parseTaskListFilters({}))
    ).groups.flatMap((group) => group.rows);

  it("o dia da conclusão é o do fuso da organização; atraso só depois do vencimento", async () => {
    // 02h UTC do dia 11 ainda é dia 10 em São Paulo: no prazo.
    const onTime = await w.task({
      statusName: "Concluído",
      dueDate: "2026-03-10",
    });
    await setCompletedAt(onTime, new Date("2026-03-11T02:00:00.000Z"));
    const late = await w.task({
      statusName: "Concluído",
      dueDate: "2026-03-10",
    });
    await setCompletedAt(late, new Date("2026-03-11T04:00:00.000Z"));
    const noDue = await w.task({ statusName: "Concluído" });
    await setCompletedAt(noDue, OLD);
    const open = await w.task({ dueDate: "2026-03-10" });

    const byId = new Map((await rows()).map((row) => [row.id, row]));
    expect(byId.get(onTime.id)).toMatchObject({
      completedOn: "2026-03-10",
      completedLate: false,
    });
    expect(byId.get(late.id)).toMatchObject({
      completedOn: "2026-03-11",
      completedLate: true,
      overdue: false,
    });
    expect(byId.get(noDue.id)).toMatchObject({
      completedOn: "2026-03-02",
      completedLate: false,
    });
    expect(byId.get(open.id)).toMatchObject({
      completedOn: null,
      completedLate: false,
    });

    expect(
      await getTaskDetail(w.actor, w.project.id, late.number),
    ).toMatchObject({ completedOn: "2026-03-11", completedLate: true });
  });
});

describe("migration", () => {
  const backfill = () => {
    const root = join(process.cwd(), "prisma", "migrations");
    const folder = readdirSync(root).find((name) =>
      name.endsWith("_data_de_conclusao"),
    );
    if (!folder) throw new Error("Migration da data de conclusão ausente");
    const sql = readFileSync(join(root, folder, "migration.sql"), "utf8");
    const statement = sql.slice(sql.indexOf('UPDATE "task"'));
    return db.$executeRawUnsafe(statement);
  };

  it("preenche as já concluídas pela entrada no status atual", async () => {
    const entered = await w.task({ statusName: "Entregue" });
    await entry(entered, "Concluído", new Date("2026-02-01T12:00:00.000Z"));
    await entry(entered, "Entregue", OLD);
    const born = await w.task({ statusName: "Concluído" });
    const open = await w.task();
    await entry(open, "A fazer", OLD);

    await backfill();

    expect(await completedAt(entered)).toEqual(OLD);
    expect(await completedAt(born)).toEqual((await reload(born)).createdAt);
    expect(await completedAt(open)).toBeNull();
  });
});
