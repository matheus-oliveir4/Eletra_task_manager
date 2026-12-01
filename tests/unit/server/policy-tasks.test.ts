import { describe, expect, it } from "vitest";
import {
  can,
  type Actor,
  type TaskAction,
  type TaskTarget,
} from "@/server/authz/policy";
import {
  PERMISSION_LEVELS,
  hasLevel,
  type PermissionLevel,
} from "@/lib/permission-levels";

const member: Actor = {
  id: "a",
  role: "MEMBER",
  status: "ACTIVE",
  organizationId: "org",
};
const target = (
  level: PermissionLevel | null,
  extra: Partial<TaskTarget> = {},
): TaskTarget => ({
  permission: level ? { level, finance: false } : null,
  archived: false,
  taskArchived: false,
  involved: false,
  ...extra,
});

const EDIT_ACTIONS: TaskAction[] = [
  "task.create",
  "task.update",
  "task.checklist",
  "task.convertItem",
  "task.archive",
  // 03b (D32): dependências, etiquetas, valores de campos, duplicar e lote exigem Editar.
  "task.dependencies",
  "task.labels",
  "task.fields",
  "task.duplicate",
  "task.batch",
];

describe("política de tarefas (D3)", () => {
  it.each(PERMISSION_LEVELS)(
    "nível %s vê a tarefa, também arquivada",
    (level) => {
      expect(can(member, "task.view", target(level))).toBe(true);
      expect(
        can(
          member,
          "task.view",
          target(level, { archived: true, taskArchived: true }),
        ),
      ).toBe(true);
    },
  );

  it("sem permissão no projeto nada é permitido", () => {
    for (const action of [
      ...EDIT_ACTIONS,
      "task.view",
      "task.progress",
      "task.restore",
    ] as TaskAction[])
      expect(can(member, action, target(null, { involved: true }))).toBe(false);
  });

  it.each(PERMISSION_LEVELS)(
    "ações de edição exigem Editar (nível %s)",
    (level) => {
      for (const action of EDIT_ACTIONS)
        expect(can(member, action, target(level))).toBe(
          hasLevel(level, "EDIT"),
        );
    },
  );

  it.each(PERMISSION_LEVELS)(
    "progresso: Editar, ou envolvido com qualquer nível (%s)",
    (level) => {
      expect(can(member, "task.progress", target(level))).toBe(
        hasLevel(level, "EDIT"),
      );
      expect(
        can(member, "task.progress", target(level, { involved: true })),
      ).toBe(true);
    },
  );

  it("envolvido sem Editar não edita dados, checklist, arquivamento nem conversão", () => {
    for (const action of EDIT_ACTIONS)
      expect(can(member, action, target("COMMENT", { involved: true }))).toBe(
        false,
      );
  });

  it("projeto arquivado: só ver", () => {
    const t = target("ADMIN", { archived: true, involved: true });
    expect(can(member, "task.view", t)).toBe(true);
    for (const action of [
      ...EDIT_ACTIONS,
      "task.progress",
      "task.restore",
    ] as TaskAction[])
      expect(can(member, action, t)).toBe(false);
  });

  it("tarefa arquivada: ver e restaurar", () => {
    const t = target("EDIT", { taskArchived: true, involved: true });
    expect(can(member, "task.restore", t)).toBe(true);
    for (const action of [...EDIT_ACTIONS, "task.progress"] as TaskAction[])
      expect(can(member, action, t)).toBe(false);
  });

  it("restaurar exige Editar", () => {
    expect(
      can(member, "task.restore", target("COMMENT", { taskArchived: true })),
    ).toBe(false);
  });

  it("usuário inativo não faz nada", () => {
    const disabled: Actor = { ...member, status: "DISABLED" };
    for (const action of [
      ...EDIT_ACTIONS,
      "task.view",
      "task.progress",
    ] as TaskAction[])
      expect(can(disabled, action, target("ADMIN", { involved: true }))).toBe(
        false,
      );
    expect(
      can(disabled, "task.restore", target("ADMIN", { taskArchived: true })),
    ).toBe(false);
  });

  it.each(PERMISSION_LEVELS)(
    "configurar status e listas exige Administrar (%s)",
    (level) => {
      expect(
        can(member, "project.configureTasks", {
          permission: { level, finance: false },
          archived: false,
        }),
      ).toBe(level === "ADMIN");
      expect(
        can(member, "project.configureTasks", {
          permission: { level, finance: false },
          archived: true,
        }),
      ).toBe(false);
    },
  );
});
