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
  archiveTaskAction,
  createTaskAction,
  blockTaskAction,
  changeTaskStatusAction,
  restoreTaskAction,
  unblockTaskAction,
  updateTaskAction,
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
  // O convidado é o responsável: está envolvido (decisão 1).
  const task = await createTask({
    projectId: project.id,
    createdById: manager.id,
    title: "Comissionamento",
    assigneeId: guest.id,
  });
  actAs(editor);
  return { manager, editor, viewer, guest, outsider, project, task };
}

type World = Awaited<ReturnType<typeof world>>;

const auditOf = (action: string) =>
  db.auditLog.findMany({ where: { action }, orderBy: { createdAt: "asc" } });

const reload = (id: string) => db.task.findUniqueOrThrow({ where: { id } });

const block = (
  taskId: string,
  version: number,
  extra: Record<string, string> = {},
) =>
  blockTaskAction(
    IDLE,
    form({ taskId, version, reason: "Aguardando peça", ownerId: "", ...extra }),
  );

/** Principal com subtarefa e sub-subtarefa ativas e uma subtarefa arquivada antes. */
async function tree(w: World) {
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
  const before = await createTask({
    projectId: w.project.id,
    createdById: w.manager.id,
    parentId: w.task.id,
  });
  const earlier = new Date("2026-01-02T03:04:05Z");
  await db.task.update({
    where: { id: before.id },
    data: { archivedAt: earlier, archivedById: w.manager.id },
  });
  return { child, grandchild, before, earlier };
}

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("blockTaskAction", () => {
  it("o convidado responsável bloqueia com quem resolve; o status não muda; aparece no detalhe, na lista, nas contagens e na linha do tempo", async () => {
    const w = await world();
    actAs(w.guest);
    expect(
      await block(w.task.id, 1, {
        reason: "  Aguardando peça ",
        ownerId: w.editor.id,
      }),
    ).toMatchObject({ status: "success", message: "Tarefa bloqueada." });
    const saved = await reload(w.task.id);
    expect(saved).toMatchObject({
      blockedReason: "Aguardando peça",
      blockedOwnerId: w.editor.id,
      blockedById: w.guest.id,
      statusId: w.task.statusId,
      version: 2,
    });
    expect(saved.blockedAt).toBeInstanceOf(Date);
    const [audit] = await auditOf("task.block");
    expect(audit).toMatchObject({
      entityId: w.task.id,
      actorId: w.guest.id,
      before: { blockedReason: null, blockedOwnerId: null },
      after: { blockedReason: "Aguardando peça", blockedOwnerId: w.editor.id },
    });
    expect(revalidatePath).toHaveBeenCalledWith(
      `/projetos/${w.project.id}`,
      "layout",
    );

    const viewer = asActor(w.viewer);
    const detail = await getTaskDetail(viewer, w.project.id, w.task.number);
    expect(detail.blocked).toBe(true);
    expect(detail.block).toMatchObject({
      reason: "Aguardando peça",
      owner: { id: w.editor.id, name: "Edu Editor" },
      by: "Caio Convidado",
    });
    expect(detail.block?.at).toBeInstanceOf(Date);
    // Expor o mínimo: quem só vê recebe id e nome de quem resolve, sem matrícula.
    expect(detail.block?.owner).toEqual({
      id: w.editor.id,
      name: "Edu Editor",
    });
    const list = await listTasks(
      viewer,
      w.project.id,
      parseTaskListFilters({ bloqueadas: "1" }),
    );
    expect(list.groups.flatMap((g) => g.rows.map((r) => r.id))).toEqual([
      w.task.id,
    ]);
    expect((await projectTaskSummary(viewer, w.project.id)).blocked).toBe(1);
    const timeline = await getTaskTimeline(viewer, w.task.id);
    expect(timeline[0].summary).toEqual([
      "Bloqueada: Aguardando peça",
      "Quem resolve: Edu Editor",
    ]);
  });

  it("já bloqueada, quem resolve sem acesso, versão velha e entrada inválida são recusados", async () => {
    const w = await world();
    const noOwner = await block(w.task.id, 1, { ownerId: w.outsider.id });
    expect(noOwner.status === "error" && noOwner.fieldErrors?.ownerId).toEqual([
      NO_ACCESS,
    ]);
    const invalid = await block(w.task.id, 1, { reason: " " });
    expect(invalid.status === "error" && invalid.fieldErrors?.reason).toEqual([
      "Informe o motivo do bloqueio.",
    ]);
    expect(await block(w.task.id, 1)).toMatchObject({ status: "success" });
    expect(await block(w.task.id, 1)).toMatchObject({ message: CONFLICT });
    expect(await block(w.task.id, 2)).toMatchObject({
      status: "error",
      message: "Esta tarefa já está bloqueada.",
    });
    expect(await auditOf("task.block")).toHaveLength(1);
  });

  it("Ver não envolvido é recusado e sem acesso responde como inexistente", async () => {
    const w = await world();
    actAs(w.viewer);
    expect(await block(w.task.id, 1)).toMatchObject({
      message: FORBIDDEN_MESSAGE,
    });
    actAs(w.outsider);
    expect(await block(w.task.id, 1)).toMatchObject({
      message: NOT_FOUND_MESSAGE,
    });
    expect((await reload(w.task.id)).blockedAt).toBeNull();
  });
});

describe("unblockTaskAction", () => {
  it("desbloqueia com observação, limpa os campos, mantém o status e registra a resolução", async () => {
    const w = await world();
    await block(w.task.id, 1, { ownerId: w.editor.id });
    expect(
      await unblockTaskAction(
        IDLE,
        form({ taskId: w.task.id, version: 2, note: " Peça chegou " }),
      ),
    ).toMatchObject({ status: "success", message: "Tarefa desbloqueada." });
    expect(await reload(w.task.id)).toMatchObject({
      blockedReason: null,
      blockedOwnerId: null,
      blockedAt: null,
      blockedById: null,
      statusId: w.task.statusId,
      version: 3,
    });
    const [audit] = await auditOf("task.unblock");
    expect(audit).toMatchObject({
      actorId: w.editor.id,
      before: { blockedReason: "Aguardando peça", blockedOwnerId: w.editor.id },
      after: {
        blockedReason: null,
        blockedOwnerId: null,
        note: "Peça chegou",
      },
    });
    const timeline = await getTaskTimeline(asActor(w.editor), w.task.id);
    expect(timeline[0].summary).toEqual([
      "Desbloqueada",
      "Observação: Peça chegou",
    ]);
  });

  it("não bloqueada, Ver não envolvido e observação longa são recusados", async () => {
    const w = await world();
    const unblock = (note = "") =>
      unblockTaskAction(IDLE, form({ taskId: w.task.id, version: 1, note }));
    expect(await unblock()).toMatchObject({
      status: "error",
      message: "Esta tarefa não está bloqueada.",
    });
    const invalid = await unblock("a".repeat(501));
    expect(invalid.status === "error" && invalid.fieldErrors?.note).toEqual([
      "A observação deve ter no máximo 500 caracteres.",
    ]);
    actAs(w.viewer);
    expect(await unblock()).toMatchObject({ message: FORBIDDEN_MESSAGE });
  });
});

describe("archiveTaskAction", () => {
  it("arquiva a principal e os descendentes ativos no mesmo instante; o que já estava arquivado não muda (D15)", async () => {
    const w = await world();
    const { child, grandchild, before, earlier } = await tree(w);
    expect(
      await archiveTaskAction(IDLE, form({ taskId: w.task.id, version: 1 })),
    ).toMatchObject({ status: "success", message: "Tarefa arquivada." });
    const root = await reload(w.task.id);
    expect(root.archivedAt).toBeInstanceOf(Date);
    expect(root).toMatchObject({ archivedById: w.editor.id, version: 2 });
    for (const id of [child.id, grandchild.id])
      expect(await reload(id)).toMatchObject({
        archivedAt: root.archivedAt,
        archivedById: w.editor.id,
      });
    expect((await reload(before.id)).archivedAt).toEqual(earlier);

    const audits = await auditOf("task.archive");
    expect(audits.map((a) => a.entityId).sort()).toEqual(
      [w.task.id, child.id, grandchild.id].sort(),
    );
    expect(audits.find((a) => a.entityId === w.task.id)).toMatchObject({
      before: { archived: false },
      after: { archived: true, subtasks: 2 },
    });
    expect(audits.find((a) => a.entityId === child.id)).toMatchObject({
      after: { archived: true, withTaskNumber: w.task.number },
    });
    const timeline = await getTaskTimeline(asActor(w.editor), child.id);
    expect(timeline[0].summary).toEqual([
      `Arquivada junto com T-${w.task.number}`,
    ]);
    const list = await listTasks(
      asActor(w.editor),
      w.project.id,
      parseTaskListFilters({}),
    );
    expect(list.total).toBe(0);
    const archivedList = await listTasks(
      asActor(w.editor),
      w.project.id,
      parseTaskListFilters({ arquivadas: "1" }),
    );
    expect(archivedList.groups.flatMap((g) => g.rows.map((r) => r.id))).toEqual(
      [w.task.id],
    );
  });

  it("convidado envolvido e Ver não arquivam; sem acesso é inexistente; versão velha e inválida são recusadas", async () => {
    const w = await world();
    const archive = (version: number | string = 1) =>
      archiveTaskAction(IDLE, form({ taskId: w.task.id, version }));
    for (const user of [w.guest, w.viewer]) {
      actAs(user);
      expect(await archive()).toMatchObject({ message: FORBIDDEN_MESSAGE });
    }
    actAs(w.outsider);
    expect(await archive()).toMatchObject({ message: NOT_FOUND_MESSAGE });
    actAs(w.editor);
    const invalid = await archive("x");
    expect(
      invalid.status === "error" && invalid.fieldErrors?.version,
    ).toBeTruthy();
    await block(w.task.id, 1);
    expect(await archive(1)).toMatchObject({ message: CONFLICT });
    expect(await archive(2)).toMatchObject({ status: "success" });
    expect(await archive(3)).toMatchObject({ message: TASK_ARCHIVED });
  });
});

describe("restoreTaskAction", () => {
  it("restaura a principal e só os descendentes arquivados no mesmo instante", async () => {
    const w = await world();
    const { child, grandchild, before, earlier } = await tree(w);
    await archiveTaskAction(IDLE, form({ taskId: w.task.id, version: 1 }));
    expect(
      await restoreTaskAction(IDLE, form({ taskId: w.task.id, version: 2 })),
    ).toMatchObject({ status: "success", message: "Tarefa restaurada." });
    for (const id of [w.task.id, child.id, grandchild.id])
      expect(await reload(id)).toMatchObject({
        archivedAt: null,
        archivedById: null,
      });
    expect((await reload(before.id)).archivedAt).toEqual(earlier);
    const audits = await auditOf("task.restore");
    expect(audits.map((a) => a.entityId).sort()).toEqual(
      [w.task.id, child.id, grandchild.id].sort(),
    );
    expect(audits.find((a) => a.entityId === w.task.id)).toMatchObject({
      before: { archived: true },
      after: { archived: false, subtasks: 2 },
    });
    const timeline = await getTaskTimeline(asActor(w.editor), w.task.id);
    expect(timeline[0].summary).toEqual(["Tarefa restaurada"]);
  });

  it("subtarefa com principal arquivada, tarefa não arquivada e lista arquivada são recusadas com explicação", async () => {
    const w = await world();
    const { child } = await tree(w);
    await archiveTaskAction(IDLE, form({ taskId: w.task.id, version: 1 }));
    expect(
      await restoreTaskAction(IDLE, form({ taskId: child.id, version: 2 })),
    ).toMatchObject({
      status: "error",
      message: `Restaure antes a tarefa principal T-${w.task.number}.`,
    });
    const active = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    expect(
      await restoreTaskAction(IDLE, form({ taskId: active.id, version: 1 })),
    ).toMatchObject({
      status: "error",
      message: "Esta tarefa não está arquivada.",
    });
    await db.taskList.update({
      where: { id: w.task.listId! },
      data: { archivedAt: new Date(), archivedById: w.manager.id },
    });
    expect(
      await restoreTaskAction(IDLE, form({ taskId: w.task.id, version: 2 })),
    ).toMatchObject({
      status: "error",
      message: "A lista desta tarefa está arquivada. Restaure a lista antes.",
    });
    expect((await reload(w.task.id)).archivedAt).not.toBeNull();
  });

  it("Ver e convidado não restauram; versão velha dá conflito; entrada inválida", async () => {
    const w = await world();
    await archiveTaskAction(IDLE, form({ taskId: w.task.id, version: 1 }));
    const restore = (version: number | string) =>
      restoreTaskAction(IDLE, form({ taskId: w.task.id, version }));
    for (const user of [w.guest, w.viewer]) {
      actAs(user);
      expect(await restore(2)).toMatchObject({ message: FORBIDDEN_MESSAGE });
    }
    actAs(w.outsider);
    expect(await restore(2)).toMatchObject({ message: NOT_FOUND_MESSAGE });
    actAs(w.editor);
    expect(await restore(1)).toMatchObject({ message: CONFLICT });
    const invalid = await restore("x");
    expect(
      invalid.status === "error" && invalid.fieldErrors?.version,
    ).toBeTruthy();
  });
});

describe("só leitura", () => {
  it("tarefa arquivada recusa edição, status, bloqueio e checklist, mas continua visível e restaurável", async () => {
    const w = await world();
    await archiveTaskAction(IDLE, form({ taskId: w.task.id, version: 1 }));
    const done = await db.taskStatus.findFirstOrThrow({
      where: { projectId: w.project.id, category: "DONE" },
    });
    const results = [
      await updateTaskAction(
        IDLE,
        form({
          taskId: w.task.id,
          version: 2,
          title: "Outro",
          type: "ACTIVITY",
          priority: "MEDIUM",
          listId: w.task.listId!,
        }),
      ),
      await changeTaskStatusAction(
        IDLE,
        form({ taskId: w.task.id, version: 2, statusId: done.id }),
      ),
      await block(w.task.id, 2),
      await addChecklistItemAction(
        IDLE,
        form({ taskId: w.task.id, text: "Item" }),
      ),
    ];
    for (const result of results)
      expect(result).toMatchObject({ message: TASK_ARCHIVED });
    const detail = await getTaskDetail(
      asActor(w.editor),
      w.project.id,
      w.task.number,
    );
    expect(detail.archived?.by).toBe("Edu Editor");
    expect(detail.can).toMatchObject({
      update: false,
      progress: false,
      checklist: false,
      archive: false,
      restore: true,
    });
  });

  it("projeto arquivado recusa tudo menos ver", async () => {
    const w = await world();
    await db.task.update({
      where: { id: w.task.id },
      data: { archivedAt: new Date(), archivedById: w.manager.id },
    });
    const other = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
    });
    await db.project.update({
      where: { id: w.project.id },
      data: { archivedAt: new Date() },
    });
    const results = [
      await block(other.id, 1),
      await archiveTaskAction(IDLE, form({ taskId: other.id, version: 1 })),
      await restoreTaskAction(IDLE, form({ taskId: w.task.id, version: 1 })),
    ];
    for (const result of results)
      expect(result).toMatchObject({ message: PROJECT_ARCHIVED });
    const detail = await getTaskDetail(
      asActor(w.viewer),
      w.project.id,
      other.number,
    );
    expect(detail.can).toMatchObject({
      update: false,
      progress: false,
      archive: false,
      restore: false,
    });
  });
});

describe("lacunas apontadas na revisão da Etapa 7", () => {
  it("desbloquear: convidado envolvido pode; sem acesso é inexistente; versão velha dá conflito; arquivada é só leitura", async () => {
    const w = await world();
    await block(w.task.id, 1);
    const unblock = (version: number) =>
      unblockTaskAction(IDLE, form({ taskId: w.task.id, version, note: "" }));
    actAs(w.outsider);
    expect(await unblock(2)).toMatchObject({ message: NOT_FOUND_MESSAGE });
    actAs(w.guest);
    expect(await unblock(1)).toMatchObject({ message: CONFLICT });
    expect(await unblock(2)).toMatchObject({ status: "success" });
    actAs(w.editor);
    await block(w.task.id, 3);
    await archiveTaskAction(IDLE, form({ taskId: w.task.id, version: 4 }));
    expect(await unblock(5)).toMatchObject({ message: TASK_ARCHIVED });
  });

  it("arquivar uma subtarefa leva a sub-subtarefa junto; restaurá-la com a principal ativa traz as duas de volta", async () => {
    const w = await world();
    const { child, grandchild } = await tree(w);
    expect(
      await archiveTaskAction(IDLE, form({ taskId: child.id, version: 1 })),
    ).toMatchObject({ status: "success" });
    expect((await reload(w.task.id)).archivedAt).toBeNull();
    const archived = await reload(child.id);
    expect((await reload(grandchild.id)).archivedAt).toEqual(
      archived.archivedAt,
    );
    expect(
      await restoreTaskAction(IDLE, form({ taskId: child.id, version: 2 })),
    ).toMatchObject({ status: "success" });
    for (const id of [child.id, grandchild.id])
      expect((await reload(id)).archivedAt).toBeNull();
  });
});

/** Invariante de D15: nenhuma tarefa ativa sob uma principal arquivada. */
async function activeUnderArchived(projectId: string) {
  return db.task.count({
    where: {
      projectId,
      archivedAt: null,
      parent: { archivedAt: { not: null } },
    },
  });
}

describe("concorrência do arquivamento (D15)", () => {
  it("criar subtarefa e sub-subtarefa enquanto a principal é arquivada não deixa tarefa ativa sob arquivada", async () => {
    const w = await world();
    const child = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: w.task.id,
    });
    const create = (parentNumber: number, title: string) =>
      createTaskAction(
        IDLE,
        form({
          projectId: w.project.id,
          listId: "",
          parentNumber,
          title,
          type: "ACTIVITY",
          priority: "MEDIUM",
        }),
      ).catch(() => null);
    await Promise.all([
      archiveTaskAction(IDLE, form({ taskId: w.task.id, version: 1 })),
      create(w.task.number, "Nova subtarefa"),
      create(child.number, "Nova sub-subtarefa"),
    ]);
    expect(await activeUnderArchived(w.project.id)).toBe(0);
  });

  it("restaurar a subtarefa enquanto a principal é arquivada não deixa tarefa ativa sob arquivada", async () => {
    const w = await world();
    const child = await createTask({
      projectId: w.project.id,
      createdById: w.manager.id,
      parentId: w.task.id,
    });
    await archiveTaskAction(IDLE, form({ taskId: child.id, version: 1 }));
    await Promise.all([
      archiveTaskAction(IDLE, form({ taskId: w.task.id, version: 1 })),
      restoreTaskAction(IDLE, form({ taskId: child.id, version: 2 })),
    ]);
    expect(await activeUnderArchived(w.project.id)).toBe(0);
  });

  it("arquivar a principal e a subtarefa ao mesmo tempo não cai no erro genérico (deadlock)", async () => {
    const w = await world();
    const { child } = await tree(w);
    const results = await Promise.all([
      archiveTaskAction(IDLE, form({ taskId: w.task.id, version: 1 })),
      archiveTaskAction(IDLE, form({ taskId: child.id, version: 1 })),
    ]);
    for (const result of results)
      expect(result).not.toMatchObject({
        message: "Não foi possível concluir a operação. Tente novamente.",
      });
    expect(await activeUnderArchived(w.project.id)).toBe(0);
  });
});
