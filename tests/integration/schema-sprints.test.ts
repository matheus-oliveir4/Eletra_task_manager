import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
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

function sprintData(
  b: Awaited<ReturnType<typeof base>>,
  name: string,
  period: { startsAt: Date; endsAt: Date } = {
    startsAt: new Date("2026-12-21T12:00:00Z"),
    endsAt: new Date("2026-12-28T12:00:00Z"),
  },
) {
  return {
    organizationId: b.org.id,
    projectId: b.project.id,
    name,
    nameKey: name.toLocaleLowerCase("pt-BR"),
    ownerId: b.user.id,
    createdById: b.user.id,
    ...period,
  };
}

describe("restrições do schema da 06a", () => {
  it("sprint: o fim precisa ser depois do início (sprint_period)", async () => {
    const b = await base();
    await expect(
      db.sprint.create({
        data: sprintData(b, "S", {
          startsAt: new Date("2026-12-28T12:00:00Z"),
          endsAt: new Date("2026-12-21T12:00:00Z"),
        }),
      }),
    ).rejects.toThrow(/sprint_period/);
    await expect(
      db.sprint.create({
        data: sprintData(b, "T", {
          startsAt: new Date("2026-12-21T12:00:00Z"),
          endsAt: new Date("2026-12-21T12:00:00Z"),
        }),
      }),
    ).rejects.toThrow(/sprint_period/);
  });

  it("sprint: nome único por projeto (nameKey), mas livre em outro projeto", async () => {
    const b = await base();
    await db.sprint.create({ data: sprintData(b, "Sprint 1") });
    await expect(
      db.sprint.create({ data: sprintData(b, "Sprint 1") }),
    ).rejects.toThrow(/Unique/);
    const other = await createProject({
      organizationId: b.org.id,
      spaceId: b.project.spaceId,
      managerId: b.user.id,
    });
    await expect(
      db.sprint.create({
        data: { ...sprintData(b, "Sprint 1"), projectId: other.id },
      }),
    ).resolves.toBeTruthy();
  });

  it("participação: aberta sem resultado, fechada com resultado (sprint_task_outcome)", async () => {
    const b = await base();
    const sprint = await db.sprint.create({ data: sprintData(b, "S1") });
    const task = await db.task.create({ data: taskData(b, 1) });
    const link = {
      organizationId: b.org.id,
      sprintId: sprint.id,
      taskId: task.id,
      addedById: b.user.id,
    };
    await expect(
      db.sprintTask.create({ data: { ...link, outcome: "RETURNED" } }),
    ).rejects.toThrow(/sprint_task_outcome/);
    await expect(
      db.sprintTask.create({ data: { ...link, removedAt: new Date() } }),
    ).rejects.toThrow(/sprint_task_outcome/);
  });

  it("uma participação aberta por tarefa (sprint_task_one_open), mas o histórico fechado é livre", async () => {
    const b = await base();
    const s1 = await db.sprint.create({ data: sprintData(b, "S1") });
    const s2 = await db.sprint.create({ data: sprintData(b, "S2") });
    const task = await db.task.create({ data: taskData(b, 1) });
    const open = (sprintId: string) => ({
      organizationId: b.org.id,
      sprintId,
      taskId: task.id,
      addedById: b.user.id,
    });
    await db.sprintTask.create({
      data: { ...open(s1.id), removedAt: new Date(), outcome: "RETURNED" },
    });
    await db.sprintTask.create({ data: open(s1.id) });
    await expect(db.sprintTask.create({ data: open(s2.id) })).rejects.toThrow(
      /Unique/,
    );
  });

  it("backlogPosition só em tarefa principal (task_backlog_root)", async () => {
    const b = await base();
    const parent = await db.task.create({ data: taskData(b, 1) });
    await expect(
      db.task.create({
        data: {
          ...taskData(b, 2),
          listId: null,
          parentId: parent.id,
          depth: 1,
          backlogPosition: 1,
        },
      }),
    ).rejects.toThrow(/task_backlog_root/);
    await expect(
      db.task.create({ data: { ...taskData(b, 3), backlogPosition: 1 } }),
    ).resolves.toBeTruthy();
  });
});
