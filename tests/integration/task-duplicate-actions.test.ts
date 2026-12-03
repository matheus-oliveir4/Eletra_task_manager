import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import { formatTaskNumber } from "@/lib/tasks";
import { requireUser, type CurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { FORBIDDEN_MESSAGE, NOT_FOUND_MESSAGE } from "@/server/errors";
import { duplicateTaskAction } from "@/server/tasks/actions";
import { getTaskDetail } from "@/server/tasks/queries";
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
const PROJECT_ARCHIVED = "Este projeto está arquivado. Restaure-o para editar.";
const TASK_ARCHIVED = "Esta tarefa está arquivada. Restaure-a para editar.";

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
  actAs(editor);
  return {
    organizationId,
    manager,
    editor,
    viewer,
    guest,
    outsider,
    project,
    task,
  };
}

type World = Awaited<ReturnType<typeof world>>;

const n = (task: { number: number }) => formatTaskNumber(task.number);

/** Executa a action e devolve o destino do redirect (lançado pelo Next fora do try). */
async function duplicate(values: Record<string, string | number>) {
  try {
    const state = await duplicateTaskAction(IDLE, form(values));
    return { state, location: null };
  } catch (error) {
    const digest = String((error as { digest?: unknown }).digest ?? "");
    if (!digest.startsWith("NEXT_REDIRECT")) throw error;
    return { state: null, location: digest.split(";")[2] };
  }
}

/** A cópia criada: a tarefa de número mais alto do projeto. */
const lastTask = (projectId: string) =>
  db.task.findFirstOrThrow({
    where: { projectId },
    orderBy: { number: "desc" },
  });

const childrenOf = (parentId: string) =>
  db.task.findMany({ where: { parentId }, orderBy: { number: "asc" } });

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

async function field(
  w: World,
  name: string,
  type: "TEXT" | "NUMBER" | "MULTI_SELECT",
  options: { label: string; archived?: boolean }[] = [],
  active = true,
) {
  const count = await db.customField.count({
    where: { projectId: w.project.id },
  });
  return db.customField.create({
    data: {
      organizationId: w.organizationId,
      projectId: w.project.id,
      name,
      nameKey: name.toLowerCase(),
      type,
      position: count + 1,
      active,
      createdById: w.manager.id,
      fieldOptions: {
        create: options.map((option, index) => ({
          organizationId: w.organizationId,
          label: option.label,
          labelKey: option.label.toLowerCase(),
          position: index + 1,
          archivedAt: option.archived ? new Date() : null,
        })),
      },
    },
    include: { fieldOptions: { orderBy: { position: "asc" } } },
  });
}

/** Tarefa com todos os campos de D30 preenchidos e com o que nunca é copiado. */
async function fullTask(w: World) {
  const source = await w.task({
    title: "Comissionamento",
    assigneeId: w.guest.id,
    statusName: "Em andamento",
    startDate: "2026-12-01",
    dueDate: "2026-12-10",
  });
  await db.task.update({
    where: { id: source.id },
    data: {
      description: "Testes de campo",
      type: "DELIVERABLE",
      acceptanceCriteria: "Laudo assinado",
      priority: "HIGH",
      estimateMinutes: 90,
      blockedReason: "Falta o relé",
      blockedAt: new Date(),
      blockedById: w.manager.id,
      version: 7,
    },
  });
  await db.taskCollaborator.create({
    data: {
      organizationId: w.organizationId,
      taskId: source.id,
      userId: w.viewer.id,
      addedById: w.manager.id,
    },
  });
  const other = await w.task({ title: "Projeto elétrico" });
  await db.taskDependency.create({
    data: {
      organizationId: w.organizationId,
      projectId: w.project.id,
      predecessorId: other.id,
      successorId: source.id,
      kind: "BLOCKS",
      effect: "BLOCK_START",
      createdById: w.manager.id,
    },
  });
  const active = await label(w, "Campo");
  const archived = await label(w, "Antiga", true);
  await db.taskLabelAssignment.createMany({
    data: [active, archived].map((l) => ({
      organizationId: w.organizationId,
      taskId: source.id,
      labelId: l.id,
      addedById: w.manager.id,
    })),
  });
  const note = await field(w, "Nota", "TEXT");
  const old = await field(w, "Antigo", "TEXT", [], false);
  const phases = await field(w, "Fases", "MULTI_SELECT", [
    { label: "Projeto" },
    { label: "Obra", archived: true },
    { label: "Entrega" },
  ]);
  const [p1, p2, p3] = phases.fieldOptions;
  const value = (fieldId: string, extra: object) => ({
    organizationId: w.organizationId,
    taskId: source.id,
    fieldId,
    updatedById: w.manager.id,
    ...extra,
  });
  await db.taskFieldValue.createMany({
    data: [
      value(note.id, { textValue: "ok" }),
      value(old.id, { textValue: "desativado" }),
      value(phases.id, { optionIds: [p1.id, p2.id, p3.id] }),
    ],
  });
  for (const [position, text, done] of [
    [1, "Medir isolação", true],
    [2, "Fotografar painel", false],
  ] as const)
    await db.checklistItem.create({
      data: {
        organizationId: w.organizationId,
        taskId: source.id,
        text,
        done,
        position,
        createdById: w.manager.id,
      },
    });
  return {
    source: await db.task.findUniqueOrThrow({ where: { id: source.id } }),
    active,
    note,
    phases,
    p1,
    p3,
  };
}

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("duplicateTaskAction (D30)", () => {
  it("copia exatamente o que D30 lista e leva à cópia", async () => {
    const w = await world();
    const { source, active, note, phases, p1, p3 } = await fullTask(w);

    const { location } = await duplicate({ taskId: source.id });

    const copy = await lastTask(w.project.id);
    expect(location).toBe(`/projetos/${w.project.id}/tarefas/${copy.number}`);
    expect(revalidatePath).toHaveBeenCalledWith(
      `/projetos/${w.project.id}`,
      "layout",
    );
    const notStarted = await db.taskStatus.findFirstOrThrow({
      where: { projectId: w.project.id, category: "NOT_STARTED" },
      orderBy: { position: "asc" },
    });
    expect(copy).toMatchObject({
      title: "Comissionamento (cópia)",
      description: "Testes de campo",
      type: "DELIVERABLE",
      acceptanceCriteria: "Laudo assinado",
      priority: "HIGH",
      listId: source.listId,
      parentId: null,
      depth: 0,
      assigneeId: w.guest.id,
      startDate: source.startDate,
      dueDate: source.dueDate,
      estimateMinutes: 90,
      statusId: notStarted.id,
      createdById: w.editor.id,
      blockedReason: null,
      blockedAt: null,
      archivedAt: null,
      version: 1,
    });
    expect(copy.number).toBeGreaterThan(source.number);

    // Etiquetas ativas; valores só de campos ativos, sem opções arquivadas.
    const labels = await db.taskLabelAssignment.findMany({
      where: { taskId: copy.id },
    });
    expect(labels.map((row) => row.labelId)).toEqual([active.id]);
    const values = await db.taskFieldValue.findMany({
      where: { taskId: copy.id },
      orderBy: { fieldId: "asc" },
    });
    expect(
      values.map((row) => ({
        fieldId: row.fieldId,
        textValue: row.textValue,
        optionIds: row.optionIds,
      })),
    ).toEqual(
      [
        { fieldId: note.id, textValue: "ok", optionIds: [] },
        { fieldId: phases.id, textValue: null, optionIds: [p1.id, p3.id] },
      ].sort((a, b) => a.fieldId.localeCompare(b.fieldId)),
    );
    // Checklist desmarcada, na mesma ordem.
    const items = await db.checklistItem.findMany({
      where: { taskId: copy.id },
      orderBy: { position: "asc" },
    });
    expect(
      items.map((item) => ({
        text: item.text,
        done: item.done,
        position: item.position,
      })),
    ).toEqual([
      { text: "Medir isolação", done: false, position: 1 },
      { text: "Fotografar painel", done: false, position: 2 },
    ]);
    // Nunca: colaboradores, dependências, subtarefas.
    expect(
      await db.taskCollaborator.count({ where: { taskId: copy.id } }),
    ).toBe(0);
    expect(
      await db.taskDependency.count({
        where: { OR: [{ predecessorId: copy.id }, { successorId: copy.id }] },
      }),
    ).toBe(0);
    // A original não muda.
    expect(
      await db.task.findUniqueOrThrow({ where: { id: source.id } }),
    ).toEqual(source);
  });

  it("a linha do tempo da cópia diz de onde veio e não traz o histórico da original", async () => {
    const w = await world();
    const source = await w.task({ title: "Comissionamento" });
    await duplicate({ taskId: source.id });
    const copy = await lastTask(w.project.id);

    const timeline = await getTaskTimeline(asActor(w.editor), copy.id);
    expect(timeline).toHaveLength(1);
    expect(timeline[0]).toMatchObject({
      actor: "Edu Editor",
      summary: [`Duplicada de ${n(source)}`],
    });
    const audit = await db.auditLog.findFirstOrThrow({
      where: { action: "task.create", entityId: copy.id },
    });
    expect(audit.after).toMatchObject({ duplicatedFrom: source.number });
  });

  it("sem marcar, não copia subtarefas; marcando, copia a subárvore ativa com as mesmas regras", async () => {
    const w = await world();
    const source = await w.task({ title: "Painel" });
    const sub = await w.task({
      title: "Montagem",
      parentId: source.id,
      assigneeId: w.editor.id,
      statusName: "Concluído",
    });
    const subsub = await w.task({ title: "Bornes", parentId: sub.id });
    await w.task({ title: "Descartada", parentId: source.id, archived: true });
    await db.checklistItem.create({
      data: {
        organizationId: w.organizationId,
        taskId: subsub.id,
        text: "Apertar",
        done: true,
        position: 1,
        createdById: w.manager.id,
      },
    });

    await duplicate({ taskId: source.id });
    const plain = await lastTask(w.project.id);
    expect(await childrenOf(plain.id)).toEqual([]);

    await duplicate({ taskId: source.id, includeSubtasks: "on" });
    const tasks = await db.task.findMany({
      where: { projectId: w.project.id, number: { gt: plain.number } },
      orderBy: { number: "asc" },
    });
    const [root, subCopy, subsubCopy] = tasks;
    expect(tasks).toHaveLength(3);
    expect(root).toMatchObject({
      title: "Painel (cópia)",
      parentId: null,
      depth: 0,
    });
    const notStarted = await db.taskStatus.findFirstOrThrow({
      where: { projectId: w.project.id, category: "NOT_STARTED" },
      orderBy: { position: "asc" },
    });
    expect(subCopy).toMatchObject({
      title: "Montagem",
      parentId: root.id,
      depth: 1,
      listId: null,
      assigneeId: w.editor.id,
      statusId: notStarted.id,
    });
    expect(subsubCopy).toMatchObject({
      title: "Bornes",
      parentId: subCopy.id,
      depth: 2,
    });
    expect(
      await db.checklistItem.findMany({
        where: { taskId: subsubCopy.id },
        select: { text: true, done: true },
      }),
    ).toEqual([{ text: "Apertar", done: false }]);
    const audits = await db.auditLog.findMany({
      where: {
        action: "task.create",
        entityId: { in: [subCopy.id, subsubCopy.id] },
      },
    });
    expect(audits.map((a) => a.after)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ duplicatedFrom: sub.number }),
        expect.objectContaining({ duplicatedFrom: subsub.number }),
      ]),
    );
  });

  it("subtarefa duplicada fica sob a mesma principal, no mesmo nível (D1)", async () => {
    const w = await world();
    const root = await w.task({ title: "Painel" });
    const sub = await w.task({ title: "Montagem", parentId: root.id });
    const subsub = await w.task({ title: "Bornes", parentId: sub.id });

    await duplicate({ taskId: subsub.id, includeSubtasks: "on" });
    const copy = await lastTask(w.project.id);
    expect(copy).toMatchObject({
      title: "Bornes (cópia)",
      parentId: sub.id,
      depth: 2,
      listId: null,
    });

    await duplicate({ taskId: sub.id, includeSubtasks: "on" });
    const subCopy = await db.task.findFirstOrThrow({
      where: { projectId: w.project.id, title: "Montagem (cópia)" },
    });
    expect(subCopy).toMatchObject({ parentId: root.id, depth: 1 });
    // A subárvore copiada inclui a cópia feita antes (Bornes e Bornes (cópia)).
    expect((await childrenOf(subCopy.id)).map((t) => t.title)).toEqual([
      "Bornes",
      "Bornes (cópia)",
    ]);
  });

  it("espera o arquivamento em curso de uma subtarefa e não a copia", async () => {
    const w = await world();
    const source = await w.task({ title: "Painel" });
    const sub = await w.task({ title: "Montagem", parentId: source.id });
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked = () => {};
    const isLocked = new Promise<void>((resolve) => (locked = resolve));
    // Arquivamento da subtarefa em andamento (mesma trava do lockDescendants).
    const holder = db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "task" WHERE "id" = ${sub.id} FOR NO KEY UPDATE`;
      await tx.task.update({
        where: { id: sub.id },
        data: { archivedAt: new Date() },
      });
      locked();
      await held;
    });
    await isLocked;
    const copying = duplicate({ taskId: source.id, includeSubtasks: "on" });
    const first = await Promise.race([
      copying.then(() => "terminou"),
      new Promise((resolve) => setTimeout(() => resolve("esperando"), 500)),
    ]);
    release();
    await holder;
    expect(first).toBe("esperando");
    expect((await copying).location).not.toBeNull();
    const copy = await lastTask(w.project.id);
    expect(copy.title).toBe("Painel (cópia)");
    expect(await childrenOf(copy.id)).toEqual([]);
  });

  it("usa a lista da original lida sob a trava, se ela mudou de lista enquanto a cópia esperava", async () => {
    const w = await world();
    const source = await w.task({ title: "Painel" });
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
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked = () => {};
    const isLocked = new Promise<void>((resolve) => (locked = resolve));
    // Mudança de lista em andamento: a cópia lê a lista antiga antes de travar.
    const holder = db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "task" WHERE "id" = ${source.id} FOR NO KEY UPDATE`;
      await tx.task.update({
        where: { id: source.id },
        data: { listId: target.id },
      });
      locked();
      await held;
    });
    await isLocked;
    const copying = duplicate({ taskId: source.id });
    const first = await Promise.race([
      copying.then(() => "terminou"),
      new Promise((resolve) => setTimeout(() => resolve("esperando"), 500)),
    ]);
    release();
    await holder;
    expect(first).toBe("esperando");
    expect((await copying).location).not.toBeNull();
    expect(await lastTask(w.project.id)).toMatchObject({
      title: "Painel (cópia)",
      listId: target.id,
    });
  });

  it("subtarefa com a principal arquivada é recusada com a mensagem da principal", async () => {
    const w = await world();
    const root = await w.task({ title: "Painel" });
    const sub = await w.task({ title: "Montagem", parentId: root.id });
    // Arquivamento da principal que terminou depois da leitura da subtarefa.
    await db.task.update({
      where: { id: root.id },
      data: { archivedAt: new Date() },
    });

    const { state } = await duplicate({ taskId: sub.id });

    expect(state).toMatchObject({
      status: "error",
      message:
        "A tarefa principal está arquivada. Restaure-a para duplicar a subtarefa.",
    });
  });

  it("responsável que perdeu o acesso ao projeto não vai para a cópia (D4)", async () => {
    const w = await world();
    const source = await w.task({ assigneeId: w.viewer.id });
    await db.projectShare.updateMany({
      where: { projectId: w.project.id, userId: w.viewer.id },
      data: { status: "REVOKED", revokedAt: new Date() },
    });
    await duplicate({ taskId: source.id });
    expect((await lastTask(w.project.id)).assigneeId).toBeNull();
  });

  it("título longo é encurtado para caber o sufixo", async () => {
    const w = await world();
    const source = await w.task({ title: "x".repeat(200) });
    await duplicate({ taskId: source.id });
    const copy = await lastTask(w.project.id);
    expect(copy.title).toHaveLength(200);
    expect(copy.title.endsWith("x (cópia)")).toBe(true);
  });

  it("valor de seleção com só opções arquivadas não é copiado", async () => {
    const w = await world();
    const source = await w.task();
    const phases = await field(w, "Fases", "MULTI_SELECT", [
      { label: "Obra", archived: true },
    ]);
    await db.taskFieldValue.create({
      data: {
        organizationId: w.organizationId,
        taskId: source.id,
        fieldId: phases.id,
        optionIds: [phases.fieldOptions[0].id],
        updatedById: w.manager.id,
      },
    });
    await duplicate({ taskId: source.id });
    const copy = await lastTask(w.project.id);
    expect(await db.taskFieldValue.count({ where: { taskId: copy.id } })).toBe(
      0,
    );
  });

  it("o detalhe oferece Duplicar só a quem edita a tarefa ativa", async () => {
    const w = await world();
    const source = await w.task({ assigneeId: w.guest.id });
    const archived = await w.task({ archived: true });
    const flag = async (user: typeof w.editor, number: number) =>
      (await getTaskDetail(asActor(user), w.project.id, number)).can.duplicate;
    expect(await flag(w.editor, source.number)).toBe(true);
    expect(await flag(w.viewer, source.number)).toBe(false);
    expect(await flag(w.guest, source.number)).toBe(false);
    expect(await flag(w.editor, archived.number)).toBe(false);
  });

  it("recusa sem permissão, sem acesso, tarefa ou projeto arquivado e entrada inválida, sem gravar", async () => {
    const w = await world();
    const source = await w.task({ assigneeId: w.guest.id });
    const archivedTask = await w.task({ archived: true });
    const before = await db.task.count();

    actAs(w.viewer);
    expect((await duplicate({ taskId: source.id })).state).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    // Convidado responsável (decisão 1) só muda status, bloqueio e checklist.
    actAs(w.guest);
    expect((await duplicate({ taskId: source.id })).state).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    actAs(w.outsider);
    expect((await duplicate({ taskId: source.id })).state).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
    actAs(w.editor);
    expect((await duplicate({ taskId: archivedTask.id })).state).toMatchObject({
      status: "error",
      message: TASK_ARCHIVED,
    });
    expect((await duplicate({})).state).toMatchObject({
      status: "error",
      fieldErrors: { taskId: expect.any(Array) },
    });
    expect(
      (await duplicate({ taskId: source.id, includeSubtasks: "talvez" })).state,
    ).toMatchObject({ status: "error" });
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });
    expect((await duplicate({ taskId: source.id })).state).toMatchObject({
      status: "error",
      message: PROJECT_ARCHIVED,
    });
    expect(await db.task.count()).toBe(before);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
