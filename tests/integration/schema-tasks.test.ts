import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { nameKey } from "@/lib/projects";
import { DEFAULT_STATUSES, MAX_ESTIMATE_MINUTES } from "@/lib/tasks";
import {
  createOrganization,
  createProject,
  createSpace,
  createUser,
} from "./helpers/fixtures";

async function base() {
  const org = await createOrganization();
  const user = await createUser({ organizationId: org.id, role: "MEMBER" });
  const space = await createSpace({
    organizationId: org.id,
    createdById: user.id,
  });
  const project = await createProject({
    organizationId: org.id,
    spaceId: space.id,
    managerId: user.id,
  });
  const status = await db.taskStatus.findFirstOrThrow({
    where: { projectId: project.id, category: "NOT_STARTED" },
  });
  const list = await db.taskList.findFirstOrThrow({
    where: { projectId: project.id },
  });
  return { org, user, project, status, list };
}

function taskData(b: Awaited<ReturnType<typeof base>>, number: number) {
  return {
    organizationId: b.org.id,
    projectId: b.project.id,
    number,
    title: `Tarefa ${number}`,
    statusId: b.status.id,
    listId: b.list.id,
    createdById: b.user.id,
  };
}

/** Bloco entre os marcadores da migration (D18), para testar o INSERT dos padrões. */
function defaultsSql(): string {
  const dir = join(process.cwd(), "prisma", "migrations");
  const folder = readdirSync(dir).find((name) =>
    name.endsWith("_tarefas_nucleo"),
  );
  if (!folder) throw new Error("migration tarefas_nucleo não encontrada");
  const sql = readFileSync(join(dir, folder, "migration.sql"), "utf8");
  const match = sql.match(/-- padrões: início\n([\s\S]*?)-- padrões: fim/);
  if (!match) throw new Error("marcadores dos padrões ausentes");
  return match[1];
}

describe("restrições do schema de tarefas", () => {
  it("usa os padrões de tipo, prioridade, profundidade e versão", async () => {
    const b = await base();
    const task = await db.task.create({ data: taskData(b, 1) });
    expect(task).toMatchObject({
      type: "ACTIVITY",
      priority: "MEDIUM",
      depth: 0,
      version: 1,
      archivedAt: null,
    });
  });

  it("número é único por organização", async () => {
    const b = await base();
    await db.task.create({ data: taskData(b, 7) });
    await expect(
      db.task.create({ data: taskData(b, 7) }),
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("recusa profundidade fora de 0 a 2 (task_depth)", async () => {
    const b = await base();
    const root = await db.task.create({ data: taskData(b, 1) });
    await expect(
      db.task.create({
        data: { ...taskData(b, 2), listId: null, parentId: root.id, depth: 3 },
      }),
    ).rejects.toThrow(/task_depth/);
  });

  it("principal tem profundidade 0 e subtarefa não (task_parent_depth)", async () => {
    const b = await base();
    const root = await db.task.create({ data: taskData(b, 12) });
    await expect(
      db.task.create({ data: { ...taskData(b, 13), depth: 1 } }),
    ).rejects.toThrow(/task_parent_depth/);
    await expect(
      db.task.create({
        data: { ...taskData(b, 14), listId: null, parentId: root.id, depth: 0 },
      }),
    ).rejects.toThrow(/task_parent_depth/);
  });

  it("recusa vencimento anterior ao início (task_due_after_start)", async () => {
    const b = await base();
    await expect(
      db.task.create({
        data: {
          ...taskData(b, 3),
          startDate: new Date("2026-12-10"),
          dueDate: new Date("2026-12-01"),
        },
      }),
    ).rejects.toThrow(/task_due_after_start/);
  });

  it("lista só na tarefa principal (task_list_root)", async () => {
    const b = await base();
    const root = await db.task.create({ data: taskData(b, 4) });
    await expect(
      db.task.create({
        data: { ...taskData(b, 5), parentId: root.id, depth: 1 },
      }),
    ).rejects.toThrow(/task_list_root/);
    await expect(
      db.task.create({ data: { ...taskData(b, 6), listId: null } }),
    ).rejects.toThrow(/task_list_root/);
    await expect(
      db.task.create({
        data: { ...taskData(b, 8), listId: null, parentId: root.id, depth: 1 },
      }),
    ).resolves.toMatchObject({ depth: 1 });
  });

  it("campos de bloqueio andam juntos (task_block_fields)", async () => {
    const b = await base();
    await expect(
      db.task.create({
        data: { ...taskData(b, 9), blockedReason: "Falta peça" },
      }),
    ).rejects.toThrow(/task_block_fields/);
    await expect(
      db.task.create({
        data: { ...taskData(b, 15), blockedOwnerId: b.user.id },
      }),
    ).rejects.toThrow(/task_block_fields/);
    await expect(
      db.task.create({
        data: {
          ...taskData(b, 10),
          blockedReason: "Falta peça",
          blockedOwnerId: b.user.id,
          blockedAt: new Date(),
          blockedById: b.user.id,
        },
      }),
    ).resolves.toMatchObject({ blockedReason: "Falta peça" });
  });

  it("estimativa entre 0 e 99 999 horas (task_estimate)", async () => {
    const b = await base();
    await expect(
      db.task.create({ data: { ...taskData(b, 16), estimateMinutes: -1 } }),
    ).rejects.toThrow(/task_estimate/);
    await expect(
      db.task.create({
        data: { ...taskData(b, 17), estimateMinutes: MAX_ESTIMATE_MINUTES + 1 },
      }),
    ).rejects.toThrow(/task_estimate/);
    await expect(
      db.task.create({
        data: { ...taskData(b, 18), estimateMinutes: MAX_ESTIMATE_MINUTES },
      }),
    ).resolves.toMatchObject({ estimateMinutes: MAX_ESTIMATE_MINUTES });
  });

  it("colaborador é único por tarefa e status/lista têm nome único por projeto", async () => {
    const b = await base();
    const task = await db.task.create({ data: taskData(b, 11) });
    const collaborator = {
      organizationId: b.org.id,
      taskId: task.id,
      userId: b.user.id,
      addedById: b.user.id,
    };
    await db.taskCollaborator.create({ data: collaborator });
    await expect(
      db.taskCollaborator.create({ data: collaborator }),
    ).rejects.toMatchObject({
      code: "P2002",
    });
    await expect(
      db.taskStatus.create({
        data: {
          organizationId: b.org.id,
          projectId: b.project.id,
          name: "A FAZER",
          nameKey: "a fazer",
          color: "NEUTRAL",
          category: "NOT_STARTED",
          position: 9,
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("o INSERT da migration cria os padrões só onde faltam (D18)", async () => {
    const org = await createOrganization();
    const user = await createUser({ organizationId: org.id, role: "MEMBER" });
    const space = await createSpace({
      organizationId: org.id,
      createdById: user.id,
    });
    // Projeto sem padrões, como os que já existem em eletra_hml.
    const bare = await db.project.create({
      data: {
        organizationId: org.id,
        spaceId: space.id,
        managerId: user.id,
        createdById: user.id,
        name: "Antigo",
      },
    });
    const statements = defaultsSql()
      .split(";")
      .filter((statement) => statement.trim());
    const runDefaults = async () => {
      for (const statement of statements) await db.$executeRawUnsafe(statement);
    };
    await runDefaults();
    const statuses = await db.taskStatus.findMany({
      where: { projectId: bare.id },
      orderBy: { position: "asc" },
    });
    expect(
      statuses.map((s) => [s.name, s.nameKey, s.category, s.color]),
    ).toEqual(
      DEFAULT_STATUSES.map((d) => [
        d.name,
        nameKey(d.name),
        d.category,
        d.color,
      ]),
    );
    const lists = await db.taskList.findMany({ where: { projectId: bare.id } });
    expect(lists.map((l) => [l.name, l.createdById])).toEqual([
      ["Geral", user.id],
    ]);
    // Idempotente: rodar de novo não duplica.
    await runDefaults();
    expect(await db.taskStatus.count({ where: { projectId: bare.id } })).toBe(
      5,
    );
    expect(await db.taskList.count({ where: { projectId: bare.id } })).toBe(1);
  });
});
