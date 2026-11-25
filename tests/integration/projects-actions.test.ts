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
import {
  DomainError,
  FORBIDDEN_MESSAGE,
  NOT_FOUND_MESSAGE,
} from "@/server/errors";
import {
  changeProjectManagerAction,
  createProjectAction,
  updateProjectAction,
} from "@/server/projects/actions";
import { getProjectOverview, listProjects } from "@/server/projects/queries";
import type { Role } from "@/lib/roles";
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

async function makeFolder(
  space: { id: string; organizationId: string },
  createdById: string,
  name = "Fase 1",
) {
  return db.projectFolder.create({
    data: {
      organizationId: space.organizationId,
      spaceId: space.id,
      name,
      nameKey: name.toLowerCase(),
      createdById,
    },
  });
}

/** Organização com master, adm, dois integrantes e um convidado, um espaço com pasta e um espaço arquivado. */
async function world() {
  const org = await createOrganization();
  const organizationId = org.id;
  const make = (role: Role, name: string) =>
    createUser({ organizationId, role, name });
  const master = await make("MASTER", "Mestre");
  const admin = await make("ADMIN", "Ada Adm");
  const member = await make("MEMBER", "Bia Integrante");
  const other = await make("MEMBER", "Caio Integrante");
  const guest = await make("GUEST", "Gil Convidado");
  const space = await createSpace({
    organizationId,
    createdById: admin.id,
    name: "Obras",
  });
  const folder = await makeFolder(space, admin.id);
  const archivedSpace = await createSpace({
    organizationId,
    createdById: admin.id,
    name: "Antigo",
    archived: true,
  });
  actAs(member);
  return {
    organizationId,
    master,
    admin,
    member,
    other,
    guest,
    space,
    folder,
    archivedSpace,
  };
}

const projectFields = (
  spaceId: string,
  extra: Record<string, string> = {},
) => ({
  name: "Subestação Norte",
  description: "Ampliação",
  objective: "",
  scope: "",
  spaceId,
  folderId: "",
  plannedStart: "2026-01-05",
  plannedEnd: "2026-06-30",
  priority: "HIGH",
  status: "PLANNED",
  ...extra,
});

/** Executa a action de criação e devolve o destino do redirect (lançado pelo Next fora do try). */
async function createAndGetRedirect(values: Record<string, string>) {
  try {
    const state = await createProjectAction(IDLE, form(values));
    return { state, location: null };
  } catch (error) {
    const digest = String((error as { digest?: unknown }).digest ?? "");
    if (!digest.startsWith("NEXT_REDIRECT")) throw error;
    return { state: null, location: digest.split(";")[2] };
  }
}

const auditOf = (action: string) =>
  db.auditLog.findMany({ where: { action }, orderBy: { createdAt: "asc" } });

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("createProjectAction", () => {
  it("integrante cria o projeto, vira gestor, audita e é redirecionado", async () => {
    const { organizationId, member, space, folder } = await world();
    const { state, location } = await createAndGetRedirect(
      projectFields(space.id, { folderId: folder.id }),
    );
    expect(state).toBeNull();
    const project = await db.project.findFirstOrThrow();
    expect(location).toBe(`/projetos/${project.id}`);
    expect(project).toMatchObject({
      organizationId,
      spaceId: space.id,
      folderId: folder.id,
      name: "Subestação Norte",
      description: "Ampliação",
      objective: null,
      managerId: member.id,
      createdById: member.id,
      priority: "HIGH",
      status: "PLANNED",
      version: 1,
    });
    expect(project.plannedStart?.toISOString()).toBe(
      "2026-01-05T00:00:00.000Z",
    );
    const [log] = await auditOf("project.create");
    expect(log).toMatchObject({
      actorId: member.id,
      entityType: "project",
      entityId: project.id,
      after: {
        name: "Subestação Norte",
        managerId: member.id,
        plannedStart: "2026-01-05",
        plannedEnd: "2026-06-30",
        folderId: folder.id,
        archived: false,
      },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/projetos");
  });

  it("criar projeto cria os 5 status padrão e a lista Geral na mesma transação (D18)", async () => {
    const w = await world();
    const { location } = await createAndGetRedirect(projectFields(w.space.id));
    const projectId = String(location).split("/").pop() ?? "";
    const statuses = await db.taskStatus.findMany({
      where: { projectId },
      orderBy: { position: "asc" },
    });
    expect(statuses.map((s) => [s.name, s.nameKey, s.category])).toEqual([
      ["A fazer", "a fazer", "NOT_STARTED"],
      ["Em andamento", "em andamento", "IN_PROGRESS"],
      ["Em revisão", "em revisão", "IN_PROGRESS"],
      ["Concluído", "concluído", "DONE"],
      ["Cancelado", "cancelado", "CANCELED"],
    ]);
    const lists = await db.taskList.findMany({ where: { projectId } });
    expect(lists).toMatchObject([
      { name: "Geral", position: 0, createdById: w.member.id },
    ]);
  });

  it("convidado não cria", async () => {
    const { guest, space } = await world();
    actAs(guest);
    const { state } = await createAndGetRedirect(projectFields(space.id));
    expect(state).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    expect(await db.project.count()).toBe(0);
  });

  it("espaço arquivado recusa projeto novo", async () => {
    const { archivedSpace } = await world();
    const { state } = await createAndGetRedirect(
      projectFields(archivedSpace.id),
    );
    expect(state).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    expect(await db.project.count()).toBe(0);
  });

  it("pasta de outro espaço vira erro no campo folderId", async () => {
    const { admin, space, archivedSpace } = await world();
    const otherFolder = await makeFolder(
      { id: archivedSpace.id, organizationId: archivedSpace.organizationId },
      admin.id,
      "Outra",
    );
    const { state } = await createAndGetRedirect(
      projectFields(space.id, { folderId: otherFolder.id }),
    );
    expect(state?.status).toBe("error");
    if (state?.status !== "error") return;
    expect(state.fieldErrors?.folderId?.[0]).toMatch(/pasta/i);
    expect(await db.project.count()).toBe(0);
  });

  it("entrada inválida (datas invertidas, sem nome) devolve erros por campo", async () => {
    const { space } = await world();
    const { state } = await createAndGetRedirect(
      projectFields(space.id, {
        name: "",
        plannedStart: "2026-05-01",
        plannedEnd: "2026-04-01",
      }),
    );
    expect(state?.status).toBe("error");
    if (state?.status !== "error") return;
    expect(state.fieldErrors?.plannedEnd).toEqual([
      "O término previsto não pode ser anterior ao início.",
    ]);
    expect(state.fieldErrors?.name).toBeTruthy();
    expect(state.values?.plannedStart).toBe("2026-05-01");
    expect(await db.project.count()).toBe(0);
  });

  it("espaço de outra organização responde como inexistente", async () => {
    const other = await createOrganization("Outra");
    const outsider = await createUser({
      organizationId: other.id,
      role: "ADMIN",
    });
    const foreign = await createSpace({
      organizationId: other.id,
      createdById: outsider.id,
    });
    await world();
    const { state } = await createAndGetRedirect(projectFields(foreign.id));
    expect(state).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
    expect(await db.project.count()).toBe(0);
  });
});

/** Projeto do adm no espaço Obras, com a versão atual. */
async function adminProject(w: Awaited<ReturnType<typeof world>>) {
  return createProject({
    organizationId: w.organizationId,
    spaceId: w.space.id,
    managerId: w.admin.id,
    name: "Linha Sul",
  });
}

describe("updateProjectAction", () => {
  it("quem tem Editar altera os dados e a auditoria guarda antes e depois", async () => {
    const w = await world();
    const project = await adminProject(w);
    await shareWith({
      organizationId: w.organizationId,
      projectId: project.id,
      createdById: w.admin.id,
      userId: w.member.id,
      level: "EDIT",
    });
    const state = await updateProjectAction(
      IDLE,
      form({
        ...projectFields(w.space.id, {
          folderId: w.folder.id,
          name: "Linha Sul 2",
          status: "IN_PROGRESS",
        }),
        projectId: project.id,
        version: "1",
      }),
    );
    expect(state).toMatchObject({ status: "success" });
    const updated = await db.project.findUniqueOrThrow({
      where: { id: project.id },
    });
    expect(updated).toMatchObject({
      name: "Linha Sul 2",
      status: "IN_PROGRESS",
      folderId: w.folder.id,
      managerId: w.admin.id,
      version: 2,
    });
    const [log] = await auditOf("project.update");
    expect(log).toMatchObject({
      actorId: w.member.id,
      before: { name: "Linha Sul", status: "PLANNED", folderId: null },
      after: {
        name: "Linha Sul 2",
        status: "IN_PROGRESS",
        folderId: w.folder.id,
      },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/projetos");
    expect(revalidatePath).toHaveBeenCalledWith(`/projetos/${project.id}`);
  });

  it.each(["VIEW", "COMMENT"] as const)("nível %s não edita", async (level) => {
    const w = await world();
    const project = await adminProject(w);
    await shareWith({
      organizationId: w.organizationId,
      projectId: project.id,
      createdById: w.admin.id,
      userId: w.member.id,
      level,
    });
    const state = await updateProjectAction(
      IDLE,
      form({
        ...projectFields(w.space.id, { name: "Outro nome" }),
        projectId: project.id,
        version: "1",
      }),
    );
    expect(state).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
    expect(
      (await db.project.findUniqueOrThrow({ where: { id: project.id } })).name,
    ).toBe("Linha Sul");
  });

  it("sem acesso responde como inexistente, sem revelar o projeto", async () => {
    const w = await world();
    const project = await adminProject(w);
    const state = await updateProjectAction(
      IDLE,
      form({
        ...projectFields(w.space.id),
        projectId: project.id,
        version: "1",
      }),
    );
    expect(state).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
  });

  it("projeto arquivado não se edita", async () => {
    const w = await world();
    const project = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.member.id,
      archived: true,
    });
    const state = await updateProjectAction(
      IDLE,
      form({
        ...projectFields(w.space.id),
        projectId: project.id,
        version: "1",
      }),
    );
    expect(state).toMatchObject({
      status: "error",
      message: "Este projeto está arquivado. Restaure-o para editar.",
    });
  });

  it("entrada inválida, pasta de outro espaço, espaço arquivado e conflito de versão", async () => {
    const w = await world();
    const project = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.member.id,
    });
    const base = { projectId: project.id, version: "1" };

    const invalid = await updateProjectAction(
      IDLE,
      form({ ...projectFields(w.space.id), projectId: project.id }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.version,
    ).toBeTruthy();

    const otherFolder = await makeFolder(
      { id: w.archivedSpace.id, organizationId: w.organizationId },
      w.admin.id,
      "Outra",
    );
    const wrongFolder = await updateProjectAction(
      IDLE,
      form({
        ...projectFields(w.space.id, { folderId: otherFolder.id }),
        ...base,
      }),
    );
    expect(
      wrongFolder.status === "error" && wrongFolder.fieldErrors?.folderId,
    ).toBeTruthy();

    const archivedSpace = await updateProjectAction(
      IDLE,
      form({ ...projectFields(w.archivedSpace.id), ...base }),
    );
    expect(
      archivedSpace.status === "error" && archivedSpace.fieldErrors?.spaceId,
    ).toBeTruthy();

    expect(
      await updateProjectAction(
        IDLE,
        form({ ...projectFields(w.space.id, { name: "Versão 2" }), ...base }),
      ),
    ).toMatchObject({ status: "success" });
    actAs(w.admin);
    const conflict = await updateProjectAction(
      IDLE,
      form({ ...projectFields(w.space.id, { name: "Versão 3" }), ...base }),
    );
    expect(conflict.status === "error" && conflict.conflict?.by).toBe(
      "Bia Integrante",
    );
    expect(
      (await db.project.findUniqueOrThrow({ where: { id: project.id } })).name,
    ).toBe("Versão 2");
  });

  it("mantém o espaço arquivado atual quando ele não muda (D7)", async () => {
    const w = await world();
    const project = await createProject({
      organizationId: w.organizationId,
      spaceId: w.archivedSpace.id,
      managerId: w.member.id,
    });
    const state = await updateProjectAction(
      IDLE,
      form({
        ...projectFields(w.archivedSpace.id, { name: "Renomeado" }),
        projectId: project.id,
        version: "1",
      }),
    );
    expect(state).toMatchObject({ status: "success" });
  });
});

describe("changeProjectManagerAction", () => {
  it("quem administra troca o gestor; o anterior ganha Administrar com Financeiro (D3)", async () => {
    const w = await world();
    const project = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.member.id,
    });
    const state = await changeProjectManagerAction(
      IDLE,
      form({ projectId: project.id, version: "1", managerId: w.other.id }),
    );
    expect(state).toMatchObject({ status: "success" });
    expect(
      await db.project.findUniqueOrThrow({ where: { id: project.id } }),
    ).toMatchObject({ managerId: w.other.id, version: 2 });

    const share = await db.projectShare.findFirstOrThrow({
      where: { projectId: project.id, userId: w.member.id },
    });
    expect(share).toMatchObject({
      level: "ADMIN",
      finance: true,
      status: "ACTIVE",
      createdById: w.member.id,
    });
    const [change] = await auditOf("project.changeManager");
    expect(change).toMatchObject({
      entityId: project.id,
      before: { managerId: w.member.id },
      after: { managerId: w.other.id },
    });
    const [shareLog] = await auditOf("projectShare.create");
    expect(shareLog).toMatchObject({
      entityType: "projectShare",
      entityId: share.id,
      after: {
        userId: w.member.id,
        level: "ADMIN",
        finance: true,
        reason: "previousManager",
      },
    });
    const access = await getProjectOverview(asActor(w.member), project.id);
    expect(access.permission).toEqual({ level: "ADMIN", finance: true });
  });

  it("eleva o compartilhamento individual menor do gestor anterior, sem duplicar (D3)", async () => {
    const w = await world();
    const project = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.member.id,
    });
    const existing = await shareWith({
      organizationId: w.organizationId,
      projectId: project.id,
      createdById: w.admin.id,
      userId: w.member.id,
      level: "VIEW",
    });
    actAs(w.admin);
    const state = await changeProjectManagerAction(
      IDLE,
      form({ projectId: project.id, version: "1", managerId: w.other.id }),
    );
    expect(state).toMatchObject({ status: "success" });
    const shares = await db.projectShare.findMany({
      where: { userId: w.member.id },
    });
    expect(shares).toHaveLength(1);
    expect(shares[0]).toMatchObject({
      id: existing.id,
      level: "ADMIN",
      finance: true,
      status: "ACTIVE",
      version: 2,
    });
    expect(await auditOf("projectShare.create")).toHaveLength(0);
    const [log] = await auditOf("projectShare.update");
    expect(log).toMatchObject({
      actorId: w.admin.id,
      entityType: "projectShare",
      entityId: existing.id,
      before: { level: "VIEW", finance: false },
      after: { level: "ADMIN", finance: true, reason: "previousManager" },
    });
    const access = await getProjectOverview(asActor(w.member), project.id);
    expect(access.permission).toEqual({ level: "ADMIN", finance: true });
  });

  it("não mexe no compartilhamento que já dá Administrar com Financeiro", async () => {
    const w = await world();
    const project = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.member.id,
    });
    await shareWith({
      organizationId: w.organizationId,
      projectId: project.id,
      createdById: w.admin.id,
      userId: w.member.id,
      level: "ADMIN",
      finance: true,
    });
    actAs(w.admin);
    const state = await changeProjectManagerAction(
      IDLE,
      form({ projectId: project.id, version: "1", managerId: w.other.id }),
    );
    expect(state).toMatchObject({ status: "success" });
    expect(
      await db.projectShare.findFirstOrThrow({
        where: { userId: w.member.id },
      }),
    ).toMatchObject({ level: "ADMIN", finance: true, version: 1 });
    expect(await auditOf("projectShare.update")).toHaveLength(0);
    expect(await auditOf("projectShare.create")).toHaveLength(0);
  });

  it("gestor anterior rebaixado a convidado recebe só Comentar, sem Financeiro (D4)", async () => {
    const w = await world();
    const project = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.member.id,
    });
    await db.user.update({
      where: { id: w.member.id },
      data: { role: "GUEST" },
    });
    actAs(w.admin);
    const state = await changeProjectManagerAction(
      IDLE,
      form({ projectId: project.id, version: "1", managerId: w.other.id }),
    );
    expect(state).toMatchObject({ status: "success" });
    expect(
      await db.projectShare.findFirstOrThrow({
        where: { userId: w.member.id },
      }),
    ).toMatchObject({ level: "COMMENT", finance: false, status: "ACTIVE" });
    const [log] = await auditOf("projectShare.create");
    expect(log).toMatchObject({
      after: { level: "COMMENT", finance: false, reason: "previousManager" },
    });
  });

  it("gestor anterior master ou adm não recebe compartilhamento (já vê tudo)", async () => {
    const w = await world();
    actAs(w.admin);
    const project = await adminProject(w);
    const state = await changeProjectManagerAction(
      IDLE,
      form({ projectId: project.id, version: "1", managerId: w.member.id }),
    );
    expect(state).toMatchObject({ status: "success" });
    expect(await db.projectShare.count()).toBe(0);
    expect(await auditOf("projectShare.create")).toHaveLength(0);
    expect(await auditOf("project.changeManager")).toHaveLength(1);
  });

  it("Editar não troca o gestor", async () => {
    const w = await world();
    const project = await adminProject(w);
    await shareWith({
      organizationId: w.organizationId,
      projectId: project.id,
      createdById: w.admin.id,
      userId: w.member.id,
      level: "EDIT",
    });
    const state = await changeProjectManagerAction(
      IDLE,
      form({ projectId: project.id, version: "1", managerId: w.member.id }),
    );
    expect(state).toMatchObject({
      status: "error",
      message: FORBIDDEN_MESSAGE,
    });
  });

  it("recusa convidado, desativado, o gestor atual, outra organização e entrada inválida", async () => {
    const w = await world();
    actAs(w.admin);
    const project = await adminProject(w);
    const disabled = await createUser({
      organizationId: w.organizationId,
      role: "MEMBER",
      status: "DISABLED",
    });
    const other = await createOrganization("Outra");
    const outsider = await createUser({
      organizationId: other.id,
      role: "MEMBER",
    });
    for (const managerId of [
      w.guest.id,
      disabled.id,
      w.admin.id,
      outsider.id,
    ]) {
      const state = await changeProjectManagerAction(
        IDLE,
        form({ projectId: project.id, version: "1", managerId }),
      );
      expect(state.status).toBe("error");
      if (state.status !== "error") continue;
      expect(state.fieldErrors?.managerId).toBeTruthy();
    }
    const invalid = await changeProjectManagerAction(
      IDLE,
      form({ projectId: project.id, version: "1" }),
    );
    expect(
      invalid.status === "error" && invalid.fieldErrors?.managerId,
    ).toBeTruthy();
    expect(
      (await db.project.findUniqueOrThrow({ where: { id: project.id } }))
        .managerId,
    ).toBe(w.admin.id);
  });

  it("sem acesso responde como inexistente; arquivado não troca", async () => {
    const w = await world();
    const project = await adminProject(w);
    const hidden = await changeProjectManagerAction(
      IDLE,
      form({ projectId: project.id, version: "1", managerId: w.member.id }),
    );
    expect(hidden).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });

    const archived = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.member.id,
      archived: true,
    });
    const state = await changeProjectManagerAction(
      IDLE,
      form({ projectId: archived.id, version: "1", managerId: w.other.id }),
    );
    // Mesma mensagem da edição de projeto arquivado, em vez do FORBIDDEN genérico.
    expect(state).toMatchObject({
      status: "error",
      message: "Este projeto está arquivado. Restaure-o para editar.",
    });
  });
});

describe("listProjects", () => {
  async function listWorld() {
    const w = await world();
    const second = await createSpace({
      organizationId: w.organizationId,
      createdById: w.admin.id,
      name: "Compras",
    });
    const hiddenSpace = await createSpace({
      organizationId: w.organizationId,
      createdById: w.admin.id,
      name: "Secreto",
    });
    const own = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.member.id,
      name: "Subestação Norte",
    });
    const viaTeam = await createProject({
      organizationId: w.organizationId,
      spaceId: second.id,
      managerId: w.admin.id,
      name: "Compra de cabos",
    });
    const team = await createTeam({
      organizationId: w.organizationId,
      createdById: w.admin.id,
    });
    await addMember({
      organizationId: w.organizationId,
      teamId: team.id,
      userId: w.member.id,
      addedById: w.admin.id,
    });
    await shareWith({
      organizationId: w.organizationId,
      projectId: viaTeam.id,
      createdById: w.admin.id,
      teamId: team.id,
      level: "VIEW",
    });
    const hidden = await createProject({
      organizationId: w.organizationId,
      spaceId: hiddenSpace.id,
      managerId: w.admin.id,
      name: "Norte secreto",
    });
    const archived = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.member.id,
      name: "Norte antigo",
      archived: true,
    });
    await db.project.update({
      where: { id: own.id },
      data: { status: "IN_PROGRESS", plannedEnd: new Date("2026-06-30") },
    });
    return { ...w, second, hiddenSpace, own, viaTeam, hidden, archived };
  }

  it("mostra só os projetos visíveis, sem arquivados, com espaços de projetos visíveis (D11)", async () => {
    const w = await listWorld();
    const result = await listProjects(asActor(w.member), { archived: false });
    expect(result.truncated).toBe(false);
    expect(result.rows.map((row) => row.name)).toEqual([
      "Compra de cabos",
      "Subestação Norte",
    ]);
    expect(result.rows[1]).toMatchObject({
      id: w.own.id,
      space: { id: w.space.id, name: "Obras" },
      folder: null,
      manager: { id: w.member.id, name: "Bia Integrante" },
      status: "IN_PROGRESS",
      priority: "MEDIUM",
      plannedEnd: "2026-06-30",
      archived: false,
    });
    expect(result.spaces).toEqual([
      { id: w.second.id, name: "Compras" },
      { id: w.space.id, name: "Obras" },
    ]);
  });

  it("a busca não encontra projeto sem acesso (AC-02) e ignora curingas", async () => {
    const w = await listWorld();
    const found = await listProjects(asActor(w.member), {
      q: "norte",
      archived: false,
    });
    expect(found.rows.map((row) => row.id)).toEqual([w.own.id]);
    const wildcard = await listProjects(asActor(w.member), {
      q: "%",
      archived: false,
    });
    expect(wildcard.rows).toHaveLength(2);
    const asAdmin = await listProjects(asActor(w.admin), {
      q: "NORTE",
      archived: false,
    });
    expect(asAdmin.rows.map((row) => row.name).sort()).toEqual([
      "Norte secreto",
      "Subestação Norte",
    ]);
  });

  it("filtra por espaço, situação e arquivados", async () => {
    const w = await listWorld();
    const actor = asActor(w.member);
    expect(
      (await listProjects(actor, { spaceId: w.second.id, archived: false }))
        .rows,
    ).toHaveLength(1);
    expect(
      (await listProjects(actor, { status: "IN_PROGRESS", archived: false }))
        .rows[0]?.id,
    ).toBe(w.own.id);
    const archived = await listProjects(actor, { archived: true });
    expect(archived.rows.map((row) => row.id)).toEqual([w.archived.id]);
    expect(archived.rows[0]?.archived).toBe(true);
    expect(
      (
        await listProjects(actor, {
          spaceId: w.hiddenSpace.id,
          archived: false,
        })
      ).rows,
    ).toEqual([]);
  });

  it("sair da equipe corta o projeto da lista na hora (R4)", async () => {
    const w = await listWorld();
    await db.teamMember.deleteMany({ where: { userId: w.member.id } });
    const result = await listProjects(asActor(w.member), { archived: false });
    expect(result.rows.map((row) => row.id)).toEqual([w.own.id]);
    expect(result.spaces.map((space) => space.id)).toEqual([w.space.id]);
  });

  it("sem nenhum projeto visível, a lista e os espaços vêm vazios", async () => {
    const w = await listWorld();
    const result = await listProjects(asActor(w.guest), { archived: false });
    expect(result).toEqual({ rows: [], truncated: false, spaces: [] });
  });
});

describe("getProjectOverview", () => {
  it("traz os dados, o nível do ator e o que ele pode fazer", async () => {
    const w = await world();
    const project = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.admin.id,
      name: "Linha Sul",
    });
    await shareWith({
      organizationId: w.organizationId,
      projectId: project.id,
      createdById: w.admin.id,
      userId: w.member.id,
      level: "EDIT",
    });
    const overview = await getProjectOverview(asActor(w.member), project.id);
    expect(overview).toMatchObject({
      id: project.id,
      name: "Linha Sul",
      space: { id: w.space.id, name: "Obras", archived: false },
      folder: null,
      manager: { id: w.admin.id, name: "Ada Adm" },
      createdBy: { id: w.admin.id, name: "Ada Adm" },
      archived: null,
      version: 1,
      permission: { level: "EDIT", finance: false },
      canUpdate: true,
      canChangeManager: false,
      canShare: false,
      canArchive: false,
      canRestore: false,
      canConfigureTasks: false,
    });

    const asManager = await getProjectOverview(asActor(w.admin), project.id);
    expect(asManager).toMatchObject({
      canUpdate: true,
      canChangeManager: true,
      canArchive: true,
      canConfigureTasks: true,
    });
  });

  it("arquivado: só leitura, com quem e quando arquivou", async () => {
    const w = await world();
    const project = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.member.id,
    });
    await db.project.update({
      where: { id: project.id },
      data: { archivedAt: new Date(), archivedById: w.admin.id },
    });
    const overview = await getProjectOverview(asActor(w.member), project.id);
    expect(overview.archived).toMatchObject({ by: "Ada Adm" });
    expect(overview.archived?.at).toBeInstanceOf(Date);
    expect(overview).toMatchObject({
      canUpdate: false,
      canChangeManager: false,
      canArchive: false,
      canRestore: true,
      canConfigureTasks: false,
    });
  });

  it("sem acesso ou inexistente: NOT_FOUND", async () => {
    const w = await world();
    const project = await createProject({
      organizationId: w.organizationId,
      spaceId: w.space.id,
      managerId: w.admin.id,
    });
    for (const id of [project.id, "inexistente"]) {
      await expect(
        getProjectOverview(asActor(w.member), id),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
    await expect(
      getProjectOverview(asActor(w.member), project.id),
    ).rejects.toBeInstanceOf(DomainError);
  });
});
