import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import { formatTaskNumber } from "@/lib/tasks";
import { parseTaskListFilters } from "@/lib/validation/tasks";
import { requireUser, type CurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { FORBIDDEN_MESSAGE, NOT_FOUND_MESSAGE } from "@/server/errors";
import {
  addDependencyAction,
  archiveTaskAction,
  changeTaskDueDateAction,
  changeTaskStatusAction,
  removeDependencyAction,
  updateTaskAction,
} from "@/server/tasks/actions";
import { getTaskDetail, listTasks } from "@/server/tasks/queries";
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
const UNAVAILABLE = "Escolha uma tarefa ativa deste projeto.";
const LINKED = "Essas tarefas já estão ligadas.";
const CONFLICT =
  "Este registro foi alterado por outra pessoa enquanto você editava.";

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
    admin,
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

const statusNamed = (projectId: string, name: string) =>
  db.taskStatus.findFirstOrThrow({ where: { projectId, name } });

const versionOf = async (taskId: string) =>
  (await db.task.findUniqueOrThrow({ where: { id: taskId } })).version;

const n = (task: { number: number }) => formatTaskNumber(task.number);

/** `task` aguarda `other` (other → task), salvo `direction: "releases"`. */
function link(
  task: TestTask,
  other: TestTask,
  extra: Record<string, string> = {},
) {
  return addDependencyAction(
    IDLE,
    form({
      taskId: task.id,
      otherTaskId: other.id,
      kind: "BLOCKS",
      direction: "waits",
      effect: "BLOCK_START",
      ...extra,
    }),
  );
}

async function moveTo(task: TestTask, statusName: string) {
  const status = await statusNamed(task.projectId, statusName);
  return changeTaskStatusAction(
    IDLE,
    form({
      taskId: task.id,
      version: await versionOf(task.id),
      statusId: status.id,
    }),
  );
}

/** Muda o status direto no banco (preparação), sem passar pelas regras. */
async function setStatus(task: TestTask, statusName: string) {
  const status = await statusNamed(task.projectId, statusName);
  await db.task.update({
    where: { id: task.id },
    data: { statusId: status.id },
  });
}

const dependencies = () =>
  db.taskDependency.findMany({ orderBy: { createdAt: "asc" } });

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("addDependencyAction (D20, D21)", () => {
  it("cria a dependência nas duas direções, deriva o projeto e audita nas duas tarefas", async () => {
    const w = await world();
    expect(await link(w.b, w.a)).toMatchObject({
      status: "success",
      message: "Dependência adicionada.",
    });
    expect(
      await link(w.b, w.c, { direction: "releases", effect: "BLOCK_FINISH" }),
    ).toMatchObject({ status: "success" });
    const rows = await dependencies();
    expect(rows).toMatchObject([
      {
        predecessorId: w.a.id,
        successorId: w.b.id,
        kind: "BLOCKS",
        effect: "BLOCK_START",
        projectId: w.project.id,
        organizationId: w.organizationId,
        createdById: w.editor.id,
        version: 1,
      },
      { predecessorId: w.b.id, successorId: w.c.id, effect: "BLOCK_FINISH" },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith(
      `/projetos/${w.project.id}`,
      "layout",
    );
    const logs = await db.auditLog.findMany({
      where: { action: "task.dependency.add" },
      orderBy: { createdAt: "asc" },
    });
    expect(logs.slice(0, 2).map((log) => [log.entityId, log.after])).toEqual(
      expect.arrayContaining([
        [
          w.b.id,
          {
            dependencyId: rows[0].id,
            relation: "waits",
            otherNumber: w.a.number,
            effect: "BLOCK_START",
          },
        ],
        [
          w.a.id,
          {
            dependencyId: rows[0].id,
            relation: "releases",
            otherNumber: w.b.number,
            effect: "BLOCK_START",
          },
        ],
      ]),
    );
    // A versão da tarefa não muda (dependência não é campo da tarefa).
    expect(await versionOf(w.b.id)).toBe(1);
    const timeline = await getTaskTimeline(asActor(w.editor), w.a.id);
    expect(timeline.map((entry) => entry.summary).flat()).toContain(
      `Passou a liberar ${n(w.b)} (Impede iniciar)`,
    );
  });

  it("RELATED não tem efeito nem direção e não forma ciclo", async () => {
    const w = await world();
    await link(w.b, w.a);
    await link(w.c, w.b);
    expect(await link(w.a, w.c, { kind: "RELATED", effect: "" })).toMatchObject(
      { status: "success" },
    );
    const related = (await dependencies())[2];
    expect(related).toMatchObject({
      kind: "RELATED",
      effect: null,
      predecessorId: w.c.id,
      successorId: w.a.id,
    });
  });

  it("AC-11: recusa ciclo direto e indireto com o caminho em números", async () => {
    const w = await world();
    await link(w.b, w.a); // A → B
    expect(await link(w.a, w.b)).toMatchObject({
      status: "error",
      message: LINKED,
    });
    await link(w.c, w.b); // B → C
    const state = await link(w.a, w.c); // C → A fecharia A → B → C → A
    expect(state).toMatchObject({
      status: "error",
      message: `Criaria um ciclo: ${n(w.c)} → ${n(w.a)} → ${n(w.b)} → ${n(w.c)}`,
      fieldErrors: { otherTaskId: [expect.any(String)] },
    });
    expect(await dependencies()).toHaveLength(2);
  });

  it("AC-11: recusa ligar a tarefa a uma principal ou subtarefa, em qualquer nível e tipo", async () => {
    const w = await world();
    const sub = await w.task({ parentId: w.a.id });
    const subSub = await w.task({ parentId: sub.id });
    expect(await link(sub, w.a)).toMatchObject({
      status: "error",
      message: `Não é possível ligar uma tarefa à sua principal ou subtarefa: ${n(sub)} é subtarefa de ${n(w.a)}.`,
    });
    expect(await link(w.a, subSub, { direction: "releases" })).toMatchObject({
      status: "error",
      message: `Não é possível ligar uma tarefa à sua principal ou subtarefa: ${n(subSub)} é subtarefa de ${n(w.a)}.`,
    });
    expect(
      await link(subSub, w.a, { kind: "RELATED", effect: "" }),
    ).toMatchObject({ status: "error" });
    // Subtarefas irmãs ou de outra principal podem se ligar.
    const sibling = await w.task({ parentId: w.a.id });
    expect(await link(sibling, sub)).toMatchObject({ status: "success" });
    expect(await dependencies()).toHaveLength(1);
  });

  it("recusa par já ligado nos dois sentidos e em qualquer tipo", async () => {
    const w = await world();
    await link(w.b, w.a);
    for (const extra of [
      {},
      { direction: "releases" },
      { kind: "RELATED", effect: "" },
    ] as Record<string, string>[])
      expect(await link(w.b, w.a, extra)).toMatchObject({
        status: "error",
        message: LINKED,
        fieldErrors: { otherTaskId: [LINKED] },
      });
    expect(await dependencies()).toHaveLength(1);
  });

  it("recusa tarefa de outro projeto, arquivada ou inexistente, e a própria tarefa", async () => {
    const w = await world();
    const foreign = await createTask({
      projectId: w.other.id,
      createdById: w.manager.id,
    });
    const archived = await w.task({ archived: true });
    for (const other of [foreign, archived])
      expect(await link(w.a, other)).toMatchObject({
        status: "error",
        message: UNAVAILABLE,
        fieldErrors: { otherTaskId: [UNAVAILABLE] },
      });
    expect(
      await addDependencyAction(
        IDLE,
        form({
          taskId: w.a.id,
          otherTaskId: "nao-existe",
          kind: "BLOCKS",
          direction: "waits",
          effect: "ALERT",
        }),
      ),
    ).toMatchObject({ status: "error", message: UNAVAILABLE });
    expect(await link(w.a, w.a)).toMatchObject({
      status: "error",
      fieldErrors: { otherTaskId: [expect.any(String)] },
    });
    expect(await dependencies()).toHaveLength(0);
  });

  it("recusa entrada inválida sem gravar", async () => {
    const w = await world();
    const state = await link(w.b, w.a, { effect: "" });
    expect(state).toMatchObject({
      status: "error",
      fieldErrors: { effect: ["Escolha o efeito."] },
      values: { otherTaskId: w.a.id },
    });
    expect(await dependencies()).toHaveLength(0);
  });

  it("limite de 50 dependências por tarefa, contando as duas pontas", async () => {
    const w = await world();
    const others = await Promise.all(
      Array.from({ length: 50 }, () => w.task()),
    );
    await db.taskDependency.createMany({
      data: others.map((other, index) => ({
        organizationId: w.organizationId,
        projectId: w.project.id,
        predecessorId: index % 2 ? w.a.id : other.id,
        successorId: index % 2 ? other.id : w.a.id,
        kind: "BLOCKS" as const,
        effect: "ALERT" as const,
        createdById: w.manager.id,
      })),
    });
    expect(await link(w.a, w.b)).toMatchObject({
      status: "error",
      message: `${n(w.a)} chegou ao limite de 50 dependências.`,
    });
    expect(await link(w.b, w.a)).toMatchObject({
      status: "error",
      message: `${n(w.a)} chegou ao limite de 50 dependências.`,
    });
    expect(await link(w.b, w.c)).toMatchObject({ status: "success" });
  });

  it("dois pedidos cruzados ao mesmo tempo: só um passa", async () => {
    const w = await world();
    const results = await Promise.all([link(w.b, w.a), link(w.a, w.b)]);
    expect(results.map((state) => state.status).sort()).toEqual([
      "error",
      "success",
    ]);
    expect(await dependencies()).toHaveLength(1);
  });

  it("dois pedidos que fechariam ciclo de três ao mesmo tempo: o último é recusado", async () => {
    const w = await world();
    await link(w.b, w.a); // A → B
    const results = await Promise.all([
      link(w.c, w.b), // B → C
      link(w.a, w.c), // C → A
    ]);
    expect(results.map((state) => state.status).sort()).toEqual([
      "error",
      "success",
    ]);
    expect(await dependencies()).toHaveLength(2);
  });

  it("espera quem segura o projeto em FOR SHARE (as ligações se serializam)", async () => {
    const w = await world();
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked = () => {};
    const isLocked = new Promise<void>((resolve) => (locked = resolve));
    // Outra escrita no projeto (criar ligação ou mudar status) em andamento.
    const holder = db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "project" WHERE "id" = ${w.project.id} FOR SHARE`;
      locked();
      await held;
    });
    await isLocked;
    const adding = link(w.b, w.a);
    const first = await Promise.race([
      adding.then(() => "terminou"),
      new Promise((resolve) => setTimeout(() => resolve("esperando"), 500)),
    ]);
    release();
    await holder;
    expect(first).toBe("esperando");
    expect(await adding).toMatchObject({ status: "success" });
  });

  it("sem permissão: quem vê, o convidado responsável e quem não tem acesso", async () => {
    const w = await world();
    await db.task.update({
      where: { id: w.b.id },
      data: { assigneeId: w.guest.id },
    });
    for (const user of [w.viewer, w.guest]) {
      actAs(user);
      expect(await link(w.b, w.a)).toMatchObject({
        status: "error",
        message: FORBIDDEN_MESSAGE,
      });
    }
    actAs(w.outsider);
    expect(await link(w.b, w.a)).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
    expect(await dependencies()).toHaveLength(0);
  });

  it("tarefa arquivada e projeto arquivado são só leitura", async () => {
    const w = await world();
    const archived = await w.task({ archived: true });
    expect(await link(archived, w.a)).toMatchObject({
      status: "error",
      message: TASK_ARCHIVED,
    });
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });
    expect(await link(w.b, w.a)).toMatchObject({
      status: "error",
      message: PROJECT_ARCHIVED,
    });
  });
});

describe("removeDependencyAction", () => {
  async function linked(w: World) {
    await link(w.b, w.a);
    return (await dependencies())[0];
  }

  it("remove pelas duas pontas e audita nas duas tarefas", async () => {
    const w = await world();
    const dep = await linked(w);
    expect(
      await removeDependencyAction(
        IDLE,
        form({ taskId: w.a.id, dependencyId: dep.id, version: dep.version }),
      ),
    ).toMatchObject({ status: "success", message: "Dependência removida." });
    expect(await dependencies()).toHaveLength(0);
    const logs = await db.auditLog.findMany({
      where: { action: "task.dependency.remove" },
    });
    expect(logs.map((log) => [log.entityId, log.before])).toEqual(
      expect.arrayContaining([
        [
          w.b.id,
          {
            dependencyId: dep.id,
            relation: "waits",
            otherNumber: w.a.number,
            effect: "BLOCK_START",
          },
        ],
        [
          w.a.id,
          {
            dependencyId: dep.id,
            relation: "releases",
            otherNumber: w.b.number,
            effect: "BLOCK_START",
          },
        ],
      ]),
    );
  });

  it("a ponta ativa remove a ligação com uma tarefa arquivada", async () => {
    const w = await world();
    const dep = await linked(w);
    await db.task.update({
      where: { id: w.a.id },
      data: { archivedAt: new Date() },
    });
    expect(
      await removeDependencyAction(
        IDLE,
        form({ taskId: w.b.id, dependencyId: dep.id, version: dep.version }),
      ),
    ).toMatchObject({ status: "success" });
  });

  it("recusa versão antiga, dependência já removida e entrada inválida", async () => {
    const w = await world();
    const dep = await linked(w);
    expect(
      await removeDependencyAction(
        IDLE,
        form({ taskId: w.b.id, dependencyId: dep.id, version: 7 }),
      ),
    ).toMatchObject({ status: "error", message: CONFLICT });
    expect(
      await removeDependencyAction(
        IDLE,
        form({ taskId: w.b.id, dependencyId: dep.id }),
      ),
    ).toMatchObject({
      status: "error",
      fieldErrors: { version: expect.any(Array) },
    });
    await db.taskDependency.delete({ where: { id: dep.id } });
    expect(
      await removeDependencyAction(
        IDLE,
        form({ taskId: w.b.id, dependencyId: dep.id, version: 1 }),
      ),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });
  });

  it("sem permissão, sem acesso e com o projeto arquivado nada é removido", async () => {
    const w = await world();
    const dep = await linked(w);
    const remove = () =>
      removeDependencyAction(
        IDLE,
        form({ taskId: w.b.id, dependencyId: dep.id, version: dep.version }),
      );
    actAs(w.viewer);
    expect(await remove()).toMatchObject({ message: FORBIDDEN_MESSAGE });
    actAs(w.outsider);
    expect(await remove()).toMatchObject({ message: NOT_FOUND_MESSAGE });
    actAs(w.editor);
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });
    expect(await remove()).toMatchObject({ message: PROJECT_ARCHIVED });
    expect(await dependencies()).toHaveLength(1);
  });
});

describe("impedimentos na mudança de status (D22)", () => {
  it("BLOCK_START impede iniciar e concluir; cancelar passa", async () => {
    const w = await world();
    await link(w.c, w.a);
    await link(w.c, w.b, { effect: "BLOCK_FINISH" });
    const waiting = `Aguardando ${n(w.a)}.`;
    expect(await moveTo(w.c, "Em andamento")).toMatchObject({
      status: "error",
      message: waiting,
      fieldErrors: { statusId: [waiting] },
    });
    expect(await moveTo(w.c, "Concluído")).toMatchObject({
      status: "error",
      message: `Aguardando ${n(w.a)} e ${n(w.b)}.`,
    });
    expect(await versionOf(w.c.id)).toBe(1);
    expect(await moveTo(w.c, "Cancelado")).toMatchObject({
      status: "success",
    });
    // Reabrir também é iniciar.
    expect(await moveTo(w.c, "Em andamento")).toMatchObject({
      status: "error",
      message: waiting,
    });
  });

  it("BLOCK_FINISH deixa iniciar e mudar dentro da execução, mas não concluir", async () => {
    const w = await world();
    await link(w.c, w.a, { effect: "BLOCK_FINISH" });
    expect(await moveTo(w.c, "Em andamento")).toMatchObject({
      status: "success",
    });
    expect(await moveTo(w.c, "Em revisão")).toMatchObject({
      status: "success",
    });
    expect(await moveTo(w.c, "Concluído")).toMatchObject({
      status: "error",
      message: `Aguardando ${n(w.a)}.`,
    });
  });

  it("ALERT e RELATED não impedem", async () => {
    const w = await world();
    await link(w.c, w.a, { effect: "ALERT" });
    await link(w.c, w.b, { kind: "RELATED", effect: "" });
    expect(await moveTo(w.c, "Concluído")).toMatchObject({
      status: "success",
    });
  });

  it("predecessora concluída, cancelada ou arquivada libera", async () => {
    const w = await world();
    const d = await w.task();
    await link(d, w.a);
    await link(d, w.b);
    await link(d, w.c);
    await setStatus(w.a, "Concluído");
    await setStatus(w.b, "Cancelado");
    expect(await moveTo(d, "Em andamento")).toMatchObject({
      status: "error",
      message: `Aguardando ${n(w.c)}.`,
    });
    expect(
      await archiveTaskAction(
        IDLE,
        form({ taskId: w.c.id, version: await versionOf(w.c.id) }),
      ),
    ).toMatchObject({ status: "success" });
    expect(await moveTo(d, "Em andamento")).toMatchObject({
      status: "success",
    });
    // Predecessora em execução continua segurando.
    await setStatus(w.a, "Em andamento");
    expect(await moveTo(d, "Concluído")).toMatchObject({
      status: "error",
      message: `Aguardando ${n(w.a)}.`,
    });
  });

  it("vale também para o convidado e quem vê, quando responsáveis", async () => {
    const w = await world();
    await link(w.c, w.a);
    for (const user of [w.guest, w.viewer]) {
      await db.task.update({
        where: { id: w.c.id },
        data: { assigneeId: user.id },
      });
      actAs(user);
      expect(await moveTo(w.c, "Em andamento")).toMatchObject({
        status: "error",
        message: `Aguardando ${n(w.a)}.`,
      });
    }
  });
});

describe("impacto de datas (D24)", () => {
  async function edit(
    w: World,
    task: TestTask,
    dueDate: string,
    extra: Record<string, string> = {},
  ) {
    return updateTaskAction(
      IDLE,
      form({
        taskId: task.id,
        version: await versionOf(task.id),
        listId: w.list.id,
        title: task.title,
        description: "",
        type: "ACTIVITY",
        acceptanceCriteria: "",
        priority: "MEDIUM",
        startDate: "",
        dueDate,
        estimate: "",
        ...extra,
      }),
    );
  }

  async function chain(w: World) {
    // B e C aguardam A (BLOCKS); D só se relaciona com A; E aguarda A, mas está arquivada.
    await db.task.updateMany({
      where: { id: { in: [w.b.id, w.c.id] } },
      data: { startDate: new Date("2026-12-10") },
    });
    await db.task.update({
      where: { id: w.c.id },
      data: { startDate: new Date("2026-12-20") },
    });
    await link(w.b, w.a, { effect: "ALERT" });
    await link(w.c, w.a);
    const d = await w.task({ startDate: "2026-12-01" });
    await link(d, w.a, { kind: "RELATED", effect: "" });
    const e = await w.task({ startDate: "2026-12-01" });
    await link(e, w.a);
    await db.task.update({
      where: { id: e.id },
      data: { archivedAt: new Date() },
    });
  }

  it("pede confirmação com as sucessoras afetadas e não grava", async () => {
    const w = await world();
    await chain(w);
    vi.mocked(revalidatePath).mockClear();
    const state = await edit(w, w.a, "2026-12-15");
    expect(state).toEqual({
      status: "needs_confirmation",
      message: `O novo vencimento passa do início de 1 tarefa que aguarda ${n(w.a)}.`,
      affected: [
        { number: w.b.number, title: w.b.title, startDate: "2026-12-10" },
      ],
      values: expect.objectContaining({ dueDate: "2026-12-15" }),
    });
    expect(await versionOf(w.a.id)).toBe(1);
    expect(revalidatePath).not.toHaveBeenCalled();

    const both = await edit(w, w.a, "2026-12-25");
    expect(both).toMatchObject({
      status: "needs_confirmation",
      affected: [
        { number: w.b.number, startDate: "2026-12-10" },
        { number: w.c.number, startDate: "2026-12-20" },
      ],
    });
  });

  it("com confirmImpact grava só a tarefa; as sucessoras não mudam", async () => {
    const w = await world();
    await chain(w);
    expect(
      await edit(w, w.a, "2026-12-25", { confirmImpact: "true" }),
    ).toMatchObject({ status: "success", message: "Tarefa salva." });
    const a = await db.task.findUniqueOrThrow({ where: { id: w.a.id } });
    expect(a.dueDate?.toISOString().slice(0, 10)).toBe("2026-12-25");
    const b = await db.task.findUniqueOrThrow({ where: { id: w.b.id } });
    expect(b.startDate?.toISOString().slice(0, 10)).toBe("2026-12-10");
    expect(b.version).toBe(1);
  });

  it("só o vencimento: pede a mesma confirmação e grava quando confirmada", async () => {
    const w = await world();
    await chain(w);
    vi.mocked(revalidatePath).mockClear();
    const send = async (extra: Record<string, string> = {}) =>
      changeTaskDueDateAction(
        IDLE,
        form({
          taskId: w.a.id,
          version: await versionOf(w.a.id),
          dueDate: "2026-12-15",
          ...extra,
        }),
      );
    expect(await send()).toEqual({
      status: "needs_confirmation",
      message: `O novo vencimento passa do início de 1 tarefa que aguarda ${n(w.a)}.`,
      affected: [
        { number: w.b.number, title: w.b.title, startDate: "2026-12-10" },
      ],
      values: expect.objectContaining({ dueDate: "2026-12-15" }),
    });
    expect(await versionOf(w.a.id)).toBe(1);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(await send({ confirmImpact: "true" })).toMatchObject({
      status: "success",
      message: "Vencimento atualizado.",
    });
    const a = await db.task.findUniqueOrThrow({ where: { id: w.a.id } });
    expect(a.dueDate?.toISOString().slice(0, 10)).toBe("2026-12-15");
  });

  it("sem sucessora afetada, sem vencimento novo ou sem mudar o vencimento não pergunta", async () => {
    const w = await world();
    await chain(w);
    // Vencimento antes do início de todas.
    expect(await edit(w, w.a, "2026-12-10")).toMatchObject({
      status: "success",
    });
    // Mudar outro campo com o vencimento já depois do início não pergunta de novo.
    await db.task.update({
      where: { id: w.a.id },
      data: { dueDate: new Date("2026-12-31") },
    });
    expect(
      await edit(w, w.a, "2026-12-31", { title: "Projeto elétrico revisado" }),
    ).toMatchObject({ status: "success" });
    // Tirar o vencimento não afeta ninguém.
    expect(await edit(w, w.a, "")).toMatchObject({ status: "success" });
  });
});

describe("leitura no detalhe e na lista (D23)", () => {
  const detailOf = (w: World, user: TestUser, task: TestTask) =>
    getTaskDetail(asActor(user), w.project.id, task.number);

  it("o detalhe separa Aguarda, Libera e Relacionadas, com efeito, status e pendência", async () => {
    const w = await world();
    const d = await w.task({ title: "Comissionamento" });
    const e = await w.task({ title: "Ensaio" });
    await link(w.b, w.a);
    await link(w.b, w.c, { direction: "releases", effect: "ALERT" });
    await link(w.b, d, { kind: "RELATED", effect: "" });
    await link(w.b, e, { effect: "BLOCK_FINISH" });
    await setStatus(w.a, "Em andamento");
    await setStatus(e, "Concluído");

    const detail = await detailOf(w, w.editor, w.b);
    expect(detail.can.dependencies).toBe(true);
    expect(
      detail.dependencies.map((dep) => [
        dep.relation,
        dep.task.number,
        dep.effect,
        dep.pending,
      ]),
    ).toEqual([
      ["waits", w.a.number, "BLOCK_START", true],
      ["waits", e.number, "BLOCK_FINISH", false],
      ["releases", w.c.number, "ALERT", false],
      ["related", d.number, null, false],
    ]);
    const first = detail.dependencies[0];
    expect(first).toMatchObject({
      version: 1,
      removable: true,
      task: {
        id: w.a.id,
        title: "Projeto elétrico",
        archived: false,
        status: { name: "Em andamento", category: "IN_PROGRESS" },
      },
    });

    // A outra ponta vê a mesma ligação do seu lado.
    const other = await detailOf(w, w.editor, w.a);
    expect(
      other.dependencies.map((dep) => [dep.relation, dep.task.number]),
    ).toEqual([["releases", w.b.number]]);
  });

  it("predecessora arquivada continua na lista, marcada, e não segura mais", async () => {
    const w = await world();
    await link(w.b, w.a);
    await archiveTaskAction(
      IDLE,
      form({ taskId: w.a.id, version: await versionOf(w.a.id) }),
    );
    const [dep] = (await detailOf(w, w.editor, w.b)).dependencies;
    expect(dep).toMatchObject({
      pending: false,
      removable: true,
      task: { id: w.a.id, archived: true },
    });
  });

  it("opções: ativas do projeto, sem a própria, a família e as já ligadas", async () => {
    const w = await world();
    const sub = await w.task({ parentId: w.a.id, title: "Sub" });
    await w.task({ title: "Antiga", archived: true });
    await createTask({
      projectId: w.other.id,
      createdById: w.manager.id,
      title: "De outro projeto",
    });
    await link(w.a, w.b);

    const detail = await detailOf(w, w.editor, w.a);
    expect(detail.dependencyOptions).toEqual([
      { id: w.c.id, number: w.c.number, title: "Instalação" },
    ]);
    const ofSub = await detailOf(w, w.editor, sub);
    expect(ofSub.dependencyOptions.map((option) => option.number)).toEqual([
      w.b.number,
      w.c.number,
    ]);
  });

  it("quem só vê lê as dependências, sem opções nem remover; arquivada só leitura", async () => {
    const w = await world();
    await link(w.b, w.a);
    const seen = await detailOf(w, w.viewer, w.b);
    expect(seen.can.dependencies).toBe(false);
    expect(seen.dependencyOptions).toEqual([]);
    expect(seen.dependencies).toHaveLength(1);
    expect(seen.dependencies[0].removable).toBe(false);

    await archiveTaskAction(
      IDLE,
      form({ taskId: w.b.id, version: await versionOf(w.b.id) }),
    );
    const archived = await detailOf(w, w.editor, w.b);
    expect(archived.can.dependencies).toBe(false);
    expect(archived.dependencyOptions).toEqual([]);
    // A outra ponta está ativa: dá para desfazer a ligação (como removeDependency aceita).
    expect(archived.dependencies[0].removable).toBe(true);
  });

  it("lista: filtro Aguardando dependência e sinal na linha; ALERT conta, RELATED não", async () => {
    const w = await world();
    const d = await w.task({ title: "Relacionada" });
    const sub = await w.task({ parentId: w.c.id, title: "Sub" });
    await link(w.b, w.a);
    await link(sub, w.a, { effect: "ALERT" });
    await link(d, w.a, { kind: "RELATED", effect: "" });
    const list = (params: Record<string, string>) =>
      listTasks(asActor(w.editor), w.project.id, parseTaskListFilters(params));
    const numbers = (result: Awaited<ReturnType<typeof list>>) =>
      result.groups.flatMap((group) => group.rows.map((row) => row.number));

    const all = await list({});
    const rows = all.groups.flatMap((group) => group.rows);
    const waiting = (task: TestTask) =>
      rows.find((row) => row.id === task.id)?.waiting;
    expect(waiting(w.a)).toBe(false);
    expect(waiting(w.b)).toBe(true);
    expect(waiting(d)).toBe(false);
    expect(rows.find((row) => row.id === w.c.id)?.subtasks[0]).toMatchObject({
      id: sub.id,
      waiting: true,
    });

    // O filtro olha as principais, como os demais.
    expect(numbers(await list({ aguardando: "1" }))).toEqual([w.b.number]);
    await setStatus(w.a, "Concluído");
    expect(numbers(await list({ aguardando: "1" }))).toEqual([]);
    expect(
      (await list({})).groups
        .flatMap((group) => group.rows)
        .find((row) => row.id === w.b.id)?.waiting,
    ).toBe(false);
  });
});
