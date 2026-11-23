import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/session", () => ({
  requireUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import { requireUser, type CurrentUser } from "@/server/auth/session";
import type { Actor } from "@/server/authz/policy";
import { getProjectAccess } from "@/server/authz/project-access";
import { db } from "@/server/db";
import {
  DomainError,
  FORBIDDEN_MESSAGE,
  NOT_FOUND_MESSAGE,
} from "@/server/errors";
import {
  changeProjectManagerAction,
  updateProjectAction,
} from "@/server/projects/actions";
import {
  getProjectOverview,
  listManagerCandidates,
  listProjects,
} from "@/server/projects/queries";
import {
  revokeShareAction,
  shareProjectAction,
  updateShareAction,
} from "@/server/projects/share-actions";
import { listProjectShares } from "@/server/projects/shares";
import { removeTeamMember } from "@/server/teams/mutations";
import { disableUser } from "@/server/users/mutations";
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

/**
 * Organização com adm, gestor (integrante), um integrante de equipe, um integrante sem acesso, um
 * convidado, uma pessoa desativada, uma equipe ativa (com o integrante e o convidado) e uma desativada.
 */
async function world(options: { archived?: boolean } = {}) {
  const org = await createOrganization();
  const organizationId = org.id;
  const make = (role: Role, name: string, status?: "DISABLED" | "PENDING") =>
    createUser({ organizationId, role, name, status });
  const admin = await make("ADMIN", "Ada Adm");
  const manager = await make("MEMBER", "Gina Gestora");
  const member = await make("MEMBER", "Bia Integrante");
  const outsider = await make("MEMBER", "Caio Sem Acesso");
  const guest = await make("GUEST", "Gil Convidado");
  const disabled = await make("MEMBER", "Davi Desativado", "DISABLED");
  const pending = await make("MEMBER", "Pedro Pendente", "PENDING");
  const space = await createSpace({ organizationId, createdById: admin.id });
  const project = await createProject({
    organizationId,
    spaceId: space.id,
    managerId: manager.id,
    name: "Subestação Norte",
    archived: options.archived,
  });
  const team = await createTeam({
    organizationId,
    createdById: admin.id,
    name: "Engenharia",
  });
  await addMember({
    organizationId,
    teamId: team.id,
    userId: member.id,
    addedById: admin.id,
  });
  await addMember({
    organizationId,
    teamId: team.id,
    userId: guest.id,
    addedById: admin.id,
  });
  const disabledTeam = await createTeam({
    organizationId,
    createdById: admin.id,
    name: "Antiga",
    disabled: true,
  });
  actAs(manager);
  return {
    organizationId,
    admin,
    manager,
    member,
    outsider,
    guest,
    disabled,
    pending,
    space,
    project,
    team,
    disabledTeam,
  };
}

type World = Awaited<ReturnType<typeof world>>;

const shareForm = (
  projectId: string,
  extra: Partial<Record<string, string>> = {},
) =>
  form(
    Object.fromEntries(
      Object.entries({
        projectId,
        targetType: "user",
        level: "VIEW",
        ...extra,
      }).filter((entry): entry is [string, string] => entry[1] !== undefined),
    ),
  );

const share = (projectId: string, extra: Record<string, string> = {}) =>
  shareProjectAction(IDLE, shareForm(projectId, extra));

const auditOf = (action: string) =>
  db.auditLog.findMany({ where: { action }, orderBy: { createdAt: "asc" } });

const activeShares = (projectId: string) =>
  db.projectShare.findMany({ where: { projectId, status: "ACTIVE" } });

const projectEditForm = (w: World, version = 1) =>
  form({
    projectId: w.project.id,
    version: String(version),
    name: "Novo nome",
    spaceId: w.space.id,
    priority: "MEDIUM",
    status: "IN_PROGRESS",
  });

beforeEach(() => {
  vi.mocked(requireUser).mockReset();
  vi.mocked(revalidatePath).mockClear();
});

describe("shareProjectAction", () => {
  it("gestor compartilha com pessoa, audita e revalida", async () => {
    const w = await world();
    const state = await share(w.project.id, {
      targetId: w.outsider.id,
      level: "EDIT",
      finance: "on",
    });
    expect(state).toMatchObject({ status: "success" });
    const [row] = await activeShares(w.project.id);
    expect(row).toMatchObject({
      organizationId: w.organizationId,
      userId: w.outsider.id,
      teamId: null,
      level: "EDIT",
      finance: true,
      createdById: w.manager.id,
      version: 1,
    });
    const [log] = await auditOf("projectShare.create");
    expect(log).toMatchObject({
      actorId: w.manager.id,
      entityType: "projectShare",
      entityId: row.id,
      after: {
        projectId: w.project.id,
        userId: w.outsider.id,
        level: "EDIT",
        finance: true,
      },
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/projetos/${w.project.id}`);
    expect(revalidatePath).toHaveBeenCalledWith(
      `/projetos/${w.project.id}/configuracoes`,
    );
  });

  it("entrada inválida devolve erros de campo e não grava", async () => {
    const w = await world();
    const state = await share(w.project.id, {
      targetType: "grupo",
      targetId: "",
      level: "DONO",
    });
    expect(state).toMatchObject({ status: "error" });
    if (state.status !== "error") return;
    expect(Object.keys(state.fieldErrors ?? {})).toEqual(
      expect.arrayContaining(["targetType", "targetId", "level"]),
    );
    expect(await db.projectShare.count()).toBe(0);
  });

  it("quem tem Editar não compartilha (FORBIDDEN)", async () => {
    const w = await world();
    await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.member.id,
      level: "EDIT",
    });
    actAs(w.member);
    expect(
      await share(w.project.id, { targetId: w.outsider.id }),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
  });

  it("sem acesso ao projeto responde como inexistente", async () => {
    const w = await world();
    actAs(w.outsider);
    expect(await share(w.project.id, { targetId: w.member.id })).toMatchObject({
      status: "error",
      message: NOT_FOUND_MESSAGE,
    });
    expect(await db.projectShare.count()).toBe(0);
  });

  it("alvo de outra organização ou inexistente: NOT_FOUND no campo", async () => {
    const w = await world();
    const otherOrg = await createOrganization("Outra");
    const stranger = await createUser({
      organizationId: otherOrg.id,
      role: "MEMBER",
    });
    const strangerTeam = await createTeam({
      organizationId: otherOrg.id,
      createdById: stranger.id,
    });
    for (const [targetType, targetId] of [
      ["user", stranger.id],
      ["team", strangerTeam.id],
      ["user", "nao-existe"],
    ]) {
      const state = await share(w.project.id, { targetType, targetId });
      expect(state).toMatchObject({
        status: "error",
        message: NOT_FOUND_MESSAGE,
        fieldErrors: { targetId: [NOT_FOUND_MESSAGE] },
      });
    }
    expect(await db.projectShare.count()).toBe(0);
  });

  it("pessoa desativada, equipe desativada e o próprio gestor são recusados", async () => {
    const w = await world();
    for (const [targetType, targetId] of [
      ["user", w.disabled.id],
      ["team", w.disabledTeam.id],
      ["user", w.manager.id],
    ]) {
      const state = await share(w.project.id, { targetType, targetId });
      expect(state).toMatchObject({ status: "error" });
      if (state.status !== "error") continue;
      expect(state.fieldErrors?.targetId).toBeDefined();
    }
    expect(await db.projectShare.count()).toBe(0);
  });

  it("pessoa pendente pode receber compartilhamento (D12)", async () => {
    const w = await world();
    expect(
      await share(w.project.id, { targetId: w.pending.id, level: "COMMENT" }),
    ).toMatchObject({ status: "success" });
  });

  it("convidado: Editar e Financeiro recusados; Comentar aceito", async () => {
    const w = await world();
    const edit = await share(w.project.id, {
      targetId: w.guest.id,
      level: "EDIT",
    });
    expect(edit).toMatchObject({ status: "error" });
    if (edit.status === "error") expect(edit.fieldErrors?.level).toBeDefined();
    const finance = await share(w.project.id, {
      targetId: w.guest.id,
      level: "VIEW",
      finance: "on",
    });
    expect(finance).toMatchObject({ status: "error" });
    if (finance.status === "error")
      expect(finance.fieldErrors?.finance).toBeDefined();
    expect(await db.projectShare.count()).toBe(0);

    expect(
      await share(w.project.id, { targetId: w.guest.id, level: "COMMENT" }),
    ).toMatchObject({ status: "success" });
  });

  it("equipe com convidado não dá acesso a ele (D4)", async () => {
    const w = await world();
    expect(
      await share(w.project.id, {
        targetType: "team",
        targetId: w.team.id,
        level: "EDIT",
      }),
    ).toMatchObject({ status: "success" });
    await expect(
      getProjectAccess(asActor(w.guest), w.project.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("Financeiro só é concedido por quem tem Financeiro (D5)", async () => {
    const w = await world();
    await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.member.id,
      level: "ADMIN",
      finance: false,
    });
    actAs(w.member);
    expect(
      await share(w.project.id, {
        targetId: w.outsider.id,
        level: "VIEW",
        finance: "on",
      }),
    ).toMatchObject({ status: "error", message: FORBIDDEN_MESSAGE });
    expect(
      await share(w.project.id, { targetId: w.outsider.id, level: "VIEW" }),
    ).toMatchObject({ status: "success" });
  });

  it("compartilhamento ativo duplicado devolve DUPLICATE", async () => {
    const w = await world();
    await share(w.project.id, { targetId: w.outsider.id });
    const state = await share(w.project.id, {
      targetId: w.outsider.id,
      level: "EDIT",
    });
    expect(state).toMatchObject({
      status: "error",
      message: "Já compartilhado. Mude o nível na lista.",
    });
    expect(await activeShares(w.project.id)).toHaveLength(1);
  });

  it("recompartilhar depois de revogar cria uma linha nova", async () => {
    const w = await world();
    const old = await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.outsider.id,
      level: "VIEW",
      revoked: true,
    });
    expect(
      await share(w.project.id, { targetId: w.outsider.id, level: "EDIT" }),
    ).toMatchObject({ status: "success" });
    const rows = await db.projectShare.findMany({
      where: { projectId: w.project.id, userId: w.outsider.id },
    });
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === old.id)?.status).toBe("REVOKED");
  });

  it("projeto arquivado não aceita compartilhamento", async () => {
    const w = await world({ archived: true });
    expect(
      await share(w.project.id, { targetId: w.outsider.id }),
    ).toMatchObject({ status: "error" });
    expect(await db.projectShare.count()).toBe(0);
  });
});

describe("updateShareAction", () => {
  async function withShare(
    w: World,
    options: { userId?: string; teamId?: string; finance?: boolean } = {},
  ) {
    return shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: options.teamId ? undefined : (options.userId ?? w.outsider.id),
      teamId: options.teamId,
      level: "VIEW",
      finance: options.finance,
    });
  }

  it("muda nível e Financeiro, incrementa a versão e audita antes e depois", async () => {
    const w = await world();
    const row = await withShare(w);
    expect(
      await updateShareAction({
        shareId: row.id,
        version: 1,
        level: "EDIT",
        finance: true,
      }),
    ).toMatchObject({ status: "success" });
    expect(
      await db.projectShare.findUniqueOrThrow({ where: { id: row.id } }),
    ).toMatchObject({ level: "EDIT", finance: true, version: 2 });
    const [log] = await auditOf("projectShare.update");
    expect(log).toMatchObject({
      entityId: row.id,
      before: { level: "VIEW", finance: false },
      after: {
        projectId: w.project.id,
        userId: w.outsider.id,
        level: "EDIT",
        finance: true,
      },
    });
  });

  it("entrada inválida devolve erro de validação", async () => {
    await world();
    expect(
      await updateShareAction({ shareId: "", version: 0, level: "x" }),
    ).toMatchObject({
      status: "error",
      message: "Revise os campos destacados.",
    });
  });

  it("Editar não muda nível; sem acesso responde como inexistente", async () => {
    const w = await world();
    const row = await withShare(w);
    await withShare(w, { userId: w.member.id });
    await db.projectShare.updateMany({
      where: { userId: w.member.id },
      data: { level: "EDIT" },
    });
    actAs(w.member);
    const input = {
      shareId: row.id,
      version: 1,
      level: "ADMIN",
      finance: false,
    };
    expect(await updateShareAction(input)).toMatchObject({
      message: FORBIDDEN_MESSAGE,
    });
    actAs(w.pending);
    expect(await updateShareAction(input)).toMatchObject({
      message: NOT_FOUND_MESSAGE,
    });
  });

  it("Administrar sem Financeiro não concede nem retira Financeiro, mas muda o nível", async () => {
    const w = await world();
    await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.member.id,
      level: "ADMIN",
    });
    const plain = await withShare(w);
    const withFinance = await withShare(w, {
      userId: w.pending.id,
      finance: true,
    });
    actAs(w.member);
    expect(
      await updateShareAction({
        shareId: plain.id,
        version: 1,
        level: "VIEW",
        finance: true,
      }),
    ).toMatchObject({ message: FORBIDDEN_MESSAGE });
    expect(
      await updateShareAction({
        shareId: withFinance.id,
        version: 1,
        level: "VIEW",
        finance: false,
      }),
    ).toMatchObject({ message: FORBIDDEN_MESSAGE });
    expect(
      await updateShareAction({
        shareId: withFinance.id,
        version: 1,
        level: "EDIT",
        finance: true,
      }),
    ).toMatchObject({ status: "success" });
  });

  it("convidado não sobe acima de Comentar", async () => {
    const w = await world();
    const row = await withShare(w, { userId: w.guest.id });
    const state = await updateShareAction({
      shareId: row.id,
      version: 1,
      level: "EDIT",
      finance: false,
    });
    expect(state).toMatchObject({ status: "error" });
    if (state.status === "error")
      expect(state.fieldErrors?.level).toBeDefined();
  });

  it("versão antiga devolve conflito com o autor da última mudança", async () => {
    const w = await world();
    const row = await withShare(w);
    await updateShareAction({
      shareId: row.id,
      version: 1,
      level: "EDIT",
      finance: false,
    });
    const state = await updateShareAction({
      shareId: row.id,
      version: 1,
      level: "COMMENT",
      finance: false,
    });
    expect(state).toMatchObject({
      status: "error",
      conflict: { by: "Gina Gestora" },
    });
  });

  it("compartilhamento revogado ou projeto arquivado não mudam", async () => {
    const w = await world();
    const revoked = await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.outsider.id,
      level: "VIEW",
      revoked: true,
    });
    expect(
      await updateShareAction({
        shareId: revoked.id,
        version: 1,
        level: "EDIT",
        finance: false,
      }),
    ).toMatchObject({ status: "error" });

    const archived = await world({ archived: true });
    const row = await withShare(archived);
    expect(
      await updateShareAction({
        shareId: row.id,
        version: 1,
        level: "EDIT",
        finance: false,
      }),
    ).toMatchObject({ status: "error" });
    expect(
      await db.projectShare.findUniqueOrThrow({ where: { id: row.id } }),
    ).toMatchObject({ level: "VIEW", version: 1 });
  });
});

describe("revokeShareAction", () => {
  it("revoga, registra quem e quando, e audita", async () => {
    const w = await world();
    const row = await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.outsider.id,
      level: "EDIT",
    });
    expect(
      await revokeShareAction({ shareId: row.id, version: 1 }),
    ).toMatchObject({ status: "success" });
    const updated = await db.projectShare.findUniqueOrThrow({
      where: { id: row.id },
    });
    expect(updated).toMatchObject({
      status: "REVOKED",
      revokedById: w.manager.id,
      version: 2,
    });
    expect(updated.revokedAt).toBeInstanceOf(Date);
    const [log] = await auditOf("projectShare.revoke");
    expect(log).toMatchObject({
      entityId: row.id,
      before: { status: "ACTIVE", level: "EDIT" },
      after: { status: "REVOKED", userId: w.outsider.id },
    });
  });

  it("entrada inválida, sem permissão e sem acesso", async () => {
    const w = await world();
    const row = await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.member.id,
      level: "EDIT",
    });
    expect(await revokeShareAction({ shareId: row.id })).toMatchObject({
      status: "error",
      message: "Revise os campos destacados.",
    });
    actAs(w.member);
    expect(
      await revokeShareAction({ shareId: row.id, version: 1 }),
    ).toMatchObject({ message: FORBIDDEN_MESSAGE });
    actAs(w.outsider);
    expect(
      await revokeShareAction({ shareId: row.id, version: 1 }),
    ).toMatchObject({ message: NOT_FOUND_MESSAGE });
    expect(
      (await db.projectShare.findUniqueOrThrow({ where: { id: row.id } }))
        .status,
    ).toBe("ACTIVE");
  });

  it("vale em projeto arquivado (D6); já revogado é recusado", async () => {
    const w = await world({ archived: true });
    const row = await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.outsider.id,
      level: "VIEW",
    });
    expect(
      await revokeShareAction({ shareId: row.id, version: 1 }),
    ).toMatchObject({ status: "success" });
    expect(
      await revokeShareAction({ shareId: row.id, version: 2 }),
    ).toMatchObject({ status: "error" });
  });
});

describe("AC-01 no servidor", () => {
  it("gestor compartilha com equipe em Ver; integrante vê, não edita; com Editar, edita", async () => {
    const w = await world();
    expect(
      await share(w.project.id, {
        targetType: "team",
        targetId: w.team.id,
        level: "VIEW",
      }),
    ).toMatchObject({ status: "success" });

    const member = asActor(w.member);
    const list = await listProjects(member, { archived: false });
    expect(list.rows.map((row) => row.id)).toEqual([w.project.id]);
    const access = await getProjectAccess(member, w.project.id);
    expect(access.permission).toEqual({ level: "VIEW", finance: false });

    actAs(w.member);
    expect(await updateProjectAction(IDLE, projectEditForm(w))).toMatchObject({
      message: FORBIDDEN_MESSAGE,
    });

    const [row] = await activeShares(w.project.id);
    actAs(w.manager);
    expect(
      await updateShareAction({
        shareId: row.id,
        version: row.version,
        level: "EDIT",
        finance: false,
      }),
    ).toMatchObject({ status: "success" });
    actAs(w.member);
    expect(await updateProjectAction(IDLE, projectEditForm(w))).toMatchObject({
      status: "success",
    });
  });
});

describe("AC-02: perder o acesso corta tudo na hora", () => {
  /** Toda action do projeto responde como inexistente, e o projeto some da lista e do acesso. */
  async function expectNoAccess(w: World, user: TestUser) {
    const actor = asActor(user);
    expect((await listProjects(actor, { archived: false })).rows).toHaveLength(
      0,
    );
    expect(
      (await listProjects(actor, { archived: false, q: "Subestação" })).rows,
    ).toHaveLength(0);
    await expect(getProjectAccess(actor, w.project.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    actAs(user);
    const project = await db.project.findUniqueOrThrow({
      where: { id: w.project.id },
    });
    const anyShare = await db.projectShare.findFirstOrThrow({
      where: { projectId: w.project.id },
    });
    const results = [
      await updateProjectAction(IDLE, projectEditForm(w, project.version)),
      await changeProjectManagerAction(
        IDLE,
        form({
          projectId: w.project.id,
          version: String(project.version),
          managerId: w.admin.id,
        }),
      ),
      await share(w.project.id, { targetId: w.pending.id }),
      await updateShareAction({
        shareId: anyShare.id,
        version: anyShare.version,
        level: "VIEW",
        finance: false,
      }),
      await revokeShareAction({
        shareId: anyShare.id,
        version: anyShare.version,
      }),
    ];
    for (const state of results)
      expect(state).toMatchObject({
        status: "error",
        message: NOT_FOUND_MESSAGE,
      });
  }

  it("depois de revogado", async () => {
    const w = await world();
    const row = await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.outsider.id,
      level: "ADMIN",
    });
    await getProjectAccess(asActor(w.outsider), w.project.id);
    await revokeShareAction({ shareId: row.id, version: 1 });
    await expectNoAccess(w, w.outsider);
  });

  it("depois de sair da equipe", async () => {
    const w = await world();
    await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      teamId: w.team.id,
      level: "ADMIN",
    });
    await getProjectAccess(asActor(w.member), w.project.id);
    await removeTeamMember(asActor(w.admin), {
      teamId: w.team.id,
      userId: w.member.id,
    });
    await expectNoAccess(w, w.member);
  });

  it("depois de desativado", async () => {
    const w = await world();
    await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.outsider.id,
      level: "ADMIN",
    });
    await getProjectAccess(asActor(w.outsider), w.project.id);
    await disableUser(asActor(w.admin), {
      userId: w.outsider.id,
      version: w.outsider.version,
    });
    const after = await db.user.findUniqueOrThrow({
      where: { id: w.outsider.id },
    });
    await expectNoAccess(w, after);
  });
});

describe("listProjectShares", () => {
  it("lista ativos e revogados com alvo e autoria, e os candidatos (D11, D12)", async () => {
    const w = await world();
    const active = await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      teamId: w.team.id,
      level: "EDIT",
      finance: true,
    });
    await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      teamId: w.disabledTeam.id,
      level: "VIEW",
    });
    await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.outsider.id,
      level: "VIEW",
    });
    const revoked = await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.guest.id,
      level: "COMMENT",
    });
    await revokeShareAction({ shareId: revoked.id, version: 1 });

    const sharing = await listProjectShares(asActor(w.manager), w.project.id);
    expect(sharing).toMatchObject({
      canShare: true,
      canRevoke: true,
      canGrantFinance: true,
    });
    expect(sharing.active).toHaveLength(3);
    expect(sharing.active.find((row) => row.id === active.id)).toMatchObject({
      version: 1,
      level: "EDIT",
      finance: true,
      target: {
        type: "team",
        id: w.team.id,
        name: "Engenharia",
        disabled: false,
      },
      createdBy: "Gina Gestora",
    });
    expect(
      sharing.active.find((row) => row.target.id === w.disabledTeam.id)?.target,
    ).toMatchObject({ disabled: true });
    expect(sharing.revoked).toEqual([
      expect.objectContaining({
        id: revoked.id,
        revokedBy: "Gina Gestora",
        target: expect.objectContaining({
          type: "user",
          name: "Gil Convidado",
          role: "GUEST",
        }),
      }),
    ]);
    // Candidatos: pendentes e ativos sem compartilhamento ativo, exceto o gestor; equipes ativas livres.
    expect(sharing.candidates.users.map((user) => user.name).sort()).toEqual([
      "Ada Adm",
      "Bia Integrante",
      "Gil Convidado",
      "Pedro Pendente",
    ]);
    expect(sharing.candidates.teams).toEqual([]);
  });

  it("quem tem Editar não lista; sem acesso, inexistente", async () => {
    const w = await world();
    await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.member.id,
      level: "EDIT",
    });
    await expect(
      listProjectShares(asActor(w.member), w.project.id),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      listProjectShares(asActor(w.outsider), w.project.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("em projeto arquivado lista só para revogar, sem candidatos", async () => {
    const w = await world({ archived: true });
    const sharing = await listProjectShares(asActor(w.manager), w.project.id);
    expect(sharing).toMatchObject({
      canShare: false,
      canRevoke: true,
      canGrantFinance: false,
      candidates: { users: [], teams: [] },
    });
  });
});

describe("listManagerCandidates", () => {
  it("pessoas ativas e não convidadas, exceto o gestor atual", async () => {
    const w = await world();
    const candidates = await listManagerCandidates(
      asActor(w.manager),
      w.project.id,
    );
    expect(candidates.map((user) => user.name)).toEqual([
      "Ada Adm",
      "Bia Integrante",
      "Caio Sem Acesso",
    ]);
  });

  it("exige poder trocar o gestor", async () => {
    const w = await world();
    await shareWith({
      organizationId: w.organizationId,
      projectId: w.project.id,
      createdById: w.manager.id,
      userId: w.member.id,
      level: "EDIT",
    });
    await expect(
      listManagerCandidates(asActor(w.member), w.project.id),
    ).rejects.toBeInstanceOf(DomainError);
    await expect(
      listManagerCandidates(asActor(w.outsider), w.project.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("visão geral", () => {
  it("expõe canRevoke para quem administra, inclusive arquivado", async () => {
    const w = await world({ archived: true });
    const overview = await getProjectOverview(asActor(w.manager), w.project.id);
    expect(overview).toMatchObject({ canShare: false, canRevoke: true });
  });
});
