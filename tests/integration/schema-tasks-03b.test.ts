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

const depBase = (b: Awaited<ReturnType<typeof base>>) => ({
  organizationId: b.org.id,
  projectId: b.project.id,
  createdById: b.user.id,
});

describe("restrições do schema da 03b", () => {
  it("dependência: efeito obrigatório em BLOCKS e proibido em RELATED (task_dependency_effect)", async () => {
    const b = await base();
    const a = await db.task.create({ data: taskData(b, 1) });
    const c = await db.task.create({ data: taskData(b, 2) });
    await expect(
      db.taskDependency.create({
        data: {
          ...depBase(b),
          predecessorId: a.id,
          successorId: c.id,
          kind: "BLOCKS",
        },
      }),
    ).rejects.toThrow(/task_dependency_effect/);
    await expect(
      db.taskDependency.create({
        data: {
          ...depBase(b),
          predecessorId: a.id,
          successorId: c.id,
          kind: "RELATED",
          effect: "ALERT",
        },
      }),
    ).rejects.toThrow(/task_dependency_effect/);
  });

  it("dependência: não liga a tarefa a ela mesma (task_dependency_distinct)", async () => {
    const b = await base();
    const a = await db.task.create({ data: taskData(b, 1) });
    await expect(
      db.taskDependency.create({
        data: {
          ...depBase(b),
          predecessorId: a.id,
          successorId: a.id,
          kind: "BLOCKS",
          effect: "ALERT",
        },
      }),
    ).rejects.toThrow(/task_dependency_distinct/);
  });

  it("dependência: um par só, em qualquer direção (task_dependency_pair)", async () => {
    const b = await base();
    const a = await db.task.create({ data: taskData(b, 1) });
    const c = await db.task.create({ data: taskData(b, 2) });
    const created = await db.taskDependency.create({
      data: {
        ...depBase(b),
        predecessorId: a.id,
        successorId: c.id,
        kind: "BLOCKS",
        effect: "ALERT",
      },
    });
    expect(created).toMatchObject({ version: 1 });
    await expect(
      db.taskDependency.create({
        data: {
          ...depBase(b),
          predecessorId: c.id,
          successorId: a.id,
          kind: "RELATED",
        },
      }),
    ).rejects.toThrow(/task_dependency_pair/);
    // No mesmo sentido, quem barra é o único do Prisma (predecessora, sucessora).
    await expect(
      db.taskDependency.create({
        data: {
          ...depBase(b),
          predecessorId: a.id,
          successorId: c.id,
          kind: "BLOCKS",
          effect: "BLOCK_START",
        },
      }),
    ).rejects.toThrow();
    expect(await db.taskDependency.count()).toBe(1);
  });

  it("etiqueta e campo: nome único por projeto; etiqueta aplicada uma vez por tarefa", async () => {
    const b = await base();
    const label = {
      organizationId: b.org.id,
      projectId: b.project.id,
      color: "INFO" as const,
      createdById: b.user.id,
    };
    const l1 = await db.taskLabel.create({
      data: { ...label, name: "Urgente", nameKey: "urgente", position: 0 },
    });
    expect(l1).toMatchObject({ version: 1, archivedAt: null });
    await expect(
      db.taskLabel.create({
        data: { ...label, name: "URGENTE", nameKey: "urgente", position: 1 },
      }),
    ).rejects.toThrow();
    const t = await db.task.create({ data: taskData(b, 1) });
    const assign = {
      organizationId: b.org.id,
      taskId: t.id,
      labelId: l1.id,
      addedById: b.user.id,
    };
    await db.taskLabelAssignment.create({ data: assign });
    await expect(
      db.taskLabelAssignment.create({ data: assign }),
    ).rejects.toThrow();
    const field = {
      organizationId: b.org.id,
      projectId: b.project.id,
      type: "TEXT" as const,
      createdById: b.user.id,
    };
    const f = await db.customField.create({
      data: { ...field, name: "Cliente", nameKey: "cliente", position: 0 },
    });
    expect(f).toMatchObject({ active: true, version: 1 });
    await expect(
      db.customField.create({
        data: { ...field, name: "cliente", nameKey: "cliente", position: 1 },
      }),
    ).rejects.toThrow();
    const option = { organizationId: b.org.id, fieldId: f.id, position: 0 };
    await db.customFieldOption.create({
      data: { ...option, label: "Sim", labelKey: "sim" },
    });
    await expect(
      db.customFieldOption.create({
        data: { ...option, label: "SIM", labelKey: "sim" },
      }),
    ).rejects.toThrow();
  });

  it("valor de campo: exatamente um tipo preenchido (task_field_value_one) e texto até 1 000 (task_field_value_text)", async () => {
    const b = await base();
    const t = await db.task.create({ data: taskData(b, 1) });
    const f = await db.customField.create({
      data: {
        organizationId: b.org.id,
        projectId: b.project.id,
        name: "Cliente",
        nameKey: "cliente",
        type: "TEXT",
        position: 0,
        createdById: b.user.id,
      },
    });
    const value = {
      organizationId: b.org.id,
      taskId: t.id,
      fieldId: f.id,
      updatedById: b.user.id,
    };
    await expect(db.taskFieldValue.create({ data: value })).rejects.toThrow(
      /task_field_value_one/,
    );
    await expect(
      db.taskFieldValue.create({
        data: { ...value, textValue: "a", booleanValue: true },
      }),
    ).rejects.toThrow(/task_field_value_one/);
    await expect(
      db.taskFieldValue.create({
        data: { ...value, textValue: "a", optionIds: ["x"] },
      }),
    ).rejects.toThrow(/task_field_value_one/);
    await expect(
      db.taskFieldValue.create({
        data: { ...value, textValue: "x".repeat(1001) },
      }),
    ).rejects.toThrow(/task_field_value_text/);
    await expect(
      db.taskFieldValue.create({ data: { ...value, optionIds: [] } }),
    ).rejects.toThrow(/task_field_value_one/);
    await expect(
      db.taskFieldValue.create({ data: { ...value, textValue: "" } }),
    ).rejects.toThrow(/task_field_value_text/);
    await db.taskFieldValue.create({ data: { ...value, textValue: "Eletra" } });
    await expect(
      db.taskFieldValue.create({ data: { ...value, textValue: "outra" } }),
    ).rejects.toThrow();
  });

  it("valor de campo: aceita cada tipo sozinho (número, data, opções e caixa desmarcada)", async () => {
    const b = await base();
    const field = await db.customField.create({
      data: {
        organizationId: b.org.id,
        projectId: b.project.id,
        name: "Qualquer",
        nameKey: "qualquer",
        type: "TEXT",
        position: 0,
        createdById: b.user.id,
      },
    });
    const cases = [
      { numberValue: "12345678901234.1234" },
      { dateValue: new Date("2026-12-01T00:00:00Z") },
      { optionIds: ["a", "b"] },
      { booleanValue: false },
    ];
    for (const [index, data] of cases.entries()) {
      const task = await db.task.create({ data: taskData(b, index + 1) });
      const created = await db.taskFieldValue.create({
        data: {
          organizationId: b.org.id,
          taskId: task.id,
          fieldId: field.id,
          updatedById: b.user.id,
          ...data,
        },
      });
      expect(created.taskId).toBe(task.id);
    }
    expect(await db.taskFieldValue.count()).toBe(cases.length);
  });
});
