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
import { parseTaskListFilters } from "@/lib/validation/tasks";
import { batchUpdateAction, restoreTaskAction } from "@/server/tasks/actions";
import { listTasks } from "@/server/tasks/queries";
import {
  createOrganization,
  createProject,
  createSpace,
  createTask,
  createUser,
  shareWith,
} from "./helpers/fixtures";

const IDLE = { status: "idle" } as const;
const CONFLICT =
  "Este registro foi alterado por outra pessoa enquanto você editava.";
const PROJECT_ARCHIVED = "Este projeto está arquivado. Restaure-o para editar.";
const TASK_ARCHIVED = "Esta tarefa está arquivada. Restaure-a para editar.";
const NO_ACCESS = "Esta pessoa não tem acesso ao projeto.";
const SUBTASK_LIST = "Subtarefas ficam na lista da tarefa principal.";

function form(values: Record<string, string | number>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values))
    data.set(key, String(value));
  return data;
}

type TestUser = Awaited<ReturnType<typeof createUser>>;
type TestTask = Awaited<ReturnType<typeof createTask>>;

function actAs(user: TestUser) {
  const current: CurrentUser = {
    ...user,
    organization: { name: "Eletra Teste", timezone: "America/Sao_Paulo" },
  };
  vi.mocked(requireUser).mockResolvedValue(current);
}

async function world() {
  const org = await createOrganization();
  const organizationId = org.id;
  const user = (role: "MEMBER" | "GUEST", name: string) =>
    createUser({ organizationId, role, name });
  const manager = await user("MEMBER", "Gina Gestora");
  const editor = await user("MEMBER", "Edu Editor");
  const viewer = await user("MEMBER", "Vera Leitora");
  const guest = await user("GUEST", "Caio Convidado");
  const outsider = await user("MEMBER", "Otto Fora");
  const space = await createSpace({ organizationId, createdById: manager.id });
  const project = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Alfa",
  });
  const other = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Beta",
  });
  for (const [userId, level] of [
    [editor.id, "EDIT"],
    [viewer.id, "VIEW"],
    [guest.id, "COMMENT"],
  ] as const)
    await shareWith({
      organizationId,
      projectId: project.id,
      createdById: manager.id,
      userId,
      level,
    });
  const task = (extra: Partial<Parameters<typeof createTask>[0]> = {}) =>
    createTask({ projectId: project.id, createdById: manager.id, ...extra });
  const a = await task({ title: "Projeto elétrico" });
  const b = await task({ title: "Compra de cabos" });
  const c = await task({ title: "Instalação" });
  const list = await db.taskList.findFirstOrThrow({
    where: { projectId: project.id },
  });
  actAs(editor);
  return {
    organizationId,
    manager,
    editor,
    viewer,
    guest,
    outsider,
    project,
    other,
    list,
    task,
    a,
    b,
    c,
  };
}

type World = Awaited<ReturnType<typeof world>>;

const reload = (task: { id: string }) =>
  db.task.findUniqueOrThrow({ where: { id: task.id } });

/** "id:versão" com a versão atual de cada tarefa (a vista na tela). */
async function items(tasks: { id: string }[]) {
  const rows = await Promise.all(tasks.map(reload));
  return rows.map((row) => `${row.id}:${row.version}`).join(",");
}

async function batch(
  w: World,
  tasks: { id: string }[],
  values: Record<string, string>,
) {
  return batchUpdateAction(
    IDLE,
    form({ projectId: w.project.id, items: await items(tasks), ...values }),
  );
}

const statusNamed = (projectId: string, name: string) =>
  db.taskStatus.findFirstOrThrow({ where: { projectId, name } });

async function label(w: World, name: string, archived = false) {
  const count = await db.taskLabel.count({
    where: { projectId: w.project.id },
  });
  return db.taskLabel.create({
    data: {
      organizationId: w.organizationId,
      projectId: w.project.id,
      name,
      nameKey: name.toLowerCase(),
      color: "INFO",
      position: count + 1,
      archivedAt: archived ? new Date() : null,
      createdById: w.manager.id,
    },
  });
}

async function labelTask(w: World, task: TestTask, labelIds: string[]) {
  await db.taskLabelAssignment.createMany({
    data: labelIds.map((labelId) => ({
      organizationId: w.organizationId,
      taskId: task.id,
      labelId,
      addedById: w.manager.id,
    })),
  });
}

const labelIdsOf = async (task: TestTask) =>
  (
    await db.taskLabelAssignment.findMany({
      where: { taskId: task.id },
      orderBy: { createdAt: "asc" },
    })
  ).map((row) => row.labelId);

/** Tudo o que o lote pode mudar, para provar que nada foi gravado. */
const snapshot = async () => ({
  tasks: await db.task.findMany({ orderBy: { id: "asc" } }),
  labels: await db.taskLabelAssignment.findMany({ orderBy: { id: "asc" } }),
  audit: await db.auditLog.count(),
});

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("batchUpdateAction (D31)", () => {
  it("muda o status de várias tarefas, cada uma com a sua auditoria", async () => {
    const w = await world();
    const done = await statusNamed(w.project.id, "Em andamento");

    const state = await batch(w, [w.a, w.b], {
      action: "status",
      statusId: done.id,
    });

    expect(state).toEqual({
      status: "success",
      message: "2 tarefas alteradas.",
      data: { updated: 2, unchanged: 0, failed: [] },
    });
    for (const task of [w.a, w.b])
      expect(await reload(task)).toMatchObject({
        statusId: done.id,
        version: 2,
      });
    expect(await reload(w.c)).toMatchObject({ version: 1 });
    expect(
      await db.auditLog.count({
        where: { action: "task.status", entityId: { in: [w.a.id, w.b.id] } },
      }),
    ).toBe(2);
    expect(revalidatePath).toHaveBeenCalledWith(
      `/projetos/${w.project.id}`,
      "layout",
    );
  });

  it("confere cada tarefa e resume as falhas: conflito, dependência, arquivada e sem acesso", async () => {
    const w = await world();
    const doing = await statusNamed(w.project.id, "Em andamento");
    const archived = await w.task({ title: "Velha", archived: true });
    const foreign = await createTask({
      projectId: w.other.id,
      createdById: w.manager.id,
    });
    const already = await w.task({ statusName: "Em andamento" });
    // c aguarda a, que está pendente: não pode começar (D22).
    await db.taskDependency.create({
      data: {
        organizationId: w.organizationId,
        projectId: w.project.id,
        predecessorId: w.a.id,
        successorId: w.c.id,
        kind: "BLOCKS",
        effect: "BLOCK_START",
        createdById: w.manager.id,
      },
    });
    // b mudou depois que a tela carregou.
    const seen = await items([w.a, w.b, w.c, archived, already]);
    await db.task.update({
      where: { id: w.b.id },
      data: { version: { increment: 1 } },
    });

    const state = await batchUpdateAction(
      IDLE,
      form({
        projectId: w.project.id,
        items: `${seen},${foreign.id}:1`,
        action: "status",
        statusId: doing.id,
      }),
    );

    expect(state).toMatchObject({
      status: "success",
      message: "1 tarefa alterada, 1 sem mudança, 4 com falha.",
      data: { updated: 1, unchanged: 1 },
    });
    const data = (state as { data: { failed: unknown[] } }).data;
    expect(data.failed).toEqual([
      {
        number: w.b.number,
        reason: CONFLICT,
        conflict: { by: null, at: null },
      },
      {
        number: w.c.number,
        reason: expect.stringContaining("Aguardando"),
      },
      { number: archived.number, reason: TASK_ARCHIVED },
      { number: null, reason: NOT_FOUND_MESSAGE },
    ]);
    expect(await reload(w.a)).toMatchObject({ statusId: doing.id });
    expect(await reload(w.c)).toMatchObject({ statusId: w.c.statusId });
    expect(await reload(foreign)).toMatchObject({ version: 1 });
  });

  it("responsável: muda para quem tem acesso; quem não tem recusa o lote inteiro", async () => {
    const w = await world();
    const ok = await batch(w, [w.a, w.b], {
      action: "assignee",
      assigneeId: w.guest.id,
    });
    expect(ok).toMatchObject({
      status: "success",
      message: "2 tarefas alteradas.",
    });
    expect(await reload(w.a)).toMatchObject({ assigneeId: w.guest.id });

    const before = await snapshot();
    expect(
      await batch(w, [w.a, w.c], {
        action: "assignee",
        assigneeId: w.outsider.id,
      }),
    ).toMatchObject({
      status: "error",
      message: NO_ACCESS,
      fieldErrors: { assigneeId: [NO_ACCESS] },
    });
    expect(await snapshot()).toEqual(before);

    expect(
      await batch(w, [w.a, w.c], { action: "assignee", assigneeId: "" }),
    ).toMatchObject({
      status: "success",
      message: "1 tarefa alterada, 1 sem mudança.",
    });
    expect(await reload(w.a)).toMatchObject({ assigneeId: null });
  });

  it("revalida quando só há falhas (a tela tem versões velhas), não quando nada mudou nem falhou", async () => {
    const w = await world();
    const done = await statusNamed(w.project.id, "Em andamento");
    const seen = await items([w.a]);
    await db.task.update({
      where: { id: w.a.id },
      data: { version: { increment: 1 } },
    });

    const conflicted = await batchUpdateAction(
      IDLE,
      form({
        projectId: w.project.id,
        items: seen,
        action: "status",
        statusId: done.id,
      }),
    );

    expect(conflicted).toMatchObject({
      status: "success",
      data: { updated: 0, unchanged: 0, failed: [{ number: w.a.number }] },
    });
    expect(revalidatePath).toHaveBeenCalledWith(
      `/projetos/${w.project.id}`,
      "layout",
    );

    vi.mocked(revalidatePath).mockClear();
    const unchanged = await batch(w, [w.b], {
      action: "status",
      statusId: w.b.statusId,
    });

    expect(unchanged).toMatchObject({
      data: { updated: 0, unchanged: 1, failed: [] },
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("prioridade: muda só a prioridade, inclusive de subtarefa, sem mexer nas datas", async () => {
    const w = await world();
    const sub = await w.task({
      parentId: w.a.id,
      startDate: "2026-12-01",
      dueDate: "2026-12-05",
    });
    const before = await reload(sub);

    const state = await batch(w, [w.a, sub], {
      action: "priority",
      priority: "CRITICAL",
    });

    expect(state).toMatchObject({ data: { updated: 2, failed: [] } });
    const after = await reload(sub);
    expect(after).toMatchObject({
      priority: "CRITICAL",
      startDate: before.startDate,
      dueDate: before.dueDate,
      title: before.title,
      version: before.version + 1,
    });
    const audit = await db.auditLog.findFirstOrThrow({
      where: { action: "task.update", entityId: sub.id },
    });
    expect(audit.before).toEqual({ priority: "MEDIUM" });
    expect(audit.after).toEqual({ priority: "CRITICAL" });
  });

  it("lista: move só as principais; subtarefa falha e lista arquivada recusa o lote", async () => {
    const w = await world();
    const sub = await w.task({ parentId: w.a.id });
    const target = await db.taskList.create({
      data: {
        organizationId: w.organizationId,
        projectId: w.project.id,
        name: "Obra",
        nameKey: "obra",
        position: 2,
        createdById: w.manager.id,
      },
    });

    const state = await batch(w, [w.a, w.b, sub], {
      action: "list",
      listId: target.id,
    });

    expect(state).toMatchObject({
      message: "2 tarefas alteradas, 1 com falha.",
      data: {
        updated: 2,
        failed: [{ number: sub.number, reason: SUBTASK_LIST }],
      },
    });
    expect(await reload(w.a)).toMatchObject({ listId: target.id });
    expect(await reload(sub)).toMatchObject({ listId: null });

    await db.taskList.update({
      where: { id: target.id },
      data: { archivedAt: new Date() },
    });
    expect(
      await batch(w, [w.c], { action: "list", listId: target.id }),
    ).toMatchObject({
      status: "error",
      fieldErrors: { listId: [expect.any(String)] },
    });
    expect(await reload(w.c)).toMatchObject({ listId: w.list.id });
  });

  it("etiquetas: inclui e remove sem tocar nas demais; arquivada recusa; limite por tarefa", async () => {
    const w = await world();
    const urgent = await label(w, "Urgente");
    const field = await label(w, "Campo");
    const old = await label(w, "Velha", true);
    await labelTask(w, w.a, [field.id, old.id]);
    await labelTask(w, w.b, [urgent.id]);

    expect(
      await batch(w, [w.a, w.b], {
        action: "addLabels",
        labelIds: urgent.id,
      }),
    ).toMatchObject({
      message: "1 tarefa alterada, 1 sem mudança.",
      data: { updated: 1, unchanged: 1 },
    });
    expect((await labelIdsOf(w.a)).sort()).toEqual(
      [field.id, old.id, urgent.id].sort(),
    );

    expect(
      await batch(w, [w.a, w.b, w.c], {
        action: "removeLabels",
        labelIds: `${urgent.id},${old.id}`,
      }),
    ).toMatchObject({ data: { updated: 2, unchanged: 1 } });
    expect(await labelIdsOf(w.a)).toEqual([field.id]);
    expect(await labelIdsOf(w.b)).toEqual([]);

    const before = await snapshot();
    expect(
      await batch(w, [w.c], { action: "addLabels", labelIds: old.id }),
    ).toMatchObject({
      status: "error",
      fieldErrors: { labelIds: expect.any(Array) },
    });
    expect(await snapshot()).toEqual(before);

    // 30 etiquetas na tarefa: incluir mais uma falha nela, não no lote.
    const many = [];
    for (let i = 0; i < 30; i++) many.push((await label(w, `E${i}`)).id);
    await labelTask(w, w.c, many);
    expect(
      await batch(w, [w.b, w.c], { action: "addLabels", labelIds: field.id }),
    ).toMatchObject({
      data: {
        updated: 1,
        failed: [
          {
            number: w.c.number,
            reason: "Uma tarefa tem no máximo 30 etiquetas.",
          },
        ],
      },
    });
  });

  it("arquivar principal e subtarefa juntas: a subtarefa vai na cascata e volta com a principal", async () => {
    const w = await world();
    const sub = await w.task({ parentId: w.a.id });
    const subsub = await w.task({ parentId: sub.id });

    const state = await batch(w, [subsub, w.a, sub, w.b], {
      action: "archive",
    });

    expect(state).toMatchObject({
      message: "4 tarefas alteradas.",
      data: { updated: 4, failed: [] },
    });
    const [ra, rsub, rsubsub] = await Promise.all(
      [w.a, sub, subsub].map(reload),
    );
    expect(ra.archivedAt).not.toBeNull();
    expect(rsub.archivedAt).toEqual(ra.archivedAt);
    expect(rsubsub.archivedAt).toEqual(ra.archivedAt);
    expect((await reload(w.b)).archivedAt).not.toBeNull();

    expect(
      await restoreTaskAction(
        IDLE,
        form({ taskId: w.a.id, version: ra.version }),
      ),
    ).toMatchObject({ status: "success" });
    expect((await reload(subsub)).archivedAt).toBeNull();
  });

  it("subtarefa já arquivada antes do lote não conta na cascata da principal", async () => {
    const w = await world();
    const before = new Date("2026-11-01T12:00:00.000Z");
    const sub = await w.task({ parentId: w.a.id, archived: true });
    await db.task.update({
      where: { id: sub.id },
      data: { archivedAt: before },
    });

    const state = await batch(w, [w.a, sub], { action: "archive" });

    expect(state).toMatchObject({
      message: "1 tarefa alterada, 1 com falha.",
      data: {
        updated: 1,
        failed: [{ number: sub.number, reason: TASK_ARCHIVED }],
      },
    });
    expect((await reload(sub)).archivedAt).toEqual(before);
  });

  it("a lista oferece o lote só a quem edita o projeto ativo, com a versão de cada tarefa", async () => {
    const w = await world();
    await db.task.update({
      where: { id: w.a.id },
      data: { version: 4 },
    });
    const list = (user: TestUser) =>
      listTasks(
        {
          id: user.id,
          role: user.role,
          status: user.status,
          organizationId: user.organizationId,
        },
        w.project.id,
        parseTaskListFilters({}),
      );
    const result = await list(w.editor);
    expect(result.canBatch).toBe(true);
    const rows = result.groups.flatMap((group) => group.rows);
    expect(rows.find((row) => row.id === w.a.id)?.version).toBe(4);
    expect((await list(w.viewer)).canBatch).toBe(false);
    expect((await list(w.guest)).canBatch).toBe(false);
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });
    expect((await list(w.editor)).canBatch).toBe(false);
  });

  it("recusa o lote sem permissão, sem acesso, em projeto arquivado e com entrada inválida, sem gravar", async () => {
    const w = await world();
    const doing = await statusNamed(w.project.id, "Em andamento");
    await db.task.update({
      where: { id: w.a.id },
      data: { assigneeId: w.guest.id },
    });
    const values = { action: "status", statusId: doing.id };
    const before = await snapshot();

    actAs(w.viewer);
    expect(await batch(w, [w.a], values)).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    // Convidado responsável muda o status da própria tarefa, mas não em lote (Editar).
    actAs(w.guest);
    expect(await batch(w, [w.a], values)).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    actAs(w.outsider);
    expect(await batch(w, [w.a], values)).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
    actAs(w.editor);
    expect(await batch(w, [w.a], { action: "delete" })).toMatchObject({
      status: "error",
      fieldErrors: { action: expect.any(Array) },
    });
    const many = Array.from({ length: 101 }, (_, i) => `t${i}:1`).join(",");
    expect(
      await batchUpdateAction(
        IDLE,
        form({ projectId: w.project.id, items: many, ...values }),
      ),
    ).toMatchObject({
      status: "error",
      fieldErrors: { items: expect.any(Array) },
    });
    const foreignStatus = await statusNamed(w.other.id, "Em andamento");
    expect(
      await batch(w, [w.a], { action: "status", statusId: foreignStatus.id }),
    ).toMatchObject({
      status: "error",
      fieldErrors: { statusId: [expect.any(String)] },
    });
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });
    expect(await batch(w, [w.a], values)).toMatchObject({
      status: "error",
      message: PROJECT_ARCHIVED,
    });
    const after = await snapshot();
    expect(after.tasks).toEqual(before.tasks);
    expect(after.labels).toEqual(before.labels);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
