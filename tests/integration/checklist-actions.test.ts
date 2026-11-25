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
import {
  addChecklistItemAction,
  changeTaskStatusAction,
  convertChecklistItemAction,
  removeChecklistItemAction,
  reorderChecklistAction,
  toggleChecklistItemAction,
  updateChecklistItemAction,
} from "@/server/tasks/actions";
import {
  getTaskDetail,
  listTasks,
  projectTaskSummary,
} from "@/server/tasks/queries";
import { getTaskTimeline } from "@/server/tasks/timeline";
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
const LAST_LEVEL = "Esta tarefa já está no último nível de subtarefas.";

function form(values: Record<string, string | number | boolean>): FormData {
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
  });
  const archivedProject = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    archived: true,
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
  // O convidado é o responsável: está envolvido (decisão 1).
  const task = await createTask({
    projectId: project.id,
    createdById: manager.id,
    title: "Comissionamento",
    assigneeId: guest.id,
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
    archivedProject,
    task,
  };
}

type World = Awaited<ReturnType<typeof world>>;

async function addItem(taskId: string, text: string, createdById: string) {
  const task = await db.task.findUniqueOrThrow({ where: { id: taskId } });
  const last = await db.checklistItem.aggregate({
    where: { taskId },
    _max: { position: true },
  });
  return db.checklistItem.create({
    data: {
      organizationId: task.organizationId,
      taskId,
      text,
      position: (last._max.position ?? -1) + 1,
      createdById,
    },
  });
}

const itemsOf = (taskId: string) =>
  db.checklistItem.findMany({
    where: { taskId },
    orderBy: [{ position: "asc" }, { id: "asc" }],
  });

const auditOf = (action: string) =>
  db.auditLog.findMany({ where: { action }, orderBy: { createdAt: "asc" } });

/** Ver não envolvido, convidado envolvido e quem não tem acesso, para ações que exigem Editar. */
async function expectEditOnly(
  w: World,
  run: () => Promise<unknown>,
  guestAllowed = false,
) {
  actAs(w.viewer);
  expect(await run()).toMatchObject({ message: FORBIDDEN_MESSAGE });
  if (!guestAllowed) {
    actAs(w.guest);
    expect(await run()).toMatchObject({ message: FORBIDDEN_MESSAGE });
  }
  actAs(w.outsider);
  expect(await run()).toMatchObject({ message: NOT_FOUND_MESSAGE });
  actAs(w.editor);
}

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("addChecklistItemAction", () => {
  it("quem edita adiciona itens no fim, audita na tarefa e revalida, sem mudar a versão da tarefa", async () => {
    const w = await world();
    for (const text of ["  Medir isolação ", "Apertar bornes"])
      expect(
        await addChecklistItemAction(IDLE, form({ taskId: w.task.id, text })),
      ).toMatchObject({ status: "success", message: "Item adicionado." });
    const items = await itemsOf(w.task.id);
    expect(items.map((item) => [item.text, item.position, item.done])).toEqual([
      ["Medir isolação", 0, false],
      ["Apertar bornes", 1, false],
    ]);
    expect(items[0]).toMatchObject({
      organizationId: w.organizationId,
      createdById: w.editor.id,
      version: 1,
    });
    const [audit] = await auditOf("task.checklist.add");
    expect(audit).toMatchObject({
      actorId: w.editor.id,
      entityType: "task",
      entityId: w.task.id,
      after: { itemId: items[0].id, text: "Medir isolação" },
    });
    expect(revalidatePath).toHaveBeenCalledWith(
      `/projetos/${w.project.id}`,
      "layout",
    );
    expect(
      (await db.task.findUniqueOrThrow({ where: { id: w.task.id } })).version,
    ).toBe(w.task.version);
  });

  it("entrada inválida, Ver, convidado envolvido e sem acesso são recusados", async () => {
    const w = await world();
    const empty = await addChecklistItemAction(
      IDLE,
      form({ taskId: w.task.id, text: " " }),
    );
    expect(empty.status === "error" && empty.fieldErrors?.text).toEqual([
      "Informe o texto do item.",
    ]);
    await expectEditOnly(w, () =>
      addChecklistItemAction(IDLE, form({ taskId: w.task.id, text: "Ok" })),
    );
    expect(await itemsOf(w.task.id)).toEqual([]);
  });

  it("tarefa arquivada e projeto arquivado são só leitura", async () => {
    const w = await world();
    const archived = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      archived: true,
    });
    expect(
      await addChecklistItemAction(
        IDLE,
        form({ taskId: archived.id, text: "Ok" }),
      ),
    ).toMatchObject({ message: TASK_ARCHIVED });
    const inArchivedProject = await createTask({
      projectId: w.archivedProject.id,
      createdById: w.manager.id,
    });
    actAs(w.manager);
    expect(
      await addChecklistItemAction(
        IDLE,
        form({ taskId: inArchivedProject.id, text: "Ok" }),
      ),
    ).toMatchObject({ message: PROJECT_ARCHIVED });
  });
});

describe("updateChecklistItemAction", () => {
  it("edita o texto, sobe a versão do item e audita antes e depois", async () => {
    const w = await world();
    const item = await addItem(w.task.id, "Medir", w.manager.id);
    expect(
      await updateChecklistItemAction(
        IDLE,
        form({ itemId: item.id, version: 1, text: " Medir isolação " }),
      ),
    ).toMatchObject({ status: "success", message: "Item salvo." });
    const saved = await db.checklistItem.findUniqueOrThrow({
      where: { id: item.id },
    });
    expect(saved).toMatchObject({ text: "Medir isolação", version: 2 });
    const [audit] = await auditOf("task.checklist.update");
    expect(audit).toMatchObject({
      entityId: w.task.id,
      before: { itemId: item.id, text: "Medir" },
      after: { itemId: item.id, text: "Medir isolação" },
    });
  });

  it("AC-20: a segunda edição com a versão antiga recebe o conflito com autor e horário", async () => {
    const w = await world();
    const item = await addItem(w.task.id, "Medir", w.manager.id);
    actAs(w.manager);
    await updateChecklistItemAction(
      IDLE,
      form({ itemId: item.id, version: 1, text: "Da Gina" }),
    );
    actAs(w.editor);
    const state = await updateChecklistItemAction(
      IDLE,
      form({ itemId: item.id, version: 1, text: "Do Edu" }),
    );
    expect(state).toMatchObject({
      status: "error",
      message: CONFLICT,
      conflict: { by: "Gina Gestora" },
    });
    expect(state.status === "error" && state.conflict?.at).toMatch(
      /^\d{4}-\d{2}-\d{2}T/,
    );
    expect(
      (await db.checklistItem.findUniqueOrThrow({ where: { id: item.id } }))
        .text,
    ).toBe("Da Gina");
  });

  it("sem mudança não grava nem audita; inválido e sem permissão são recusados", async () => {
    const w = await world();
    const item = await addItem(w.task.id, "Medir", w.manager.id);
    expect(
      (
        await updateChecklistItemAction(
          IDLE,
          form({ itemId: item.id, version: 1, text: "Medir" }),
        )
      ).status,
    ).toBe("success");
    expect(await auditOf("task.checklist.update")).toEqual([]);
    const invalid = await updateChecklistItemAction(
      IDLE,
      form({ itemId: item.id, version: 1, text: "" }),
    );
    expect(invalid.status === "error" && invalid.fieldErrors?.text).toEqual([
      "Informe o texto do item.",
    ]);
    await expectEditOnly(w, () =>
      updateChecklistItemAction(
        IDLE,
        form({ itemId: item.id, version: 1, text: "Outro" }),
      ),
    );
    expect(
      await updateChecklistItemAction(
        IDLE,
        form({ itemId: "inexistente", version: 1, text: "Outro" }),
      ),
    ).toMatchObject({ message: NOT_FOUND_MESSAGE });
  });
});

describe("toggleChecklistItemAction", () => {
  it("convidado responsável marca e desmarca (task.progress); audita e sobe a versão", async () => {
    const w = await world();
    const item = await addItem(w.task.id, "Medir", w.manager.id);
    actAs(w.guest);
    expect(
      await toggleChecklistItemAction(
        IDLE,
        form({ itemId: item.id, version: 1, done: true }),
      ),
    ).toMatchObject({ status: "success", message: "Item concluído." });
    expect(
      await toggleChecklistItemAction(
        IDLE,
        form({ itemId: item.id, version: 2, done: false }),
      ),
    ).toMatchObject({ status: "success", message: "Item reaberto." });
    expect(
      await db.checklistItem.findUniqueOrThrow({ where: { id: item.id } }),
    ).toMatchObject({ done: false, version: 3 });
    const audits = await auditOf("task.checklist.toggle");
    expect(audits.map((audit) => [audit.before, audit.after])).toEqual([
      [
        { itemId: item.id, text: "Medir", done: false },
        { itemId: item.id, text: "Medir", done: true },
      ],
      [
        { itemId: item.id, text: "Medir", done: true },
        { itemId: item.id, text: "Medir", done: false },
      ],
    ]);
    expect(audits[0].actorId).toBe(w.guest.id);
  });

  it("Ver não envolvido é recusado; versão velha dá conflito; entrada inválida", async () => {
    const w = await world();
    const item = await addItem(w.task.id, "Medir", w.manager.id);
    await expectEditOnly(
      w,
      () =>
        toggleChecklistItemAction(
          IDLE,
          form({ itemId: item.id, version: 1, done: true }),
        ),
      true,
    );
    await toggleChecklistItemAction(
      IDLE,
      form({ itemId: item.id, version: 1, done: true }),
    );
    expect(
      await toggleChecklistItemAction(
        IDLE,
        form({ itemId: item.id, version: 1, done: false }),
      ),
    ).toMatchObject({ message: CONFLICT, conflict: { by: "Edu Editor" } });
    const invalid = await toggleChecklistItemAction(
      IDLE,
      form({ itemId: item.id, version: 2, done: "talvez" }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.done,
    ).toBeTruthy();
  });
});

describe("removeChecklistItemAction", () => {
  it("remove o item e audita o que foi removido", async () => {
    const w = await world();
    const item = await addItem(w.task.id, "Medir", w.manager.id);
    expect(
      await removeChecklistItemAction(
        IDLE,
        form({ itemId: item.id, version: 1 }),
      ),
    ).toMatchObject({ status: "success", message: "Item removido." });
    expect(await itemsOf(w.task.id)).toEqual([]);
    const [audit] = await auditOf("task.checklist.remove");
    expect(audit).toMatchObject({
      entityId: w.task.id,
      before: { itemId: item.id, text: "Medir", done: false },
    });
  });

  it("versão velha dá conflito e não remove; inválido e sem permissão são recusados", async () => {
    const w = await world();
    const item = await addItem(w.task.id, "Medir", w.manager.id);
    await db.checklistItem.update({
      where: { id: item.id },
      data: { version: 2 },
    });
    expect(
      await removeChecklistItemAction(
        IDLE,
        form({ itemId: item.id, version: 1 }),
      ),
    ).toMatchObject({ message: CONFLICT });
    const invalid = await removeChecklistItemAction(
      IDLE,
      form({ itemId: item.id }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.version,
    ).toBeTruthy();
    await expectEditOnly(w, () =>
      removeChecklistItemAction(IDLE, form({ itemId: item.id, version: 2 })),
    );
    expect(await itemsOf(w.task.id)).toHaveLength(1);
  });
});

describe("reorderChecklistAction", () => {
  it("regrava as posições na ordem nova e audita (D10)", async () => {
    const w = await world();
    const a = await addItem(w.task.id, "A", w.manager.id);
    const b = await addItem(w.task.id, "B", w.manager.id);
    const c = await addItem(w.task.id, "C", w.manager.id);
    expect(
      await reorderChecklistAction(
        IDLE,
        form({
          taskId: w.task.id,
          expected: [a.id, b.id, c.id].join(","),
          order: [b.id, a.id, c.id].join(","),
        }),
      ),
    ).toMatchObject({ status: "success", message: "Ordem salva." });
    expect((await itemsOf(w.task.id)).map((item) => item.text)).toEqual([
      "B",
      "A",
      "C",
    ]);
    const [audit] = await auditOf("task.checklist.reorder");
    expect(audit).toMatchObject({
      entityId: w.task.id,
      before: { order: [a.id, b.id, c.id] },
      after: { order: [b.id, a.id, c.id] },
    });
  });

  it("ordem esperada desatualizada dá conflito; itens de outra tarefa, inválido e sem permissão são recusados", async () => {
    const w = await world();
    const a = await addItem(w.task.id, "A", w.manager.id);
    const b = await addItem(w.task.id, "B", w.manager.id);
    const stale = await reorderChecklistAction(
      IDLE,
      form({
        taskId: w.task.id,
        expected: [b.id, a.id].join(","),
        order: [a.id, b.id].join(","),
      }),
    );
    expect(stale).toMatchObject({ message: CONFLICT });
    const other = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    const foreign = await addItem(other.id, "X", w.manager.id);
    expect(
      await reorderChecklistAction(
        IDLE,
        form({
          taskId: w.task.id,
          expected: [a.id, foreign.id].join(","),
          order: [foreign.id, a.id].join(","),
        }),
      ),
    ).toMatchObject({ message: CONFLICT });
    const invalid = await reorderChecklistAction(
      IDLE,
      form({ taskId: w.task.id, expected: a.id, order: b.id }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.order,
    ).toBeTruthy();
    await expectEditOnly(w, () =>
      reorderChecklistAction(
        IDLE,
        form({
          taskId: w.task.id,
          expected: [a.id, b.id].join(","),
          order: [b.id, a.id].join(","),
        }),
      ),
    );
    expect((await itemsOf(w.task.id)).map((item) => item.text)).toEqual([
      "A",
      "B",
    ]);
  });
});

describe("convertChecklistItemAction", () => {
  it("cria a subtarefa com número novo e o texto como título, remove o item e registra a origem", async () => {
    const w = await world();
    const item = await addItem(w.task.id, "Medir isolação", w.manager.id);
    const keep = await addItem(w.task.id, "Apertar bornes", w.manager.id);
    const state = await convertChecklistItemAction(
      IDLE,
      form({ itemId: item.id, version: 1 }),
    );
    const subtask = await db.task.findFirstOrThrow({
      where: { parentId: w.task.id },
      include: { status: true },
    });
    expect(state).toMatchObject({
      status: "success",
      message: `Item transformado na subtarefa T-${subtask.number}.`,
      data: { number: subtask.number },
    });
    expect(subtask).toMatchObject({
      title: "Medir isolação",
      depth: 1,
      listId: null,
      projectId: w.project.id,
      organizationId: w.organizationId,
      createdById: w.editor.id,
      assigneeId: null,
    });
    expect(subtask.number).toBeGreaterThan(w.task.number);
    expect(subtask.status.category).toBe("NOT_STARTED");
    expect((await itemsOf(w.task.id)).map((row) => row.id)).toEqual([keep.id]);

    const [convert] = await auditOf("task.checklist.convert");
    expect(convert).toMatchObject({
      entityId: w.task.id,
      before: { itemId: item.id, text: "Medir isolação", done: false },
      after: {
        subtaskId: subtask.id,
        subtaskNumber: subtask.number,
      },
    });
    const [create] = await auditOf("task.create");
    expect(create).toMatchObject({
      entityId: subtask.id,
      after: {
        parentId: w.task.id,
        title: "Medir isolação",
        fromChecklistOf: w.task.number,
      },
    });
    const timeline = await getTaskTimeline(asActor(w.editor), w.task.id);
    expect(timeline[0].summary).toEqual([
      `Item da checklist convertido em T-${subtask.number}`,
    ]);
    const subTimeline = await getTaskTimeline(asActor(w.editor), subtask.id);
    expect(subTimeline[0].summary).toEqual([
      `Subtarefa criada a partir da checklist de T-${w.task.number}`,
    ]);
  });

  it("no último nível, com texto longo demais para título ou versão velha, recusa sem mexer em nada", async () => {
    const w = await world();
    const child = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: w.task.id,
    });
    const grandchild = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: child.id,
    });
    const deep = await addItem(grandchild.id, "Fundo", w.manager.id);
    expect(
      await convertChecklistItemAction(
        IDLE,
        form({ itemId: deep.id, version: 1 }),
      ),
    ).toMatchObject({ status: "error", message: LAST_LEVEL });

    const long = await addItem(w.task.id, "x".repeat(201), w.manager.id);
    expect(
      await convertChecklistItemAction(
        IDLE,
        form({ itemId: long.id, version: 1 }),
      ),
    ).toMatchObject({
      status: "error",
      message:
        "O título de uma tarefa tem no máximo 200 caracteres. Encurte o item antes de transformá-lo.",
    });

    const stale = await addItem(child.id, "Velho", w.manager.id);
    await db.checklistItem.update({
      where: { id: stale.id },
      data: { version: 2 },
    });
    expect(
      await convertChecklistItemAction(
        IDLE,
        form({ itemId: stale.id, version: 1 }),
      ),
    ).toMatchObject({ message: CONFLICT });

    expect(await db.task.count({ where: { parentId: child.id } })).toBe(1);
    expect(await db.task.count({ where: { parentId: w.task.id } })).toBe(1);
    expect(await db.checklistItem.count()).toBe(3);
    expect(await auditOf("task.checklist.convert")).toEqual([]);
  });

  it("entrada inválida, Ver, convidado envolvido e sem acesso são recusados", async () => {
    const w = await world();
    const item = await addItem(w.task.id, "Medir", w.manager.id);
    const invalid = await convertChecklistItemAction(
      IDLE,
      form({ itemId: item.id, version: "x" }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.version,
    ).toBeTruthy();
    await expectEditOnly(w, () =>
      convertChecklistItemAction(IDLE, form({ itemId: item.id, version: 1 })),
    );
    expect(await db.task.count({ where: { parentId: w.task.id } })).toBe(0);
  });
});

describe("checklist no detalhe da tarefa", () => {
  it("traz os itens em ordem e o que cada pessoa pode fazer com eles", async () => {
    const w = await world();
    const a = await addItem(w.task.id, "A", w.manager.id);
    const b = await addItem(w.task.id, "B", w.manager.id);
    await db.checklistItem.update({
      where: { id: b.id },
      data: { done: true, position: -1 },
    });
    const detail = await getTaskDetail(
      asActor(w.editor),
      w.project.id,
      w.task.number,
    );
    expect(detail.checklist).toEqual([
      { id: b.id, text: "B", done: true, version: 1 },
      { id: a.id, text: "A", done: false, version: 1 },
    ]);
    expect(detail.can).toMatchObject({
      checklist: true,
      convertItem: true,
      progress: true,
    });
    const guestView = await getTaskDetail(
      asActor(w.guest),
      w.project.id,
      w.task.number,
    );
    expect(guestView.can).toMatchObject({
      checklist: false,
      convertItem: false,
      progress: true,
    });
    const grandchild = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: (
        await createTask({
          projectId: w.project.id,
          createdById: w.manager.id,
          parentId: w.task.id,
        })
      ).id,
    });
    const deep = await getTaskDetail(
      asActor(w.editor),
      w.project.id,
      grandchild.number,
    );
    expect(deep.can).toMatchObject({ checklist: true, convertItem: false });
  });
});

describe("AC-06: outra pessoa vê a atualização da subtarefa na próxima carga", () => {
  it("lista, detalhe da principal e visão geral refletem o novo status", async () => {
    const w = await world();
    const subtask = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: w.task.id,
      assigneeId: w.editor.id,
    });
    const viewer = asActor(w.viewer);
    const before = await projectTaskSummary(viewer, w.project.id);
    expect(before.byCategory.DONE).toBe(0);

    const done = await db.taskStatus.findFirstOrThrow({
      where: { projectId: w.project.id, category: "DONE" },
    });
    expect(
      (
        await changeTaskStatusAction(
          IDLE,
          form({ taskId: subtask.id, version: 1, statusId: done.id }),
        )
      ).status,
    ).toBe("success");

    const detail = await getTaskDetail(viewer, w.project.id, w.task.number);
    expect(detail.subtasks[0].status.id).toBe(done.id);
    expect(detail.progress.byCategory).toMatchObject({
      DONE: 1,
      NOT_STARTED: 0,
    });
    const list = await listTasks(
      viewer,
      w.project.id,
      parseTaskListFilters({}),
    );
    const row = list.groups
      .flatMap((group) => group.rows)
      .find((task) => task.id === w.task.id);
    expect(row?.subtasks.map((child) => child.status.id)).toEqual([done.id]);
    const after = await projectTaskSummary(viewer, w.project.id);
    expect(after.byCategory.DONE).toBe(before.byCategory.DONE + 1);
    expect(after.byCategory.NOT_STARTED).toBe(
      before.byCategory.NOT_STARTED - 1,
    );
  });
});

describe("checklist: limite e concorrência", () => {
  it("para em 100 itens por tarefa (limite da reordenação)", async () => {
    const w = await world();
    await db.checklistItem.createMany({
      data: Array.from({ length: 100 }, (_, i) => ({
        organizationId: w.organizationId,
        taskId: w.task.id,
        text: `Item ${i}`,
        position: i,
        createdById: w.manager.id,
      })),
    });
    expect(
      await addChecklistItemAction(
        IDLE,
        form({ taskId: w.task.id, text: "Mais um" }),
      ),
    ).toMatchObject({
      status: "error",
      message: "A checklist chegou ao limite de 100 itens.",
    });
  });

  it("remover e reordenar ao mesmo tempo: nenhum dos dois cai no erro genérico", async () => {
    const w = await world();
    const a = await addItem(w.task.id, "A", w.manager.id);
    const b = await addItem(w.task.id, "B", w.manager.id);
    const results = await Promise.all([
      removeChecklistItemAction(IDLE, form({ itemId: a.id, version: 1 })),
      reorderChecklistAction(
        IDLE,
        form({
          taskId: w.task.id,
          expected: [a.id, b.id].join(","),
          order: [b.id, a.id].join(","),
        }),
      ),
    ]);
    for (const result of results)
      expect(result).not.toMatchObject({
        message: "Não foi possível concluir a operação. Tente novamente.",
      });
    expect(results[0].status).toBe("success");
  });
});
