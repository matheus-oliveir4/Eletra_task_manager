import { db } from "@/server/db";
import { hashUserPassword } from "@/server/auth/password";
import { createWorkflowDefaults } from "@/server/tasks/workflow";
import {
  displayMatricula,
  internalEmailFor,
  normalizeMatricula,
} from "@/lib/matricula";
import type { Role, UserStatus } from "@/lib/roles";

let sequence = 0;

export async function createOrganization(name = "Eletra Teste") {
  return db.organization.create({
    data: { name, timezone: "America/Sao_Paulo" },
  });
}

export async function createUser(options: {
  organizationId: string;
  role: Role;
  status?: UserStatus;
  matricula?: string;
  name?: string;
  password?: string;
}) {
  sequence += 1;
  const matricula =
    options.matricula ?? `T${String(sequence).padStart(5, "0")}`;
  const user = await db.user.create({
    data: {
      name: options.name ?? `Pessoa ${sequence}`,
      username: normalizeMatricula(matricula),
      displayUsername: displayMatricula(matricula),
      email: internalEmailFor(matricula),
      role: options.role,
      status: options.status ?? "ACTIVE",
      organizationId: options.organizationId,
    },
  });
  if (options.password) {
    await db.account.create({
      data: {
        userId: user.id,
        providerId: "credential",
        accountId: user.id,
        password: await hashUserPassword(options.password),
      },
    });
  }
  return user;
}

export async function createSession(userId: string) {
  return db.session.create({
    data: {
      userId,
      token: `token-${userId}-${sequence++}`,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
}

export async function createTeam(options: {
  organizationId: string;
  createdById: string;
  name?: string;
  disabled?: boolean;
}) {
  sequence += 1;
  const name = options.name ?? `Equipe ${sequence}`;
  return db.team.create({
    data: {
      organizationId: options.organizationId,
      name,
      nameKey: name.toLowerCase(),
      createdById: options.createdById,
      disabledAt: options.disabled ? new Date() : null,
    },
  });
}

export async function addMember(options: {
  organizationId: string;
  teamId: string;
  userId: string;
  addedById: string;
}) {
  return db.teamMember.create({ data: options });
}

export async function createSpace(options: {
  organizationId: string;
  createdById: string;
  name?: string;
  archived?: boolean;
}) {
  sequence += 1;
  const name = options.name ?? `Espaço ${sequence}`;
  return db.space.create({
    data: {
      organizationId: options.organizationId,
      name,
      nameKey: name.toLowerCase(),
      createdById: options.createdById,
      archivedAt: options.archived ? new Date() : null,
    },
  });
}

export async function createProject(options: {
  organizationId: string;
  spaceId: string;
  managerId: string;
  name?: string;
  archived?: boolean;
}) {
  sequence += 1;
  const project = await db.project.create({
    data: {
      organizationId: options.organizationId,
      spaceId: options.spaceId,
      managerId: options.managerId,
      createdById: options.managerId,
      name: options.name ?? `Projeto ${sequence}`,
      archivedAt: options.archived ? new Date() : null,
    },
  });
  await createWorkflowDefaults(db, project);
  return project;
}

export async function shareWith(options: {
  organizationId: string;
  projectId: string;
  createdById: string;
  userId?: string;
  teamId?: string;
  level: "VIEW" | "COMMENT" | "EDIT" | "ADMIN";
  finance?: boolean;
  revoked?: boolean;
}) {
  return db.projectShare.create({
    data: {
      organizationId: options.organizationId,
      projectId: options.projectId,
      createdById: options.createdById,
      userId: options.userId,
      teamId: options.teamId,
      level: options.level,
      finance: options.finance ?? false,
      status: options.revoked ? "REVOKED" : "ACTIVE",
      revokedAt: options.revoked ? new Date() : null,
    },
  });
}

export async function createTask(options: {
  projectId: string;
  createdById: string;
  title?: string;
  parentId?: string;
  assigneeId?: string;
  statusName?: string;
  startDate?: string;
  dueDate?: string;
  archived?: boolean;
}) {
  const project = await db.project.findUniqueOrThrow({
    where: { id: options.projectId },
  });
  const status = await db.taskStatus.findFirstOrThrow({
    where: options.statusName
      ? { projectId: project.id, name: options.statusName }
      : { projectId: project.id, category: "NOT_STARTED" },
    orderBy: { position: "asc" },
  });
  const parent = options.parentId
    ? await db.task.findUniqueOrThrow({ where: { id: options.parentId } })
    : null;
  const list = parent
    ? null
    : await db.taskList.findFirstOrThrow({
        where: { projectId: project.id, archivedAt: null },
        orderBy: { position: "asc" },
      });
  const { taskSeq } = await db.organization.update({
    where: { id: project.organizationId },
    data: { taskSeq: { increment: 1 } },
    select: { taskSeq: true },
  });
  return db.task.create({
    data: {
      organizationId: project.organizationId,
      projectId: project.id,
      number: taskSeq,
      parentId: parent?.id ?? null,
      depth: parent ? parent.depth + 1 : 0,
      listId: list?.id ?? null,
      title: options.title ?? `Tarefa ${taskSeq}`,
      statusId: status.id,
      assigneeId: options.assigneeId ?? null,
      startDate: options.startDate ? new Date(options.startDate) : null,
      dueDate: options.dueDate ? new Date(options.dueDate) : null,
      archivedAt: options.archived ? new Date() : null,
      createdById: options.createdById,
    },
  });
}

export async function createSprint(options: {
  organizationId: string;
  projectId: string;
  ownerId: string;
  name?: string;
  status?: "PLANNED" | "ACTIVE" | "CLOSED" | "CANCELED";
  startsAt?: Date;
  endsAt?: Date;
}) {
  sequence += 1;
  const name = options.name ?? `Sprint ${sequence}`;
  return db.sprint.create({
    data: {
      organizationId: options.organizationId,
      projectId: options.projectId,
      name,
      nameKey: name.toLocaleLowerCase("pt-BR"),
      ownerId: options.ownerId,
      createdById: options.ownerId,
      status: options.status ?? "PLANNED",
      startedAt:
        options.status === "ACTIVE" || options.status === "CLOSED"
          ? new Date()
          : null,
      startsAt: options.startsAt ?? new Date("2026-12-21T12:00:00Z"),
      endsAt: options.endsAt ?? new Date("2026-12-28T12:00:00Z"),
    },
  });
}

/** Participação aberta: a tarefa "está na sprint". */
export async function openSprintTask(options: {
  organizationId: string;
  sprintId: string;
  taskId: string;
  addedById: string;
}) {
  return db.sprintTask.create({ data: options });
}
