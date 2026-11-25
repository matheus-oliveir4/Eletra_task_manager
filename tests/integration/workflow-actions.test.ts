import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import { requireUser, type CurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { FORBIDDEN_MESSAGE, NOT_FOUND_MESSAGE } from "@/server/errors";
import {
  archiveListAction,
  createListAction,
  createStatusAction,
  removeStatusAction,
  reorderListsAction,
  reorderStatusesAction,
  restoreListAction,
  updateListAction,
  updateStatusAction,
} from "@/server/tasks/workflow-actions";
import { createTaskAction } from "@/server/tasks/actions";
import { listWorkflow } from "@/server/tasks/workflow";
import {
  createOrganization,
  createProject,
  createSpace,
  createTask,
  createUser,
  shareWith,
} from "./helpers/fixtures";

const IDLE = { status: "idle" } as const;
const PROJECT_ARCHIVED = "Este projeto está arquivado. Restaure-o para editar.";
const GENERIC = "Não foi possível concluir a operação. Tente novamente.";
const CONFLICT =
  "Este registro foi alterado por outra pessoa enquanto você editava.";

function form(values: Record<string, string | number>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values))
    data.set(key, String(value));
  return data;
}

type TestUser = Awaited<ReturnType<typeof createUser>>;

function actAs(user: TestUser) {
  const current: CurrentUser = {
    ...user,
    organization: { name: "Eletra Teste", timezone: "America/Sao_Paulo" },
  };
  vi.mocked(requireUser).mockResolvedValue(current);
}

const asActor = (user: TestUser) => ({
  id: user.id,
  role: user.role,
  status: user.status,
  organizationId: user.organizationId,
});

async function world() {
  const org = await createOrganization();
  const organizationId = org.id;
  const manager = await createUser({
    organizationId,
    role: "MEMBER",
    name: "Gina Gestora",
  });
  const editor = await createUser({
    organizationId,
    role: "MEMBER",
    name: "Edu Editor",
  });
  const outsider = await createUser({
    organizationId,
    role: "MEMBER",
    name: "Otto Fora",
  });
  const admin = await createUser({
    organizationId,
    role: "ADMIN",
    name: "Ada Adm",
  });
  const space = await createSpace({ organizationId, createdById: admin.id });
  const project = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
  });
  const archived = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    archived: true,
  });
  const other = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
  });
  await shareWith({
    organizationId,
    projectId: project.id,
    createdById: manager.id,
    userId: editor.id,
    level: "EDIT",
  });
  actAs(manager);
  return {
    organizationId,
    manager,
    editor,
    outsider,
    admin,
    project,
    archived,
    other,
  };
}

const statusesOf = (projectId: string) =>
  db.taskStatus.findMany({
    where: { projectId },
    orderBy: { position: "asc" },
  });
const listsOf = (projectId: string) =>
  db.taskList.findMany({ where: { projectId }, orderBy: { position: "asc" } });
const auditOf = (action: string) =>
  db.auditLog.findMany({ where: { action }, orderBy: { createdAt: "asc" } });

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("listWorkflow", () => {
  it("devolve status e listas em ordem para quem vê o projeto; sem acesso, NOT_FOUND", async () => {
    const w = await world();
    const workflow = await listWorkflow(asActor(w.editor), w.project.id);
    expect(workflow.statuses.map((s) => s.name)).toEqual([
      "A fazer",
      "Em andamento",
      "Em revisão",
      "Concluído",
      "Cancelado",
    ]);
    expect(workflow.lists.map((l) => l.name)).toEqual(["Geral"]);
    await expect(
      listWorkflow(asActor(w.outsider), w.project.id),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("conta as tarefas de cada status (todas) e as principais ativas de cada lista", async () => {
    const w = await world();
    const root = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: root.id,
    });
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      archived: true,
    });
    const workflow = await listWorkflow(asActor(w.manager), w.project.id);
    expect(workflow.statuses[0]).toMatchObject({
      name: "A fazer",
      taskCount: 3,
      version: 1,
    });
    expect(workflow.statuses[1].taskCount).toBe(0);
    expect(workflow.lists[0]).toMatchObject({
      name: "Geral",
      activeTaskCount: 1,
      archived: false,
      version: 1,
    });
  });
});

describe("createStatusAction", () => {
  it("quem administra cria o status no fim, audita e revalida", async () => {
    const w = await world();
    const state = await createStatusAction(
      IDLE,
      form({
        projectId: w.project.id,
        name: "Aguardando cliente",
        color: "WARNING",
        category: "IN_PROGRESS",
      }),
    );
    expect(state.status).toBe("success");
    const statuses = await statusesOf(w.project.id);
    expect(statuses.at(-1)).toMatchObject({
      name: "Aguardando cliente",
      nameKey: "aguardando cliente",
      color: "WARNING",
      category: "IN_PROGRESS",
      position: 5,
    });
    const [log] = await auditOf("taskStatus.create");
    expect(log).toMatchObject({
      actorId: w.manager.id,
      entityType: "taskStatus",
    });
    expect(log.after).toMatchObject({
      name: "Aguardando cliente",
      category: "IN_PROGRESS",
    });
    expect(revalidatePath).toHaveBeenCalledWith(
      `/projetos/${w.project.id}`,
      "layout",
    );
  });

  it("entrada inválida e nome repetido viram erro no campo", async () => {
    const w = await world();
    const invalid = await createStatusAction(
      IDLE,
      form({
        projectId: w.project.id,
        name: " ",
        color: "INFO",
        category: "DONE",
      }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.name,
    ).toBeTruthy();
    const duplicate = await createStatusAction(
      IDLE,
      form({
        projectId: w.project.id,
        name: "A FAZER",
        color: "INFO",
        category: "DONE",
      }),
    );
    expect(duplicate.status === "error" && duplicate.fieldErrors?.name).toEqual(
      ["Já existe um status com este nome neste projeto."],
    );
  });

  it("Editar não configura; sem acesso responde como inexistente; arquivado é só leitura", async () => {
    const w = await world();
    const values = { name: "Novo", color: "INFO", category: "DONE" };
    actAs(w.editor);
    expect(
      await createStatusAction(
        IDLE,
        form({ ...values, projectId: w.project.id }),
      ),
    ).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    actAs(w.outsider);
    expect(
      await createStatusAction(
        IDLE,
        form({ ...values, projectId: w.project.id }),
      ),
    ).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
    actAs(w.manager);
    expect(
      await createStatusAction(
        IDLE,
        form({ ...values, projectId: w.archived.id }),
      ),
    ).toMatchObject({
      status: "error",
      message: "Este projeto está arquivado. Restaure-o para editar.",
    });
    expect(await statusesOf(w.project.id)).toHaveLength(5);
  });
});

describe("updateStatusAction", () => {
  it("renomeia, recolore e muda a categoria com versão", async () => {
    const w = await world();
    const [, inProgress] = await statusesOf(w.project.id);
    const state = await updateStatusAction(
      IDLE,
      form({
        projectId: w.project.id,
        statusId: inProgress.id,
        version: inProgress.version,
        name: "Fazendo",
        color: "PRIMARY",
        category: "IN_PROGRESS",
      }),
    );
    expect(state.status).toBe("success");
    expect(
      await db.taskStatus.findUniqueOrThrow({ where: { id: inProgress.id } }),
    ).toMatchObject({
      name: "Fazendo",
      nameKey: "fazendo",
      color: "PRIMARY",
      version: 2,
    });
    const [log] = await auditOf("taskStatus.update");
    expect(log.before).toMatchObject({ name: "Em andamento", color: "INFO" });
    expect(log.after).toMatchObject({ name: "Fazendo", color: "PRIMARY" });
  });

  it("conflito de versão informa quem alterou", async () => {
    const w = await world();
    const [, inProgress] = await statusesOf(w.project.id);
    const values = {
      projectId: w.project.id,
      statusId: inProgress.id,
      version: inProgress.version,
      color: "INFO",
      category: "IN_PROGRESS",
    };
    await updateStatusAction(IDLE, form({ ...values, name: "Primeira" }));
    const conflict = await updateStatusAction(
      IDLE,
      form({ ...values, name: "Segunda" }),
    );
    expect(conflict.status === "error" && conflict.conflict?.by).toBe(
      "Gina Gestora",
    );
  });

  it("não tira a categoria do último status não iniciado (D6)", async () => {
    const w = await world();
    const [todo] = await statusesOf(w.project.id);
    const state = await updateStatusAction(
      IDLE,
      form({
        projectId: w.project.id,
        statusId: todo.id,
        version: todo.version,
        name: "A fazer",
        color: "NEUTRAL",
        category: "IN_PROGRESS",
      }),
    );
    expect(state).toMatchObject({
      status: "error",
      message: "O projeto precisa de pelo menos um status não iniciado.",
    });
  });

  it("status de outro projeto responde como inexistente; Editar não altera", async () => {
    const w = await world();
    const [foreign] = await statusesOf(w.other.id);
    const values = {
      version: 1,
      name: "X",
      color: "INFO",
      category: "NOT_STARTED",
    };
    expect(
      await updateStatusAction(
        IDLE,
        form({ ...values, projectId: w.project.id, statusId: foreign.id }),
      ),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });
    const [todo] = await statusesOf(w.project.id);
    actAs(w.editor);
    expect(
      await updateStatusAction(
        IDLE,
        form({ ...values, projectId: w.project.id, statusId: todo.id }),
      ),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
  });
});

describe("removeStatusAction", () => {
  it("move as tarefas (também arquivadas) para o destino, audita cada uma e apaga o status (D7)", async () => {
    const w = await world();
    const [todo, inProgress, review] = await statusesOf(w.project.id);
    const a = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      statusName: "Em revisão",
    });
    const b = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      statusName: "Em revisão",
      archived: true,
    });
    const untouched = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    const state = await removeStatusAction(
      IDLE,
      form({
        projectId: w.project.id,
        statusId: review.id,
        targetStatusId: inProgress.id,
      }),
    );
    expect(state.status).toBe("success");
    expect(
      await db.taskStatus.findUnique({ where: { id: review.id } }),
    ).toBeNull();
    for (const task of [a, b])
      expect(
        await db.task.findUniqueOrThrow({ where: { id: task.id } }),
      ).toMatchObject({
        statusId: inProgress.id,
        version: 2,
      });
    expect(
      await db.task.findUniqueOrThrow({ where: { id: untouched.id } }),
    ).toMatchObject({
      statusId: todo.id,
      version: 1,
    });
    const moved = await auditOf("task.status");
    expect(moved.map((log) => log.entityId).sort()).toEqual(
      [a.id, b.id].sort(),
    );
    expect(moved[0].before).toMatchObject({
      statusId: review.id,
      statusName: "Em revisão",
    });
    expect(moved[0].after).toMatchObject({
      statusId: inProgress.id,
      statusName: "Em andamento",
    });
    const [removed] = await auditOf("taskStatus.remove");
    expect(removed.before).toMatchObject({ name: "Em revisão" });
    expect(removed.after).toMatchObject({
      movedTo: "Em andamento",
      movedTasks: 2,
    });
  });

  it("recusa remover o último não iniciado e destino de outro projeto", async () => {
    const w = await world();
    const [todo, inProgress] = await statusesOf(w.project.id);
    expect(
      await removeStatusAction(
        IDLE,
        form({
          projectId: w.project.id,
          statusId: todo.id,
          targetStatusId: inProgress.id,
        }),
      ),
    ).toMatchObject({
      status: "error",
      message: "O projeto precisa de pelo menos um status não iniciado.",
    });
    const [foreign] = await statusesOf(w.other.id);
    expect(
      await removeStatusAction(
        IDLE,
        form({
          projectId: w.project.id,
          statusId: inProgress.id,
          targetStatusId: foreign.id,
        }),
      ),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });
    expect(await statusesOf(w.project.id)).toHaveLength(5);
  });

  it("entrada inválida e Editar", async () => {
    const w = await world();
    const [, inProgress, review] = await statusesOf(w.project.id);
    const invalid = await removeStatusAction(
      IDLE,
      form({
        projectId: w.project.id,
        statusId: review.id,
        targetStatusId: review.id,
      }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.targetStatusId,
    ).toBeTruthy();
    actAs(w.editor);
    expect(
      await removeStatusAction(
        IDLE,
        form({
          projectId: w.project.id,
          statusId: review.id,
          targetStatusId: inProgress.id,
        }),
      ),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
  });
});

describe("reorderStatusesAction", () => {
  it("regrava a ordem e audita; ordem desatualizada é conflito (D10)", async () => {
    const w = await world();
    const ids = (await statusesOf(w.project.id)).map((s) => s.id);
    const reversed = [...ids].reverse();
    const ok = await reorderStatusesAction(
      IDLE,
      form({
        projectId: w.project.id,
        expected: ids.join(","),
        order: reversed.join(","),
      }),
    );
    expect(ok.status).toBe("success");
    expect((await statusesOf(w.project.id)).map((s) => s.id)).toEqual(reversed);
    const [log] = await auditOf("taskStatus.reorder");
    expect(log).toMatchObject({
      entityType: "taskStatusOrder",
      entityId: w.project.id,
    });
    const stale = await reorderStatusesAction(
      IDLE,
      form({
        projectId: w.project.id,
        expected: ids.join(","),
        order: ids.join(","),
      }),
    );
    expect(stale.status === "error" && stale.conflict?.by).toBe("Gina Gestora");
  });

  it("entrada inválida e Editar", async () => {
    const w = await world();
    const ids = (await statusesOf(w.project.id)).map((s) => s.id);
    const invalid = await reorderStatusesAction(
      IDLE,
      form({
        projectId: w.project.id,
        expected: ids.join(","),
        order: ids.slice(1).join(","),
      }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.order,
    ).toBeTruthy();
    actAs(w.editor);
    expect(
      await reorderStatusesAction(
        IDLE,
        form({
          projectId: w.project.id,
          expected: ids.join(","),
          order: ids.join(","),
        }),
      ),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
  });
});

describe("listas", () => {
  it("cria, renomeia e audita; nome repetido e inválido viram erro no campo", async () => {
    const w = await world();
    expect(
      (
        await createListAction(
          IDLE,
          form({ projectId: w.project.id, name: "Obras civis" }),
        )
      ).status,
    ).toBe("success");
    const [, created] = await listsOf(w.project.id);
    expect(created).toMatchObject({
      name: "Obras civis",
      position: 1,
      createdById: w.manager.id,
    });
    expect(await auditOf("taskList.create")).toHaveLength(1);
    const duplicate = await createListAction(
      IDLE,
      form({ projectId: w.project.id, name: "geral" }),
    );
    expect(duplicate.status === "error" && duplicate.fieldErrors?.name).toEqual(
      ["Já existe uma lista com este nome neste projeto."],
    );
    const invalid = await createListAction(
      IDLE,
      form({ projectId: w.project.id, name: "" }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.name,
    ).toBeTruthy();
    const renamed = await updateListAction(
      IDLE,
      form({
        projectId: w.project.id,
        listId: created.id,
        version: created.version,
        name: "Civil",
      }),
    );
    expect(renamed.status).toBe("success");
    const [log] = await auditOf("taskList.update");
    expect(log.before).toMatchObject({ name: "Obras civis" });
    expect(log.after).toMatchObject({ name: "Civil" });
    const conflict = await updateListAction(
      IDLE,
      form({
        projectId: w.project.id,
        listId: created.id,
        version: created.version,
        name: "Outra",
      }),
    );
    expect(conflict.status === "error" && conflict.conflict?.by).toBe(
      "Gina Gestora",
    );
  });

  it("arquivar exige lista sem tarefas principais ativas e outra lista ativa (D9); restaurar volta", async () => {
    const w = await world();
    const [general] = await listsOf(w.project.id);
    expect(
      await archiveListAction(
        IDLE,
        form({
          projectId: w.project.id,
          listId: general.id,
          version: general.version,
        }),
      ),
    ).toMatchObject({
      status: "error",
      message: "O projeto precisa de pelo menos uma lista ativa.",
    });
    await createListAction(
      IDLE,
      form({ projectId: w.project.id, name: "Outra" }),
    );
    await createTask({ projectId: w.project.id, createdById: w.manager.id });
    await createTask({ projectId: w.project.id, createdById: w.manager.id });
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      archived: true,
    });
    expect(
      await archiveListAction(
        IDLE,
        form({
          projectId: w.project.id,
          listId: general.id,
          version: general.version,
        }),
      ),
    ).toMatchObject({
      status: "error",
      message:
        "A lista tem 2 tarefas ativas. Mova ou arquive as tarefas antes.",
    });
    await db.task.updateMany({
      where: { listId: general.id },
      data: { archivedAt: new Date() },
    });
    expect(
      (
        await archiveListAction(
          IDLE,
          form({
            projectId: w.project.id,
            listId: general.id,
            version: general.version,
          }),
        )
      ).status,
    ).toBe("success");
    const archived = await db.taskList.findUniqueOrThrow({
      where: { id: general.id },
    });
    expect(archived).toMatchObject({ archivedById: w.manager.id, version: 2 });
    expect(archived.archivedAt).not.toBeNull();
    expect(
      (
        await restoreListAction(
          IDLE,
          form({
            projectId: w.project.id,
            listId: general.id,
            version: archived.version,
          }),
        )
      ).status,
    ).toBe("success");
    expect(
      await db.taskList.findUniqueOrThrow({ where: { id: general.id } }),
    ).toMatchObject({
      archivedAt: null,
      archivedById: null,
      version: 3,
    });
    expect(await auditOf("taskList.archive")).toHaveLength(1);
    expect(await auditOf("taskList.restore")).toHaveLength(1);
  });

  it("reordena com conferência da ordem; Editar e sem acesso são recusados", async () => {
    const w = await world();
    await createListAction(IDLE, form({ projectId: w.project.id, name: "B" }));
    const ids = (await listsOf(w.project.id)).map((l) => l.id);
    const reversed = [...ids].reverse();
    expect(
      (
        await reorderListsAction(
          IDLE,
          form({
            projectId: w.project.id,
            expected: ids.join(","),
            order: reversed.join(","),
          }),
        )
      ).status,
    ).toBe("success");
    expect((await listsOf(w.project.id)).map((l) => l.id)).toEqual(reversed);
    const stale = await reorderListsAction(
      IDLE,
      form({
        projectId: w.project.id,
        expected: ids.join(","),
        order: ids.join(","),
      }),
    );
    expect(stale.status === "error" && stale.conflict).toBeTruthy();
    const invalid = await reorderListsAction(
      IDLE,
      form({ projectId: w.project.id, expected: ids.join(","), order: "" }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.order,
    ).toBeTruthy();
    const current = reversed.join(",");
    actAs(w.editor);
    expect(
      await reorderListsAction(
        IDLE,
        form({ projectId: w.project.id, expected: current, order: current }),
      ),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
    actAs(w.outsider);
    expect(
      await reorderListsAction(
        IDLE,
        form({ projectId: w.project.id, expected: current, order: current }),
      ),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });
    actAs(w.editor);
    expect(
      await createListAction(
        IDLE,
        form({ projectId: w.project.id, name: "C" }),
      ),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
    actAs(w.outsider);
    expect(
      await createListAction(
        IDLE,
        form({ projectId: w.project.id, name: "C" }),
      ),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });
  });
});

describe("listas: permissão, entrada inválida e projeto arquivado", () => {
  it("renomear, arquivar e restaurar: Editar é recusado, sem acesso é inexistente, versão inválida vira erro no campo", async () => {
    const w = await world();
    const [list] = await listsOf(w.project.id);
    const base = { projectId: w.project.id, listId: list.id, version: 1 };
    const calls = [
      () => updateListAction(IDLE, form({ ...base, name: "Outra" })),
      () => archiveListAction(IDLE, form(base)),
      () => restoreListAction(IDLE, form(base)),
    ];
    for (const call of calls) {
      actAs(w.editor);
      expect(await call()).toMatchObject({ message: FORBIDDEN_MESSAGE });
      actAs(w.outsider);
      expect(await call()).toMatchObject({ message: NOT_FOUND_MESSAGE });
    }
    actAs(w.manager);
    for (const action of [archiveListAction, restoreListAction]) {
      const invalid = await action(IDLE, form({ ...base, version: "x" }));
      expect(
        invalid.status === "error" && invalid.fieldErrors?.version,
      ).toBeTruthy();
    }
    expect(await listsOf(w.project.id)).toEqual([list]);
  });

  it("projeto arquivado recusa toda configuração de status e listas", async () => {
    const w = await world();
    const projectId = w.archived.id;
    const statuses = await statusesOf(projectId);
    const [status, other] = statuses;
    const [list] = await listsOf(projectId);
    const statusIds = statuses.map((s) => s.id).join(",");
    const results = [
      await updateStatusAction(
        IDLE,
        form({
          projectId,
          statusId: status.id,
          version: 1,
          name: "X",
          color: "INFO",
          category: "NOT_STARTED",
        }),
      ),
      await removeStatusAction(
        IDLE,
        form({ projectId, statusId: other.id, targetStatusId: status.id }),
      ),
      await reorderStatusesAction(
        IDLE,
        form({ projectId, expected: statusIds, order: statusIds }),
      ),
      await createListAction(IDLE, form({ projectId, name: "Nova" })),
      await updateListAction(
        IDLE,
        form({ projectId, listId: list.id, version: 1, name: "Nova" }),
      ),
      await archiveListAction(
        IDLE,
        form({ projectId, listId: list.id, version: 1 }),
      ),
      await reorderListsAction(
        IDLE,
        form({ projectId, expected: list.id, order: list.id }),
      ),
    ];
    for (const result of results)
      expect(result).toMatchObject({
        status: "error",
        message: PROJECT_ARCHIVED,
      });
  });
});

describe("limites e concorrência (D6, D9, D10)", () => {
  it("duas reordenações simultâneas com a mesma ordem esperada: uma grava, a outra recebe conflito", async () => {
    const w = await world();
    const ids = (await statusesOf(w.project.id)).map((s) => s.id);
    const reorder = (order: string[]) =>
      reorderStatusesAction(
        IDLE,
        form({
          projectId: w.project.id,
          expected: ids.join(","),
          order: order.join(","),
        }),
      );
    const results = await Promise.all([
      reorder([...ids].reverse()),
      reorder([ids[1], ids[0], ...ids.slice(2)]),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["error", "success"]);
    expect(results.find((r) => r.status === "error")).toMatchObject({
      message: CONFLICT,
    });
    expect(await auditOf("taskStatus.reorder")).toHaveLength(1);
  });

  it("dois admins tirando ao mesmo tempo os dois status não iniciados: um é recusado (D6)", async () => {
    const w = await world();
    await createStatusAction(
      IDLE,
      form({
        projectId: w.project.id,
        name: "Triagem",
        color: "NEUTRAL",
        category: "NOT_STARTED",
      }),
    );
    const notStarted = await db.taskStatus.findMany({
      where: { projectId: w.project.id, category: "NOT_STARTED" },
    });
    expect(notStarted).toHaveLength(2);
    const results = await Promise.all(
      notStarted.map((status) =>
        updateStatusAction(
          IDLE,
          form({
            projectId: w.project.id,
            statusId: status.id,
            version: status.version,
            name: status.name,
            color: status.color,
            category: "IN_PROGRESS",
          }),
        ),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual(["error", "success"]);
    expect(results.find((r) => r.status === "error")).toMatchObject({
      message: "O projeto precisa de pelo menos um status não iniciado.",
    });
    expect(
      await db.taskStatus.count({
        where: { projectId: w.project.id, category: "NOT_STARTED" },
      }),
    ).toBe(1);
  });

  it("arquivar as duas únicas listas ao mesmo tempo: uma é recusada (D9)", async () => {
    const w = await world();
    await createListAction(IDLE, form({ projectId: w.project.id, name: "B" }));
    const lists = await listsOf(w.project.id);
    const results = await Promise.all(
      lists.map((list) =>
        archiveListAction(
          IDLE,
          form({
            projectId: w.project.id,
            listId: list.id,
            version: list.version,
          }),
        ),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual(["error", "success"]);
    expect(results.find((r) => r.status === "error")).toMatchObject({
      message: "O projeto precisa de pelo menos uma lista ativa.",
    });
  });

  it("arquivar a lista enquanto alguém cria tarefa nela não deixa tarefa ativa em lista arquivada", async () => {
    const w = await world();
    await createListAction(IDLE, form({ projectId: w.project.id, name: "B" }));
    const [list] = await listsOf(w.project.id);
    for (let round = 0; round < 3; round += 1) {
      const current = await db.taskList.findUniqueOrThrow({
        where: { id: list.id },
      });
      const results = await Promise.all([
        archiveListAction(
          IDLE,
          form({
            projectId: w.project.id,
            listId: list.id,
            version: current.version,
          }),
        ),
        createTaskAction(
          IDLE,
          form({
            projectId: w.project.id,
            listId: list.id,
            parentNumber: "",
            title: `Tarefa ${round}`,
            type: "ACTIVITY",
            priority: "MEDIUM",
          }),
        ).catch(() => null),
      ]);
      for (const result of results)
        if (result) expect(result).not.toMatchObject({ message: GENERIC });
      const after = await db.taskList.findUniqueOrThrow({
        where: { id: list.id },
      });
      const active = await db.task.count({
        where: { listId: list.id, archivedAt: null },
      });
      expect(after.archivedAt === null || active === 0).toBe(true);
      if (after.archivedAt)
        await restoreListAction(
          IDLE,
          form({
            projectId: w.project.id,
            listId: list.id,
            version: after.version,
          }),
        );
      await db.task.updateMany({
        where: { listId: list.id },
        data: { archivedAt: new Date() },
      });
    }
  });

  it("status e listas param em 100 por projeto (limite da reordenação)", async () => {
    const w = await world();
    const existing = await statusesOf(w.project.id);
    await db.taskStatus.createMany({
      data: Array.from({ length: 100 - existing.length }, (_, i) => ({
        organizationId: w.organizationId,
        projectId: w.project.id,
        name: `S${i}`,
        nameKey: `s${i}`,
        color: "NEUTRAL" as const,
        category: "IN_PROGRESS" as const,
        position: existing.length + i,
      })),
    });
    expect(
      await createStatusAction(
        IDLE,
        form({
          projectId: w.project.id,
          name: "Mais um",
          color: "INFO",
          category: "DONE",
        }),
      ),
    ).toMatchObject({
      status: "error",
      message: "O projeto chegou ao limite de 100 status.",
    });
    await db.taskList.createMany({
      data: Array.from({ length: 99 }, (_, i) => ({
        organizationId: w.organizationId,
        projectId: w.project.id,
        name: `L${i}`,
        nameKey: `l${i}`,
        position: i + 1,
        createdById: w.manager.id,
      })),
    });
    expect(
      await createListAction(
        IDLE,
        form({ projectId: w.project.id, name: "Mais uma" }),
      ),
    ).toMatchObject({
      status: "error",
      message: "O projeto chegou ao limite de 100 listas.",
    });
  });
});
