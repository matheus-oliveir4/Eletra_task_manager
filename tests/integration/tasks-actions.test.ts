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
import { todayInTimeZone } from "@/lib/tasks";
import { parseTaskListFilters } from "@/lib/validation/tasks";
import {
  addCollaboratorAction,
  assignTaskAction,
  changeTaskDueDateAction,
  changeTaskPriorityAction,
  changeTaskStatusAction,
  createTaskAction,
  quickCreateTaskAction,
  removeCollaboratorAction,
  updateTaskAction,
} from "@/server/tasks/actions";
import {
  getTaskDetail,
  getTaskFormContext,
  listProjectMembers,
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
const PROJECT_ARCHIVED = "Este projeto está arquivado. Restaure-o para editar.";
const TASK_ARCHIVED = "Esta tarefa está arquivada. Restaure-a para editar.";
const NO_ACCESS = "Esta pessoa não tem acesso ao projeto.";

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
  const user = (role: "MEMBER" | "ADMIN" | "GUEST", name: string) =>
    createUser({ organizationId, role, name });
  const manager = await user("MEMBER", "Gina Gestora");
  const editor = await user("MEMBER", "Edu Editor");
  const viewer = await user("MEMBER", "Vera Leitora");
  const guest = await user("GUEST", "Caio Convidado");
  const outsider = await user("MEMBER", "Otto Fora");
  const admin = await user("ADMIN", "Ada Adm");
  const space = await createSpace({ organizationId, createdById: admin.id });
  const project = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Subestação Norte",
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
  const share = (userId: string, level: "VIEW" | "COMMENT" | "EDIT") =>
    shareWith({
      organizationId,
      projectId: project.id,
      createdById: manager.id,
      userId,
      level,
    });
  await share(editor.id, "EDIT");
  await share(viewer.id, "VIEW");
  await share(guest.id, "COMMENT");
  const list = await db.taskList.findFirstOrThrow({
    where: { projectId: project.id },
  });
  actAs(editor);
  return {
    org,
    organizationId,
    manager,
    editor,
    viewer,
    guest,
    outsider,
    admin,
    project,
    archived,
    other,
    list,
  };
}

type World = Awaited<ReturnType<typeof world>>;

const fields = (w: World, extra: Record<string, string> = {}) => ({
  projectId: w.project.id,
  listId: w.list.id,
  title: "Trocar disjuntor",
  description: "Disjuntor do painel 3",
  type: "FIX",
  acceptanceCriteria: "",
  priority: "HIGH",
  startDate: "2026-12-01",
  dueDate: "2026-12-10",
  estimate: "1,5",
  assigneeId: "",
  parentNumber: "",
  ...extra,
});

/** Executa a action de criação e devolve o destino do redirect (lançado pelo Next fora do try). */
async function createAndGetRedirect(values: Record<string, string>) {
  try {
    const state = await createTaskAction(IDLE, form(values));
    return { state, location: null };
  } catch (error) {
    const digest = String((error as { digest?: unknown }).digest ?? "");
    if (!digest.startsWith("NEXT_REDIRECT")) throw error;
    return { state: null, location: digest.split(";")[2] };
  }
}

const auditOf = (action: string) =>
  db.auditLog.findMany({ where: { action }, orderBy: { createdAt: "asc" } });

const statusNamed = (projectId: string, name: string) =>
  db.taskStatus.findFirstOrThrow({ where: { projectId, name } });

/** Data AAAA-MM-DD deslocada em dias a partir de hoje no fuso da organização. */
function dayOffset(days: number): string {
  const today = new Date(`${todayInTimeZone("America/Sao_Paulo")}T00:00:00Z`);
  today.setUTCDate(today.getUTCDate() + days);
  return today.toISOString().slice(0, 10);
}

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("createTaskAction", () => {
  it("quem edita cria a tarefa principal no primeiro status, audita, revalida e abre o detalhe", async () => {
    const w = await world();
    const { location } = await createAndGetRedirect(fields(w));
    const task = await db.task.findFirstOrThrow({
      where: { projectId: w.project.id },
      include: { status: true },
    });
    expect(location).toBe(`/projetos/${w.project.id}/tarefas/${task.number}`);
    expect(task).toMatchObject({
      title: "Trocar disjuntor",
      description: "Disjuntor do painel 3",
      type: "FIX",
      acceptanceCriteria: null,
      priority: "HIGH",
      estimateMinutes: 90,
      depth: 0,
      parentId: null,
      listId: w.list.id,
      createdById: w.editor.id,
      version: 1,
    });
    expect(task.status.name).toBe("A fazer");
    expect(task.dueDate?.toISOString().slice(0, 10)).toBe("2026-12-10");
    const [log] = await auditOf("task.create");
    expect(log).toMatchObject({
      actorId: w.editor.id,
      entityType: "task",
      entityId: task.id,
    });
    expect(log.after).toMatchObject({
      projectId: w.project.id,
      number: task.number,
      statusName: "A fazer",
      listName: "Geral",
      dueDate: "2026-12-10",
      estimateMinutes: 90,
    });
    expect(revalidatePath).toHaveBeenCalledWith(
      `/projetos/${w.project.id}`,
      "layout",
    );
  });

  it("entrada inválida volta com os erros nos campos e não cria nada", async () => {
    const w = await world();
    const { state } = await createAndGetRedirect(
      fields(w, { title: " ", estimate: "1h" }),
    );
    expect(state?.status).toBe("error");
    const errors = state?.status === "error" ? state.fieldErrors : {};
    expect(errors?.title).toEqual(["Informe o título."]);
    expect(errors?.estimate).toEqual([
      "Use horas com até duas casas, como 1,5.",
    ]);
    // A ordem das datas é conferida quando os demais campos são válidos.
    const dates = await createAndGetRedirect(
      fields(w, { dueDate: "2026-11-01" }),
    );
    expect(
      dates.state?.status === "error" && dates.state.fieldErrors?.dueDate,
    ).toEqual(["O vencimento não pode ser anterior ao início."]);
    expect(await db.task.count()).toBe(0);
  });

  it("Ver e Comentar não criam; sem acesso responde como inexistente; projeto arquivado é só leitura", async () => {
    const w = await world();
    for (const user of [w.viewer, w.guest]) {
      actAs(user);
      expect((await createAndGetRedirect(fields(w))).state).toMatchObject({
        status: "error",
        message: FORBIDDEN_MESSAGE,
      });
    }
    actAs(w.outsider);
    expect((await createAndGetRedirect(fields(w))).state).toMatchObject({
      message: NOT_FOUND_MESSAGE,
    });
    actAs(w.manager);
    const archivedList = await db.taskList.findFirstOrThrow({
      where: { projectId: w.archived.id },
    });
    expect(
      (
        await createAndGetRedirect(
          fields(w, { projectId: w.archived.id, listId: archivedList.id }),
        )
      ).state,
    ).toMatchObject({ message: PROJECT_ARCHIVED });
    expect(await db.task.count()).toBe(0);
  });

  it("recusa lista de outro projeto ou arquivada, no campo da lista", async () => {
    const w = await world();
    const otherList = await db.taskList.findFirstOrThrow({
      where: { projectId: w.other.id },
    });
    const archivedList = await db.taskList.create({
      data: {
        organizationId: w.organizationId,
        projectId: w.project.id,
        name: "Antiga",
        nameKey: "antiga",
        position: 1,
        createdById: w.manager.id,
        archivedAt: new Date(),
      },
    });
    for (const listId of [otherList.id, archivedList.id]) {
      const { state } = await createAndGetRedirect(fields(w, { listId }));
      expect(state?.status === "error" && state.fieldErrors?.listId).toEqual([
        "Escolha uma lista ativa deste projeto.",
      ]);
    }
  });

  it("responsável precisa ter acesso ao projeto; convidado com acesso pode ser responsável", async () => {
    const w = await world();
    const { state } = await createAndGetRedirect(
      fields(w, { assigneeId: w.outsider.id }),
    );
    expect(state?.status === "error" && state.fieldErrors?.assigneeId).toEqual([
      NO_ACCESS,
    ]);
    const ok = await createAndGetRedirect(
      fields(w, { assigneeId: w.guest.id }),
    );
    expect(ok.location).not.toBeNull();
    expect((await db.task.findFirstOrThrow()).assigneeId).toBe(w.guest.id);
  });

  it("cria subtarefa e sub-subtarefa sem lista; o terceiro nível é recusado (decisão 3)", async () => {
    const w = await world();
    const root = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    const sub = await createAndGetRedirect(
      fields(w, { listId: "", parentNumber: String(root.number) }),
    );
    expect(sub.location).not.toBeNull();
    const child = await db.task.findFirstOrThrow({
      where: { parentId: root.id },
    });
    expect(child).toMatchObject({ depth: 1, listId: null });
    await createAndGetRedirect(
      fields(w, { listId: "", parentNumber: String(child.number) }),
    );
    const grandchild = await db.task.findFirstOrThrow({
      where: { parentId: child.id },
    });
    expect(grandchild.depth).toBe(2);
    const { state } = await createAndGetRedirect(
      fields(w, { listId: "", parentNumber: String(grandchild.number) }),
    );
    expect(state).toMatchObject({
      status: "error",
      message: "Esta tarefa já está no último nível de subtarefas.",
    });
    const [log] = await auditOf("task.create");
    expect(log.after).toMatchObject({ parentId: root.id, listName: null });
  });

  it("recusa subtarefa de principal arquivada e de principal de outro projeto", async () => {
    const w = await world();
    const archivedRoot = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      archived: true,
    });
    expect(
      (
        await createAndGetRedirect(
          fields(w, { listId: "", parentNumber: String(archivedRoot.number) }),
        )
      ).state,
    ).toMatchObject({
      message:
        "A tarefa principal está arquivada. Restaure-a para criar subtarefas.",
    });
    const foreign = await createTask({
      projectId: w.other.id,
      createdById: w.manager.id,
    });
    expect(
      (
        await createAndGetRedirect(
          fields(w, { listId: "", parentNumber: String(foreign.number) }),
        )
      ).state,
    ).toMatchObject({ message: NOT_FOUND_MESSAGE });
  });
});

describe("quickCreateTaskAction", () => {
  it("cria com título e lista e informa o número", async () => {
    const w = await world();
    const state = await quickCreateTaskAction(
      IDLE,
      form({ projectId: w.project.id, listId: w.list.id, title: " Medir " }),
    );
    const task = await db.task.findFirstOrThrow();
    expect(state).toEqual({
      status: "success",
      message: `Tarefa T-${task.number} criada.`,
      data: { number: task.number },
    });
    expect(task).toMatchObject({
      title: "Medir",
      type: "ACTIVITY",
      priority: "MEDIUM",
      assigneeId: null,
    });
  });

  it("título vazio vira erro; Ver não cria", async () => {
    const w = await world();
    const invalid = await quickCreateTaskAction(
      IDLE,
      form({ projectId: w.project.id, listId: w.list.id, title: "" }),
    );
    expect(invalid.status === "error" && invalid.fieldErrors?.title).toEqual([
      "Informe o título.",
    ]);
    actAs(w.viewer);
    expect(
      await quickCreateTaskAction(
        IDLE,
        form({ projectId: w.project.id, listId: w.list.id, title: "X" }),
      ),
    ).toMatchObject({ message: FORBIDDEN_MESSAGE });
  });

  it("numeração concorrente: 10 criações simultâneas recebem números distintos e consecutivos (D2)", async () => {
    const w = await world();
    const states = await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        quickCreateTaskAction(
          IDLE,
          form({
            projectId: w.project.id,
            listId: w.list.id,
            title: `Tarefa ${index}`,
          }),
        ),
      ),
    );
    expect(states.every((state) => state.status === "success")).toBe(true);
    const numbers = (await db.task.findMany({ select: { number: true } }))
      .map((task) => task.number)
      .sort((a, b) => a - b);
    expect(numbers).toEqual(
      Array.from({ length: 10 }, (_, index) => numbers[0] + index),
    );
    const org = await db.organization.findUniqueOrThrow({
      where: { id: w.organizationId },
    });
    expect(org.taskSeq).toBe(numbers.at(-1));
  });
});

describe("updateTaskAction", () => {
  const update = (
    w: World,
    task: { id: string },
    extra: Record<string, string> = {},
  ) =>
    updateTaskAction(
      IDLE,
      form({
        taskId: task.id,
        version: "1",
        listId: w.list.id,
        title: "Tarefa editada",
        description: "",
        type: "ACTIVITY",
        acceptanceCriteria: "",
        priority: "MEDIUM",
        startDate: "",
        dueDate: "",
        estimate: "",
        ...extra,
      }),
    );

  it("salva, sobe a versão e audita só os campos que mudaram", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      title: "Original",
    });
    const state = await update(w, task, {
      dueDate: "2026-12-20",
      estimate: "2",
      description: "Nova descrição",
    });
    expect(state).toMatchObject({
      status: "success",
      message: "Tarefa salva.",
    });
    const saved = await db.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(saved).toMatchObject({
      title: "Tarefa editada",
      description: "Nova descrição",
      estimateMinutes: 120,
      version: 2,
    });
    const [log] = await auditOf("task.update");
    expect(log.before).toEqual({
      title: "Original",
      description: null,
      dueDate: null,
      estimateMinutes: null,
    });
    expect(log.after).toEqual({
      title: "Tarefa editada",
      description: "Nova descrição",
      dueDate: "2026-12-20",
      estimateMinutes: 120,
    });
  });

  it("sem mudança não grava nem audita", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      title: "Tarefa editada",
    });
    expect((await update(w, task)).status).toBe("success");
    expect(
      (await db.task.findUniqueOrThrow({ where: { id: task.id } })).version,
    ).toBe(1);
    expect(await auditOf("task.update")).toHaveLength(0);
  });

  it("AC-20: a segunda edição com a mesma versão recebe o conflito com autor e horário", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    actAs(w.manager);
    expect((await update(w, task, { title: "Da Gina" })).status).toBe(
      "success",
    );
    actAs(w.editor);
    const state = await update(w, task, { title: "Do Edu" });
    expect(state).toMatchObject({
      status: "error",
      message:
        "Este registro foi alterado por outra pessoa enquanto você editava.",
      conflict: { by: "Gina Gestora" },
    });
    expect(state.status === "error" && state.conflict?.at).toMatch(
      /^\d{4}-\d{2}-\d{2}T/,
    );
    expect(
      (await db.task.findUniqueOrThrow({ where: { id: task.id } })).title,
    ).toBe("Da Gina");
  });

  it("move a principal para outra lista ativa; lista arquivada é recusada; subtarefa ignora a lista", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      title: "Tarefa editada",
    });
    const second = await db.taskList.create({
      data: {
        organizationId: w.organizationId,
        projectId: w.project.id,
        name: "Campo",
        nameKey: "campo",
        position: 1,
        createdById: w.manager.id,
      },
    });
    expect((await update(w, task, { listId: second.id })).status).toBe(
      "success",
    );
    const [log] = await auditOf("task.update");
    expect(log.after).toEqual({ listId: second.id, listName: "Campo" });
    await db.taskList.update({
      where: { id: w.list.id },
      data: { archivedAt: new Date() },
    });
    const refused = await update(w, task, { version: "2", listId: w.list.id });
    expect(refused.status === "error" && refused.fieldErrors?.listId).toEqual([
      "Escolha uma lista ativa deste projeto.",
    ]);
    const sub = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: task.id,
    });
    expect((await update(w, sub, { listId: second.id })).status).toBe(
      "success",
    );
    expect(
      (await db.task.findUniqueOrThrow({ where: { id: sub.id } })).listId,
    ).toBeNull();
  });

  it("convidado envolvido e Ver não editam dados; tarefa arquivada é só leitura; entrada inválida", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      assigneeId: w.guest.id,
    });
    for (const user of [w.guest, w.viewer]) {
      actAs(user);
      expect(await update(w, task)).toMatchObject({
        message: FORBIDDEN_MESSAGE,
      });
    }
    actAs(w.outsider);
    expect(await update(w, task)).toMatchObject({ message: NOT_FOUND_MESSAGE });
    actAs(w.editor);
    const invalid = await update(w, task, { version: "abc" });
    expect(
      invalid.status === "error" && invalid.fieldErrors?.version,
    ).toBeTruthy();
    const archived = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      archived: true,
    });
    expect(await update(w, archived)).toMatchObject({ message: TASK_ARCHIVED });
  });
});

describe("assignTaskAction", () => {
  it("atribui a quem tem acesso; o responsável sai dos colaboradores; audita", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    await db.taskCollaborator.create({
      data: {
        organizationId: w.organizationId,
        taskId: task.id,
        userId: w.viewer.id,
        addedById: w.manager.id,
      },
    });
    const state = await assignTaskAction(
      IDLE,
      form({ taskId: task.id, version: 1, assigneeId: w.viewer.id }),
    );
    expect(state).toMatchObject({ status: "success" });
    const saved = await db.task.findUniqueOrThrow({
      where: { id: task.id },
      include: { collaborators: true },
    });
    expect(saved).toMatchObject({ assigneeId: w.viewer.id, version: 2 });
    expect(saved.collaborators).toHaveLength(0);
    const [log] = await auditOf("task.assign");
    expect(log.before).toEqual({ assigneeId: null });
    expect(log.after).toEqual({
      assigneeId: w.viewer.id,
      leftCollaborators: true,
    });
    // Remover o responsável
    expect(
      (
        await assignTaskAction(
          IDLE,
          form({ taskId: task.id, version: 2, assigneeId: "" }),
        )
      ).status,
    ).toBe("success");
    expect(
      (await db.task.findUniqueOrThrow({ where: { id: task.id } })).assigneeId,
    ).toBeNull();
  });

  it("recusa quem não tem acesso, quem só vê e entrada inválida", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    const refused = await assignTaskAction(
      IDLE,
      form({ taskId: task.id, version: 1, assigneeId: w.outsider.id }),
    );
    expect(
      refused.status === "error" && refused.fieldErrors?.assigneeId,
    ).toEqual([NO_ACCESS]);
    const invalid = await assignTaskAction(
      IDLE,
      form({ taskId: task.id, assigneeId: w.viewer.id }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.version,
    ).toBeTruthy();
    actAs(w.viewer);
    expect(
      await assignTaskAction(
        IDLE,
        form({ taskId: task.id, version: 1, assigneeId: w.viewer.id }),
      ),
    ).toMatchObject({ message: FORBIDDEN_MESSAGE });
  });
});

describe("colaboradores", () => {
  it("adiciona e remove, sobe a versão e audita a lista antes e depois", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      assigneeId: w.editor.id,
    });
    const add = (userId: string) =>
      addCollaboratorAction(IDLE, form({ taskId: task.id, userId }));
    expect(await add(w.viewer.id)).toMatchObject({ status: "success" });
    expect(await add(w.guest.id)).toMatchObject({ status: "success" });
    expect(
      (await db.task.findUniqueOrThrow({ where: { id: task.id } })).version,
    ).toBe(3);
    const logs = await auditOf("task.collaborators");
    expect(logs[1].before).toEqual({ collaboratorIds: [w.viewer.id] });
    expect(logs[1].after).toEqual({
      collaboratorIds: [w.viewer.id, w.guest.id].sort(),
    });

    const repeated = await add(w.viewer.id);
    expect(repeated.status === "error" && repeated.fieldErrors?.userId).toEqual(
      ["Esta pessoa já colabora nesta tarefa."],
    );
    const assignee = await add(w.editor.id);
    expect(assignee.status === "error" && assignee.fieldErrors?.userId).toEqual(
      ["Esta pessoa já é a responsável pela tarefa."],
    );
    const outsider = await add(w.outsider.id);
    expect(outsider.status === "error" && outsider.fieldErrors?.userId).toEqual(
      [NO_ACCESS],
    );

    const remove = (userId: string) =>
      removeCollaboratorAction(IDLE, form({ taskId: task.id, userId }));
    expect(await remove(w.viewer.id)).toMatchObject({ status: "success" });
    expect(await remove(w.viewer.id)).toMatchObject({
      message: NOT_FOUND_MESSAGE,
    });
    expect(
      await db.taskCollaborator.findMany({ where: { taskId: task.id } }),
    ).toEqual([expect.objectContaining({ userId: w.guest.id })]);
  });

  it("remover: entrada inválida, Ver, convidado envolvido e sem acesso são recusados", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      assigneeId: w.guest.id,
    });
    await addCollaboratorAction(
      IDLE,
      form({ taskId: task.id, userId: w.viewer.id }),
    );
    const invalid = await removeCollaboratorAction(
      IDLE,
      form({ taskId: task.id, userId: "" }),
    );
    expect(invalid.status === "error" && invalid.fieldErrors?.userId).toEqual([
      "Escolha uma pessoa.",
    ]);
    const remove = () =>
      removeCollaboratorAction(
        IDLE,
        form({ taskId: task.id, userId: w.viewer.id }),
      );
    for (const user of [w.viewer, w.guest]) {
      actAs(user);
      expect(await remove()).toMatchObject({ message: FORBIDDEN_MESSAGE });
    }
    actAs(w.outsider);
    expect(await remove()).toMatchObject({ message: NOT_FOUND_MESSAGE });
    expect(
      await db.taskCollaborator.count({ where: { taskId: task.id } }),
    ).toBe(1);
  });

  it("duas adições simultâneas: a auditoria de cada uma parte da lista que a outra deixou", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    await Promise.all(
      [w.viewer.id, w.guest.id].map((userId) =>
        addCollaboratorAction(IDLE, form({ taskId: task.id, userId })),
      ),
    );
    const logs = await auditOf("task.collaborators");
    expect(logs.map((log) => log.before)).toContainEqual({
      collaboratorIds: [],
    });
    expect(logs.map((log) => log.after)).toContainEqual({
      collaboratorIds: [w.viewer.id, w.guest.id].sort(),
    });
  });

  it("convidado envolvido não mexe nos colaboradores; entrada inválida", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      assigneeId: w.guest.id,
    });
    const invalid = await addCollaboratorAction(
      IDLE,
      form({ taskId: task.id, userId: "" }),
    );
    expect(invalid.status === "error" && invalid.fieldErrors?.userId).toEqual([
      "Escolha uma pessoa.",
    ]);
    actAs(w.guest);
    expect(
      await addCollaboratorAction(
        IDLE,
        form({ taskId: task.id, userId: w.viewer.id }),
      ),
    ).toMatchObject({ message: FORBIDDEN_MESSAGE });
  });
});

describe("changeTaskStatusAction", () => {
  it("convidado responsável e colaborador com Ver mudam o status; audita nomes antes e depois", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      assigneeId: w.guest.id,
    });
    await db.taskCollaborator.create({
      data: {
        organizationId: w.organizationId,
        taskId: task.id,
        userId: w.viewer.id,
        addedById: w.manager.id,
      },
    });
    const doing = await statusNamed(w.project.id, "Em andamento");
    const review = await statusNamed(w.project.id, "Em revisão");
    actAs(w.guest);
    expect(
      await changeTaskStatusAction(
        IDLE,
        form({ taskId: task.id, version: 1, statusId: doing.id }),
      ),
    ).toMatchObject({ status: "success", message: "Status atualizado." });
    actAs(w.viewer);
    expect(
      await changeTaskStatusAction(
        IDLE,
        form({ taskId: task.id, version: 2, statusId: review.id }),
      ),
    ).toMatchObject({ status: "success" });
    const logs = await auditOf("task.status");
    expect(logs[0].before).toMatchObject({ statusName: "A fazer" });
    expect(logs[0].after).toEqual({
      statusId: doing.id,
      statusName: "Em andamento",
    });
    expect(logs[1].actorId).toBe(w.viewer.id);
  });

  it("não envolvido com Ver ou Comentar é recusado; status de outro projeto; versão velha; entrada inválida", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    const doing = await statusNamed(w.project.id, "Em andamento");
    for (const user of [w.viewer, w.guest]) {
      actAs(user);
      expect(
        await changeTaskStatusAction(
          IDLE,
          form({ taskId: task.id, version: 1, statusId: doing.id }),
        ),
      ).toMatchObject({ message: FORBIDDEN_MESSAGE });
    }
    actAs(w.editor);
    const foreign = await statusNamed(w.other.id, "Em andamento");
    const wrong = await changeTaskStatusAction(
      IDLE,
      form({ taskId: task.id, version: 1, statusId: foreign.id }),
    );
    expect(wrong.status === "error" && wrong.fieldErrors?.statusId).toEqual([
      "Escolha um status deste projeto.",
    ]);
    const invalid = await changeTaskStatusAction(
      IDLE,
      form({ taskId: task.id, version: 1, statusId: "" }),
    );
    expect(invalid.status === "error" && invalid.fieldErrors?.statusId).toEqual(
      ["Escolha um status."],
    );
    await changeTaskStatusAction(
      IDLE,
      form({ taskId: task.id, version: 1, statusId: doing.id }),
    );
    const done = await statusNamed(w.project.id, "Concluído");
    expect(
      await changeTaskStatusAction(
        IDLE,
        form({ taskId: task.id, version: 1, statusId: done.id }),
      ),
    ).toMatchObject({ status: "error", conflict: { by: "Edu Editor" } });
  });
});

describe.each<{
  name: string;
  action: typeof changeTaskPriorityAction;
  input: Record<string, string>;
  message: string;
  saved: object;
  before: object;
  after: object;
  invalid: Record<string, string>;
  field: string;
}>([
  {
    name: "changeTaskPriorityAction",
    action: changeTaskPriorityAction,
    input: { priority: "CRITICAL" },
    message: "Prioridade atualizada.",
    saved: { priority: "CRITICAL" },
    before: { priority: "MEDIUM" },
    after: { priority: "CRITICAL" },
    invalid: { priority: "URGENTE" },
    field: "priority",
  },
  {
    name: "changeTaskDueDateAction",
    action: changeTaskDueDateAction,
    input: { dueDate: "2026-12-20" },
    message: "Vencimento atualizado.",
    saved: { dueDate: new Date("2026-12-20T00:00:00.000Z") },
    before: { dueDate: null },
    after: { dueDate: "2026-12-20" },
    invalid: { dueDate: "20/12/2026" },
    field: "dueDate",
  },
])("$name", (change) => {
  const send = (taskId: string, extra: Record<string, string> = {}) =>
    change.action(
      IDLE,
      form({ taskId, version: "1", ...change.input, ...extra }),
    );

  it("quem edita muda só esse campo, sobe a versão e audita como task.update", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      title: "Original",
      assigneeId: w.guest.id,
    });
    expect(await send(task.id)).toMatchObject({
      status: "success",
      message: change.message,
      data: { number: task.number },
    });
    const saved = await db.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(saved).toMatchObject({
      ...change.saved,
      title: "Original",
      assigneeId: w.guest.id,
      listId: task.listId,
      version: 2,
    });
    const [log] = await auditOf("task.update");
    expect(log.before).toEqual(change.before);
    expect(log.after).toEqual(change.after);
    expect(revalidatePath).toHaveBeenCalledWith(
      `/projetos/${w.project.id}`,
      "layout",
    );
  });

  it("envolvido sem edição, visualizador e quem não tem acesso são recusados", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      assigneeId: w.guest.id,
    });
    for (const user of [w.guest, w.viewer]) {
      actAs(user);
      expect(await send(task.id)).toMatchObject({ message: FORBIDDEN_MESSAGE });
    }
    actAs(w.outsider);
    expect(await send(task.id)).toMatchObject({ message: NOT_FOUND_MESSAGE });
    expect(
      (await db.task.findUniqueOrThrow({ where: { id: task.id } })).version,
    ).toBe(1);
    expect(await auditOf("task.update")).toHaveLength(0);
  });

  it("tarefa e projeto arquivados são só leitura", async () => {
    const w = await world();
    const archivedTask = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      archived: true,
    });
    expect(await send(archivedTask.id)).toMatchObject({
      message: TASK_ARCHIVED,
    });
    const inArchived = await createTask({
      projectId: w.archived.id,
      createdById: w.manager.id,
    });
    actAs(w.manager);
    expect(await send(inArchived.id)).toMatchObject({
      message: PROJECT_ARCHIVED,
    });
  });

  it("versão velha recebe o conflito; valor inválido é recusado no campo", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    const invalid = await send(task.id, change.invalid);
    expect(
      invalid.status === "error" && invalid.fieldErrors?.[change.field],
    ).toBeTruthy();
    // Sem o campo no envio: nada é apagado.
    const missing = await change.action(
      IDLE,
      form({ taskId: task.id, version: "1" }),
    );
    expect(
      missing.status === "error" && missing.fieldErrors?.[change.field],
    ).toBeTruthy();
    await db.task.update({ where: { id: task.id }, data: { version: 2 } });
    const stale = await send(task.id);
    expect(stale.status === "error" && stale.conflict).toBeTruthy();
    expect(await auditOf("task.update")).toHaveLength(0);
  });
});

describe("listTasks: o que cada pessoa edita na linha", () => {
  it("editor tudo; envolvido sem edição só o andamento; visualizador nada", async () => {
    const w = await world();
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      assigneeId: w.guest.id,
    });
    for (const [user, expected] of [
      [w.editor, { progress: true, update: true, labels: true }],
      [w.guest, { progress: true, update: false, labels: false }],
      [w.viewer, { progress: false, update: false, labels: false }],
    ] as const) {
      const list = await listTasks(
        asActor(user),
        w.project.id,
        parseTaskListFilters({}),
      );
      expect(list.groups[0].rows[0].can).toEqual(expected);
    }
  });
});

describe("changeTaskDueDateAction: datas", () => {
  const send = (taskId: string, dueDate: string) =>
    changeTaskDueDateAction(IDLE, form({ taskId, version: "1", dueDate }));

  it("vencimento anterior ao início é recusado no campo; vazio tira a data", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      startDate: "2026-12-10",
      dueDate: "2026-12-15",
    });
    const early = await send(task.id, "2026-12-09");
    expect(early).toMatchObject({
      status: "error",
      message: "O vencimento não pode ser anterior ao início.",
      fieldErrors: {
        dueDate: ["O vencimento não pode ser anterior ao início."],
      },
    });
    expect(await send(task.id, "")).toMatchObject({ status: "success" });
    expect(
      (await db.task.findUniqueOrThrow({ where: { id: task.id } })).dueDate,
    ).toBeNull();
  });
});

describe("listTasks", () => {
  it("agrupa as principais por lista com as subtarefas em dois níveis; sem acesso, NOT_FOUND", async () => {
    const w = await world();
    const root = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      title: "Principal",
    });
    const child = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: root.id,
      title: "Filha",
    });
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: child.id,
      title: "Neta",
    });
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: root.id,
      title: "Arquivada",
      archived: true,
    });
    await createTask({ projectId: w.other.id, createdById: w.manager.id });
    const result = await listTasks(
      asActor(w.viewer),
      w.project.id,
      parseTaskListFilters({}),
    );
    expect(result.project).toEqual({
      id: w.project.id,
      name: "Subestação Norte",
      archived: false,
    });
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]).toMatchObject({ key: w.list.id, label: "Geral" });
    const [row] = result.groups[0].rows;
    expect(row.title).toBe("Principal");
    expect(row.subtasks.map((s) => s.title)).toEqual(["Filha"]);
    expect(row.subtasks[0].subtasks.map((s) => s.title)).toEqual(["Neta"]);
    expect(result.total).toBe(1);
    expect(result.canCreate).toBe(false);
    expect(result.statuses).toHaveLength(5);
    expect(result.lists).toEqual([{ id: w.list.id, name: "Geral" }]);
    expect(result.members.map((m) => m.name)).toEqual(
      expect.arrayContaining(["Ada Adm", "Caio Convidado", "Gina Gestora"]),
    );
    expect(result.members.map((m) => m.name)).not.toContain("Otto Fora");
    await expect(
      listTasks(asActor(w.outsider), w.project.id, parseTaskListFilters({})),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("busca por número (T-12, #12, 12), título e descrição sem diferenciar maiúsculas", async () => {
    const w = await world();
    const target = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      title: "Trocar DISJUNTOR",
    });
    await db.task.update({
      where: { id: target.id },
      data: { description: "Painel com 100% de carga" },
    });
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      title: "Outra",
    });
    const search = async (q: string) =>
      (
        await listTasks(
          asActor(w.editor),
          w.project.id,
          parseTaskListFilters({ q }),
        )
      ).groups.flatMap((group) => group.rows.map((row) => row.title));
    for (const q of [
      `T-${target.number}`,
      `#${target.number}`,
      String(target.number),
      "disjuntor",
      "painel",
      "100%",
    ])
      expect(await search(q)).toEqual(["Trocar DISJUNTOR"]);
    expect(await search("inexistente")).toEqual([]);
  });

  it("filtra por responsável, status, prioridade, vencimento, bloqueio, atraso no fuso e arquivadas", async () => {
    const w = await world();
    const make = (
      title: string,
      extra: Partial<Parameters<typeof createTask>[0]> = {},
    ) =>
      createTask({
        projectId: w.project.id,
        createdById: w.manager.id,
        title,
        ...extra,
      });
    await make("Minha", { assigneeId: w.editor.id, dueDate: dayOffset(-1) });
    await make("Sem responsável", { dueDate: dayOffset(5) });
    await make("Da Vera", { assigneeId: w.viewer.id, dueDate: dayOffset(0) });
    await make("Concluída atrasada", {
      statusName: "Concluído",
      dueDate: dayOffset(-3),
    });
    const blocked = await make("Bloqueada");
    await db.task.update({
      where: { id: blocked.id },
      data: {
        priority: "CRITICAL",
        blockedReason: "Falta peça",
        blockedAt: new Date(),
        blockedById: w.manager.id,
      },
    });
    await make("Arquivada", { archived: true });

    const titles = async (params: Record<string, string>) =>
      (
        await listTasks(
          asActor(w.editor),
          w.project.id,
          parseTaskListFilters(params),
        )
      ).groups
        .flatMap((group) => group.rows.map((row) => row.title))
        .sort();
    expect(await titles({ resp: "eu" })).toEqual(["Minha"]);
    expect(await titles({ resp: w.viewer.id })).toEqual(["Da Vera"]);
    expect(await titles({ resp: "nenhum" })).toEqual([
      "Bloqueada",
      "Concluída atrasada",
      "Sem responsável",
    ]);
    const done = await statusNamed(w.project.id, "Concluído");
    expect(await titles({ status: done.id })).toEqual(["Concluída atrasada"]);
    expect(await titles({ prioridade: "CRITICAL" })).toEqual(["Bloqueada"]);
    expect(await titles({ de: dayOffset(0), ate: dayOffset(5) })).toEqual([
      "Da Vera",
      "Sem responsável",
    ]);
    expect(await titles({ bloqueadas: "1" })).toEqual(["Bloqueada"]);
    expect(await titles({ atrasadas: "1" })).toEqual(["Minha"]);
    expect(await titles({ arquivadas: "1" })).toEqual(["Arquivada"]);

    const all = await listTasks(
      asActor(w.editor),
      w.project.id,
      parseTaskListFilters({}),
    );
    const rows = all.groups.flatMap((group) => group.rows);
    expect(rows.find((row) => row.title === "Minha")?.overdue).toBe(true);
    expect(rows.find((row) => row.title === "Da Vera")?.overdue).toBe(false);
    expect(rows.find((row) => row.title === "Bloqueada")?.blocked).toBe(true);
    // D10: vencimento primeiro (sem data por último), depois número.
    expect(rows.map((row) => row.title)).toEqual([
      "Concluída atrasada",
      "Minha",
      "Da Vera",
      "Sem responsável",
      "Bloqueada",
    ]);
  });

  it("agrupa por status na ordem do fluxo, só com os grupos que têm tarefas", async () => {
    const w = await world();
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      statusName: "Concluído",
    });
    await createTask({ projectId: w.project.id, createdById: w.manager.id });
    const result = await listTasks(
      asActor(w.editor),
      w.project.id,
      parseTaskListFilters({ agrupar: "status" }),
    );
    expect(result.groups.map((group) => group.label)).toEqual([
      "A fazer",
      "Concluído",
    ]);
    expect(result.canCreate).toBe(true);
  });

  it("cada linha diz o que o ator pode mudar: status também para o envolvido; o resto só para quem edita", async () => {
    const w = await world();
    const base = { projectId: w.project.id, createdById: w.manager.id };
    await createTask({ ...base, title: "Da Vera", assigneeId: w.viewer.id });
    const shared = await createTask({ ...base, title: "Com a Vera" });
    await db.taskCollaborator.create({
      data: {
        organizationId: w.organizationId,
        taskId: shared.id,
        userId: w.viewer.id,
        addedById: w.manager.id,
      },
    });
    await createTask({ ...base, title: "De ninguém" });
    await createTask({ ...base, title: "Antiga", archived: true });
    const canOf = async (user: TestUser, params: Record<string, string> = {}) =>
      Object.fromEntries(
        (
          await listTasks(
            asActor(user),
            w.project.id,
            parseTaskListFilters(params),
          )
        ).groups
          .flatMap((group) => group.rows)
          .map((row) => [row.title, row.can]),
      );

    const all = { progress: true, update: true };
    const progress = { progress: true, update: false };
    const none = { progress: false, update: false };
    expect(await canOf(w.editor)).toEqual({
      "Da Vera": all,
      "Com a Vera": all,
      "De ninguém": all,
    });
    expect(await canOf(w.viewer)).toEqual({
      "Da Vera": progress,
      "Com a Vera": progress,
      "De ninguém": none,
    });
    expect(await canOf(w.editor, { arquivadas: "1" })).toEqual({
      Antiga: none,
    });
  });

  it("corta em 200 principais e avisa", async () => {
    const w = await world();
    const status = await statusNamed(w.project.id, "A fazer");
    await db.task.createMany({
      data: Array.from({ length: 201 }, (_, index) => ({
        organizationId: w.organizationId,
        projectId: w.project.id,
        number: index + 1,
        listId: w.list.id,
        title: `Tarefa ${index + 1}`,
        statusId: status.id,
        createdById: w.manager.id,
      })),
    });
    const result = await listTasks(
      asActor(w.editor),
      w.project.id,
      parseTaskListFilters({}),
    );
    expect(result.total).toBe(200);
    expect(result.truncated).toBe(true);
  });
});

describe("getTaskDetail", () => {
  it("AC-03: subtarefas com responsáveis próprios e o consolidado na principal", async () => {
    const w = await world();
    const root = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      title: "Comissionamento",
    });
    const first = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: root.id,
      assigneeId: w.editor.id,
      statusName: "Concluído",
    });
    await db.task.update({
      where: { id: first.id },
      data: { estimateMinutes: 60 },
    });
    const second = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: root.id,
      assigneeId: w.viewer.id,
      dueDate: dayOffset(-2),
    });
    await db.task.update({
      where: { id: second.id },
      data: { estimateMinutes: 30 },
    });
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: second.id,
      statusName: "Cancelado",
    });
    const detail = await getTaskDetail(
      asActor(w.viewer),
      w.project.id,
      root.number,
    );
    expect(detail.subtasks.map((s) => s.assignee?.name)).toEqual([
      "Vera Leitora",
      "Edu Editor",
    ]);
    expect(detail.subtasks[0].subtasks).toHaveLength(1);
    expect(detail.progress).toEqual({
      total: 3,
      byCategory: { NOT_STARTED: 1, IN_PROGRESS: 0, DONE: 1, CANCELED: 1 },
      overdue: 1,
      blocked: 0,
      estimateTotalMinutes: 90,
      estimateDoneMinutes: 60,
    });
    expect(detail.status.name).toBe("A fazer");
    expect(detail.can).toEqual({
      update: false,
      progress: false,
      createSubtask: false,
      checklist: false,
      convertItem: false,
      archive: false,
      restore: false,
      labels: false,
      fields: false,
      dependencies: false,
      duplicate: false,
    });

    const grandchild = await getTaskDetail(
      asActor(w.editor),
      w.project.id,
      (await db.task.findFirstOrThrow({ where: { parentId: second.id } }))
        .number,
    );
    expect(grandchild.trail).toEqual([
      { number: root.number, title: "Comissionamento" },
      { number: second.number, title: second.title },
    ]);
    expect(grandchild.list).toBeNull();
    expect(grandchild.can.createSubtask).toBe(false);
    expect(grandchild.can.update).toBe(true);
  });

  it("marca quem perdeu o acesso; convidado envolvido só progride; número de outro projeto é 404", async () => {
    const w = await world();
    const extra = await createUser({
      organizationId: w.organizationId,
      role: "MEMBER",
      name: "Rui Revogado",
    });
    const share = await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: extra.id,
      level: "VIEW",
    });
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      assigneeId: w.guest.id,
    });
    await db.taskCollaborator.create({
      data: {
        organizationId: w.organizationId,
        taskId: task.id,
        userId: extra.id,
        addedById: w.manager.id,
      },
    });
    await db.projectShare.update({
      where: { id: share.id },
      data: { status: "REVOKED", revokedAt: new Date() },
    });
    const detail = await getTaskDetail(
      asActor(w.guest),
      w.project.id,
      task.number,
    );
    expect(detail.assignee).toMatchObject({
      name: "Caio Convidado",
      hasAccess: true,
    });
    expect(detail.collaborators).toEqual([
      expect.objectContaining({ name: "Rui Revogado", hasAccess: false }),
    ]);
    // Expor o mínimo: o detalhe não manda matrícula de ninguém (convidado incluído).
    expect(detail.assignee).not.toHaveProperty("matricula");
    expect(detail.collaborators[0]).not.toHaveProperty("matricula");
    expect(detail.can).toMatchObject({ update: false, progress: true });
    expect(detail.list).toMatchObject({ id: w.list.id, name: "Geral" });

    const foreign = await createTask({
      projectId: w.other.id,
      createdById: w.manager.id,
    });
    await expect(
      getTaskDetail(asActor(w.editor), w.project.id, foreign.number),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      getTaskDetail(asActor(w.outsider), w.project.id, task.number),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      getTaskDetail(asActor(extra), w.project.id, task.number),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("projectTaskSummary e listProjectMembers", () => {
  it("conta principais e subtarefas ativas por categoria, atrasadas e bloqueadas", async () => {
    const w = await world();
    const root = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      dueDate: dayOffset(-1),
    });
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: root.id,
      statusName: "Em andamento",
    });
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      statusName: "Cancelado",
    });
    await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      archived: true,
    });
    await db.task.update({
      where: { id: root.id },
      data: {
        blockedReason: "Aguardando",
        blockedAt: new Date(),
        blockedById: w.manager.id,
      },
    });
    expect(await projectTaskSummary(asActor(w.viewer), w.project.id)).toEqual({
      total: 3,
      byCategory: { NOT_STARTED: 1, IN_PROGRESS: 1, DONE: 0, CANCELED: 1 },
      overdue: 1,
      blocked: 1,
    });
    await expect(
      projectTaskSummary(asActor(w.outsider), w.project.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("lista as pessoas com acesso ao projeto, por nome", async () => {
    const w = await world();
    const members = await listProjectMembers(asActor(w.editor), w.project.id);
    expect(members.map((m) => m.name)).toEqual([
      "Ada Adm",
      "Caio Convidado",
      "Edu Editor",
      "Gina Gestora",
      "Vera Leitora",
    ]);
    expect(Object.keys(members[0]).sort()).toEqual(["id", "name"]);
  });

  it("o detalhe só manda as pessoas do projeto a quem pode atribuir ou indicar quem resolve", async () => {
    const w = await world();
    const task = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      assigneeId: w.guest.id,
    });
    const membersFor = async (user: TestUser) =>
      (await getTaskDetail(asActor(user), w.project.id, task.number)).members;
    expect(await membersFor(w.viewer)).toEqual([]);
    expect((await membersFor(w.guest)).map((m) => m.name)).toContain(
      "Vera Leitora",
    );
    const forEditor = await membersFor(w.editor);
    expect(forEditor.length).toBeGreaterThan(0);
    expect(Object.keys(forEditor[0]).sort()).toEqual(["id", "name"]);
    const viewerDetail = await getTaskDetail(
      asActor(w.viewer),
      w.project.id,
      task.number,
    );
    expect(viewerDetail.assignee).toMatchObject({
      name: "Caio Convidado",
      hasAccess: true,
    });
  });
});

describe("getTaskTimeline", () => {
  it("mostra as mudanças da tarefa, da mais recente para a mais antiga, com autor e nomes", async () => {
    const w = await world();
    const { location } = await createAndGetRedirect(fields(w));
    expect(location).not.toBeNull();
    const task = await db.task.findFirstOrThrow();
    await updateTaskAction(
      IDLE,
      form({
        ...fields(w),
        taskId: task.id,
        version: 1,
        title: "Trocar disjuntor 3",
        description: "Outra",
      }),
    );
    await assignTaskAction(
      IDLE,
      form({ taskId: task.id, version: 2, assigneeId: w.viewer.id }),
    );
    const doing = await statusNamed(w.project.id, "Em andamento");
    await changeTaskStatusAction(
      IDLE,
      form({ taskId: task.id, version: 3, statusId: doing.id }),
    );
    await addCollaboratorAction(
      IDLE,
      form({ taskId: task.id, userId: w.guest.id }),
    );
    const timeline = await getTaskTimeline(asActor(w.viewer), task.id);
    expect(timeline.map((entry) => entry.summary)).toEqual([
      ["Colaborador adicionado: Caio Convidado"],
      ["Status: A fazer → Em andamento"],
      ["Responsável: ninguém → Vera Leitora"],
      ["Título: Trocar disjuntor → Trocar disjuntor 3", "Descrição alterada"],
      ["Tarefa criada"],
    ]);
    expect(timeline.every((entry) => entry.actor === "Edu Editor")).toBe(true);
    await expect(
      getTaskTimeline(asActor(w.outsider), task.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("getTaskFormContext", () => {
  it("principal: listas ativas e pessoas; quem só vê é recusado; projeto arquivado avisa", async () => {
    const w = await world();
    const context = await getTaskFormContext(
      asActor(w.editor),
      w.project.id,
      null,
    );
    expect(context).toMatchObject({
      project: { id: w.project.id, name: "Subestação Norte" },
      lists: [{ id: w.list.id, name: "Geral" }],
      parent: null,
      blockedReason: null,
    });
    expect(context.members.map((m) => m.name)).toContain("Caio Convidado");
    expect(
      await getTaskFormContext(asActor(w.viewer), w.project.id, null),
    ).toMatchObject({ blockedReason: "forbidden", members: [] });
    expect(
      (await getTaskFormContext(asActor(w.manager), w.archived.id, null))
        .blockedReason,
    ).toBe("archived");
    await expect(
      getTaskFormContext(asActor(w.outsider), w.project.id, null),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("subtarefa: principal sem listas; último nível, principal arquivada e de outro projeto", async () => {
    const w = await world();
    const root = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      title: "Principal",
    });
    const child = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: root.id,
    });
    const grandchild = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: child.id,
    });
    const archived = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      archived: true,
    });
    const context = (number: number) =>
      getTaskFormContext(asActor(w.editor), w.project.id, number);
    expect(await context(root.number)).toMatchObject({
      lists: [],
      parent: { number: root.number, title: "Principal" },
      blockedReason: null,
    });
    expect(await context(grandchild.number)).toMatchObject({
      blockedReason: "lastLevel",
      members: [],
    });
    expect((await context(archived.number)).blockedReason).toBe("archived");
    expect(
      (await getTaskFormContext(asActor(w.guest), w.project.id, root.number))
        .blockedReason,
    ).toBe("forbidden");
    const foreign = await createTask({
      projectId: w.other.id,
      createdById: w.manager.id,
    });
    await expect(context(foreign.number)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
