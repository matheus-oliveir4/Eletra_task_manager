import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import {
  visibleProjectsWhere,
  projectMembersWhere,
} from "@/server/authz/project-access";
import {
  getTaskAccess,
  getTaskAccessById,
  visibleTasksWhere,
} from "@/server/authz/task-access";
import type { Actor } from "@/server/authz/policy";
import {
  addMember,
  createOrganization,
  createProject,
  createSpace,
  createTask,
  createTeam,
  createUser,
  shareWith,
} from "./helpers/fixtures";

const actorOf = (u: {
  id: string;
  role: Actor["role"];
  status: Actor["status"];
  organizationId: string;
}): Actor => ({
  id: u.id,
  role: u.role,
  status: u.status,
  organizationId: u.organizationId,
});

async function setup() {
  const org = await createOrganization();
  const manager = await createUser({ organizationId: org.id, role: "MEMBER" });
  const viewer = await createUser({ organizationId: org.id, role: "MEMBER" });
  const outsider = await createUser({ organizationId: org.id, role: "MEMBER" });
  const guest = await createUser({ organizationId: org.id, role: "GUEST" });
  const teamMate = await createUser({ organizationId: org.id, role: "MEMBER" });
  const teamGuest = await createUser({ organizationId: org.id, role: "GUEST" });
  const admin = await createUser({ organizationId: org.id, role: "ADMIN" });
  const disabled = await createUser({
    organizationId: org.id,
    role: "MEMBER",
    status: "DISABLED",
  });
  const space = await createSpace({
    organizationId: org.id,
    createdById: admin.id,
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
  });
  await shareWith({
    organizationId: org.id,
    projectId: project.id,
    createdById: manager.id,
    userId: viewer.id,
    level: "VIEW",
  });
  await shareWith({
    organizationId: org.id,
    projectId: project.id,
    createdById: manager.id,
    userId: guest.id,
    level: "COMMENT",
  });
  await shareWith({
    organizationId: org.id,
    projectId: project.id,
    createdById: manager.id,
    userId: disabled.id,
    level: "EDIT",
  });
  const team = await createTeam({
    organizationId: org.id,
    createdById: admin.id,
  });
  await addMember({
    organizationId: org.id,
    teamId: team.id,
    userId: teamMate.id,
    addedById: admin.id,
  });
  await addMember({
    organizationId: org.id,
    teamId: team.id,
    userId: teamGuest.id,
    addedById: admin.id,
  });
  await shareWith({
    organizationId: org.id,
    projectId: project.id,
    createdById: manager.id,
    teamId: team.id,
    level: "EDIT",
  });
  const task = await createTask({
    projectId: project.id,
    createdById: manager.id,
    assigneeId: guest.id,
  });
  const otherTask = await createTask({
    projectId: other.id,
    createdById: manager.id,
  });
  return {
    org,
    manager,
    viewer,
    outsider,
    guest,
    teamMate,
    teamGuest,
    admin,
    disabled,
    project,
    other,
    task,
    otherTask,
  };
}

describe("escopo de tarefas (R5)", () => {
  it("quem vê o projeto vê a tarefa pelo número, com a permissão e o envolvimento", async () => {
    const s = await setup();
    const access = await getTaskAccess(
      actorOf(s.guest),
      s.project.id,
      s.task.number,
    );
    expect(access.task.id).toBe(s.task.id);
    expect(access.permission).toEqual({ level: "COMMENT", finance: false });
    expect(access.involved).toBe(true);
    expect(access.target).toEqual({
      permission: { level: "COMMENT", finance: false },
      archived: false,
      taskArchived: false,
      involved: true,
    });
    const byId = await getTaskAccessById(actorOf(s.viewer), s.task.id);
    expect(byId.involved).toBe(false);
  });

  it("colaborador também está envolvido", async () => {
    const s = await setup();
    await db.taskCollaborator.create({
      data: {
        organizationId: s.org.id,
        taskId: s.task.id,
        userId: s.viewer.id,
        addedById: s.manager.id,
      },
    });
    expect(
      (await getTaskAccessById(actorOf(s.viewer), s.task.id)).involved,
    ).toBe(true);
  });

  it("sem acesso, número de outro projeto ou revogado: NOT_FOUND", async () => {
    const s = await setup();
    await expect(
      getTaskAccess(actorOf(s.outsider), s.project.id, s.task.number),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      getTaskAccess(actorOf(s.manager), s.project.id, s.otherTask.number),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await db.projectShare.updateMany({
      where: { projectId: s.project.id, userId: s.viewer.id },
      data: {
        status: "REVOKED",
        revokedAt: new Date(),
        revokedById: s.manager.id,
      },
    });
    await expect(
      getTaskAccessById(actorOf(s.viewer), s.task.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("visibleTasksWhere segue o escopo de projetos", async () => {
    const s = await setup();
    const ids = async (actor: Actor) =>
      (
        await db.task.findMany({
          where: visibleTasksWhere(actor),
          select: { id: true },
        })
      )
        .map((t) => t.id)
        .sort();
    expect(await ids(actorOf(s.outsider))).toEqual([]);
    expect(await ids(actorOf(s.viewer))).toEqual([s.task.id]);
    expect(await ids(actorOf(s.admin))).toEqual(
      [s.task.id, s.otherTask.id].sort(),
    );
  });

  it("projectMembersWhere concorda com visibleProjectsWhere para todos os usuários (D4)", async () => {
    const s = await setup();
    const users = await db.user.findMany({
      where: { organizationId: s.org.id },
    });
    const members = new Set(
      (
        await db.user.findMany({
          where: projectMembersWhere(s.project),
          select: { id: true },
        })
      ).map((u) => u.id),
    );
    for (const user of users) {
      const sees =
        (await db.project.count({
          where: {
            AND: [{ id: s.project.id }, visibleProjectsWhere(actorOf(user))],
          },
        })) === 1;
      expect({ user: user.name, member: members.has(user.id) }).toEqual({
        user: user.name,
        member: sees,
      });
    }
    expect(members.has(s.teamGuest.id)).toBe(false);
    expect(members.has(s.disabled.id)).toBe(false);
    expect(members.has(s.teamMate.id)).toBe(true);
  });
});
