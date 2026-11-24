import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import { requireUser, type CurrentUser } from "@/server/auth/session";
import type { Actor } from "@/server/authz/policy";
import { db } from "@/server/db";
import { FORBIDDEN_MESSAGE, NOT_FOUND_MESSAGE } from "@/server/errors";
import {
  archiveProjectAction,
  changeProjectManagerAction,
  restoreProjectAction,
  updateProjectAction,
} from "@/server/projects/actions";
import { getProjectOverview, listProjects } from "@/server/projects/queries";
import { shareProjectAction } from "@/server/projects/share-actions";
import {
  addMember,
  createOrganization,
  createProject,
  createSpace,
  createTeam,
  createUser,
  shareWith,
} from "./helpers/fixtures";

const IDLE = { status: "idle" } as const;

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

type TestUser = Awaited<ReturnType<typeof createUser>>;

const asActor = (user: TestUser): Actor => ({
  id: user.id,
  role: user.role,
  status: user.status,
  organizationId: user.organizationId,
});

function actAs(user: TestUser) {
  const current: CurrentUser = {
    ...user,
    organization: { name: "Eletra Teste", timezone: "America/Sao_Paulo" },
  };
  vi.mocked(requireUser).mockResolvedValue(current);
}

/** Projeto com gestor, uma pessoa com Editar, uma equipe com Ver e um integrante sem acesso. */
async function world() {
  const org = await createOrganization();
  const organizationId = org.id;
  const admin = await createUser({ organizationId, role: "ADMIN" });
  const manager = await createUser({
    organizationId,
    role: "MEMBER",
    name: "Gina Gestora",
  });
  const editor = await createUser({ organizationId, role: "MEMBER" });
  const viewer = await createUser({ organizationId, role: "MEMBER" });
  const outsider = await createUser({ organizationId, role: "MEMBER" });
  const space = await createSpace({ organizationId, createdById: admin.id });
  const project = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Subestação Norte",
  });
  const team = await createTeam({ organizationId, createdById: admin.id });
  await addMember({
    organizationId,
    teamId: team.id,
    userId: viewer.id,
    addedById: admin.id,
  });
  const editorShare = await shareWith({
    organizationId,
    projectId: project.id,
    createdById: manager.id,
    userId: editor.id,
    level: "EDIT",
    finance: true,
  });
  const teamShare = await shareWith({
    organizationId,
    projectId: project.id,
    createdById: manager.id,
    teamId: team.id,
    level: "VIEW",
  });
  actAs(manager);
  return {
    organizationId,
    admin,
    manager,
    editor,
    viewer,
    outsider,
    space,
    project,
    editorShare,
    teamShare,
  };
}

const sharesOf = (projectId: string) =>
  db.projectShare.findMany({
    where: { projectId },
    orderBy: { id: "asc" },
    select: {
      id: true,
      userId: true,
      teamId: true,
      level: true,
      finance: true,
      status: true,
      version: true,
    },
  });

const auditOf = (action: string) =>
  db.auditLog.findMany({ where: { action }, orderBy: { createdAt: "asc" } });

const projectRow = (id: string) =>
  db.project.findUniqueOrThrow({ where: { id } });

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("AC-19: arquivar e restaurar", () => {
  it("arquivar e restaurar preservam compartilhamentos, gestor, campos e auditoria", async () => {
    const w = await world();
    const sharesBefore = await sharesOf(w.project.id);
    const before = await projectRow(w.project.id);

    expect(
      await archiveProjectAction({ projectId: w.project.id, version: 1 }),
    ).toMatchObject({ status: "success" });
    const archived = await projectRow(w.project.id);
    expect(archived.archivedAt).toBeInstanceOf(Date);
    expect(archived).toMatchObject({
      archivedById: w.manager.id,
      managerId: w.manager.id,
      name: before.name,
      status: before.status,
      spaceId: before.spaceId,
      version: 2,
    });
    expect(await sharesOf(w.project.id)).toEqual(sharesBefore);
    const [archiveLog] = await auditOf("project.archive");
    expect(archiveLog).toMatchObject({
      actorId: w.manager.id,
      entityType: "project",
      entityId: w.project.id,
      before: { archived: false, managerId: w.manager.id },
      after: { archived: true, managerId: w.manager.id },
    });

    expect(
      await restoreProjectAction({ projectId: w.project.id, version: 2 }),
    ).toMatchObject({ status: "success" });
    const restored = await projectRow(w.project.id);
    expect(restored).toMatchObject({
      archivedAt: null,
      archivedById: null,
      managerId: w.manager.id,
      name: before.name,
      version: 3,
    });
    expect(await sharesOf(w.project.id)).toEqual(sharesBefore);
    const [restoreLog] = await auditOf("project.restore");
    expect(restoreLog).toMatchObject({
      before: { archived: true },
      after: { archived: false },
    });
    expect(await auditOf("project.archive")).toHaveLength(1);
    expect(revalidatePath).toHaveBeenCalledWith("/projetos");
    expect(revalidatePath).toHaveBeenCalledWith(`/projetos/${w.project.id}`);
  });

  it("arquivado sai da lista padrão e aparece em Arquivados, para quem tem acesso", async () => {
    const w = await world();
    await archiveProjectAction({ projectId: w.project.id, version: 1 });
    for (const user of [w.manager, w.editor, w.viewer]) {
      const actor = asActor(user);
      expect(
        (await listProjects(actor, { archived: false })).rows,
      ).toHaveLength(0);
      expect(
        (await listProjects(actor, { archived: true })).rows.map(
          (row) => row.id,
        ),
      ).toEqual([w.project.id]);
    }
    expect(
      (await listProjects(asActor(w.outsider), { archived: true })).rows,
    ).toHaveLength(0);
  });

  it("arquivado é só leitura: editar, trocar gestor e compartilhar falham; ver continua", async () => {
    const w = await world();
    await archiveProjectAction({ projectId: w.project.id, version: 1 });
    const updated = await updateProjectAction(
      IDLE,
      form({
        projectId: w.project.id,
        version: "2",
        name: "Outro nome",
        spaceId: w.space.id,
        priority: "LOW",
        status: "PAUSED",
      }),
    );
    const manager = await changeProjectManagerAction(
      IDLE,
      form({ projectId: w.project.id, version: "2", managerId: w.admin.id }),
    );
    const shared = await shareProjectAction(
      IDLE,
      form({
        projectId: w.project.id,
        targetType: "user",
        targetId: w.outsider.id,
        level: "VIEW",
      }),
    );
    for (const state of [updated, manager, shared])
      expect(state).toMatchObject({
        status: "error",
        message: expect.stringContaining("arquivado"),
      });
    expect(await projectRow(w.project.id)).toMatchObject({
      name: "Subestação Norte",
      managerId: w.manager.id,
      version: 2,
    });

    const overview = await getProjectOverview(asActor(w.viewer), w.project.id);
    expect(overview).toMatchObject({
      archived: { by: "Gina Gestora" },
      canUpdate: false,
    });
  });
});

describe("archiveProjectAction", () => {
  it("entrada inválida", async () => {
    await world();
    expect(await archiveProjectAction({ projectId: "" })).toMatchObject({
      status: "error",
      message: "Revise os campos destacados.",
    });
  });

  it("Editar não arquiva; sem acesso responde como inexistente", async () => {
    const w = await world();
    actAs(w.editor);
    expect(
      await archiveProjectAction({ projectId: w.project.id, version: 1 }),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
    actAs(w.outsider);
    expect(
      await archiveProjectAction({ projectId: w.project.id, version: 1 }),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });
    expect((await projectRow(w.project.id)).archivedAt).toBeNull();
  });

  it("adm da organização arquiva projeto de outra pessoa", async () => {
    const w = await world();
    actAs(w.admin);
    expect(
      await archiveProjectAction({ projectId: w.project.id, version: 1 }),
    ).toMatchObject({ status: "success" });
  });

  it("já arquivado é recusado; versão antiga devolve conflito", async () => {
    const w = await world();
    await archiveProjectAction({ projectId: w.project.id, version: 1 });
    expect(
      await archiveProjectAction({ projectId: w.project.id, version: 2 }),
    ).toMatchObject({
      status: "error",
      message: "Este projeto já está arquivado.",
    });

    const other = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.manager.id,
    });
    await db.project.update({
      where: { id: other.id },
      data: { version: { increment: 1 } },
    });
    expect(
      await archiveProjectAction({ projectId: other.id, version: 1 }),
    ).toMatchObject({ status: "error", conflict: expect.any(Object) });
    expect((await projectRow(other.id)).archivedAt).toBeNull();
  });
});

describe("restoreProjectAction", () => {
  it("entrada inválida", async () => {
    await world();
    expect(await restoreProjectAction({ version: 1 })).toMatchObject({
      status: "error",
      message: "Revise os campos destacados.",
    });
  });

  it("Editar não restaura; sem acesso responde como inexistente", async () => {
    const w = await world();
    await archiveProjectAction({ projectId: w.project.id, version: 1 });
    actAs(w.editor);
    expect(
      await restoreProjectAction({ projectId: w.project.id, version: 2 }),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
    actAs(w.outsider);
    expect(
      await restoreProjectAction({ projectId: w.project.id, version: 2 }),
    ).toMatchObject({ status: "error", message: NOT_FOUND_MESSAGE });
    expect((await projectRow(w.project.id)).archivedAt).not.toBeNull();
  });

  it("projeto não arquivado é recusado", async () => {
    const w = await world();
    expect(
      await restoreProjectAction({ projectId: w.project.id, version: 1 }),
    ).toMatchObject({
      status: "error",
      message: "Este projeto não está arquivado.",
    });
  });
});
