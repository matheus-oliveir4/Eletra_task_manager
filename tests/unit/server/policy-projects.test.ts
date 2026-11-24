import { describe, expect, it } from "vitest";
import {
  authorize,
  can,
  resolveProjectPermission,
  type Actor,
  type ProjectAction,
  type ProjectGrant,
} from "@/server/authz/policy";
import {
  PERMISSION_LEVELS,
  type PermissionLevel,
  type ProjectPermission,
} from "@/lib/permission-levels";
import { ROLES, type Role } from "@/lib/roles";
import { FORBIDDEN_MESSAGE } from "@/server/errors";

const actor = (role: Role, status: Actor["status"] = "ACTIVE"): Actor => ({
  id: `a-${role}`,
  role,
  status,
  organizationId: "org",
});
const grant = (
  level: PermissionLevel,
  finance = false,
  viaTeam = false,
): ProjectGrant => ({ level, finance, viaTeam });

describe("resolveProjectPermission", () => {
  it.each(["MASTER", "ADMIN"] as const)(
    "%s tem Administrar com Financeiro em todos os projetos",
    (role) => {
      expect(
        resolveProjectPermission({ role, isManager: false, grants: [] }),
      ).toEqual({ level: "ADMIN", finance: true });
    },
  );

  it("integrante sem concessão nem gestão não tem acesso", () => {
    expect(
      resolveProjectPermission({
        role: "MEMBER",
        isManager: false,
        grants: [],
      }),
    ).toBeNull();
  });

  it("gestor tem Administrar com Financeiro (D2)", () => {
    expect(
      resolveProjectPermission({ role: "MEMBER", isManager: true, grants: [] }),
    ).toEqual({ level: "ADMIN", finance: true });
  });

  it("vale o maior nível e o Financeiro de qualquer concessão", () => {
    expect(
      resolveProjectPermission({
        role: "MEMBER",
        isManager: false,
        grants: [
          grant("VIEW", true, true),
          grant("EDIT"),
          grant("COMMENT", false, true),
        ],
      }),
    ).toEqual({ level: "EDIT", finance: true });
  });

  it("concessão por equipe vale para integrante", () => {
    expect(
      resolveProjectPermission({
        role: "MEMBER",
        isManager: false,
        grants: [grant("VIEW", false, true)],
      }),
    ).toEqual({ level: "VIEW", finance: false });
  });

  it("convidado ignora concessão por equipe (D4)", () => {
    expect(
      resolveProjectPermission({
        role: "GUEST",
        isManager: false,
        grants: [grant("EDIT", false, true)],
      }),
    ).toBeNull();
  });

  it("convidado fica limitado a Comentar e sem Financeiro (D4)", () => {
    expect(
      resolveProjectPermission({
        role: "GUEST",
        isManager: true,
        grants: [grant("ADMIN", true)],
      }),
    ).toEqual({ level: "COMMENT", finance: false });
    expect(
      resolveProjectPermission({
        role: "GUEST",
        isManager: false,
        grants: [grant("VIEW", true)],
      }),
    ).toEqual({ level: "VIEW", finance: false });
  });
});

const PROJECT_ACTIONS: ProjectAction[] = [
  "project.view",
  "project.update",
  "project.changeManager",
  "project.share",
  "projectShare.revoke",
  "project.archive",
  "project.restore",
  "project.configureTasks",
];

// Nível mínimo por ação e se ela vale em projeto arquivado (D1, D6).
const RULES: Record<ProjectAction, [PermissionLevel, boolean]> = {
  "project.view": ["VIEW", true],
  "project.update": ["EDIT", false],
  "project.changeManager": ["ADMIN", false],
  "project.share": ["ADMIN", false],
  "projectShare.revoke": ["ADMIN", true],
  "projectShare.grantFinance": ["ADMIN", false],
  "project.archive": ["ADMIN", false],
  "project.restore": ["ADMIN", true],
  "project.configureTasks": ["ADMIN", false],
};

const order = (level: PermissionLevel) => PERMISSION_LEVELS.indexOf(level);

describe("can — ações de projeto (papel × nível × ação × arquivado)", () => {
  const cases = ROLES.flatMap((role) =>
    PERMISSION_LEVELS.flatMap((level) =>
      PROJECT_ACTIONS.flatMap((action) =>
        [false, true].map((archived) => {
          const [required, whenArchived] = RULES[action];
          const expected =
            order(level) >= order(required) && (!archived || whenArchived);
          return { role, level, action, archived, expected };
        }),
      ),
    ),
  );

  it.each(cases)(
    "$role com $level (arquivado: $archived): $action = $expected",
    ({ role, level, action, archived, expected }) => {
      const permission: ProjectPermission = { level, finance: false };
      expect(can(actor(role), action, { permission, archived })).toBe(expected);
    },
  );

  it("sem permissão nada é permitido", () => {
    for (const action of [
      ...PROJECT_ACTIONS,
      "projectShare.grantFinance" as const,
    ])
      for (const archived of [false, true])
        expect(
          can(actor("MASTER"), action, { permission: null, archived }),
        ).toBe(false);
  });

  it.each(["DISABLED", "PENDING"] as const)(
    "ator %s nada pode, mesmo com Administrar",
    (status) => {
      const permission: ProjectPermission = { level: "ADMIN", finance: true };
      for (const action of PROJECT_ACTIONS)
        expect(
          can(actor("MASTER", status), action, {
            permission,
            archived: false,
          }),
        ).toBe(false);
    },
  );

  it("conceder Financeiro exige Administrar com Financeiro, fora do arquivado (D5)", () => {
    const target = (
      level: PermissionLevel,
      finance: boolean,
      archived = false,
    ) => ({ permission: { level, finance }, archived });
    const member = actor("MEMBER");
    expect(
      can(member, "projectShare.grantFinance", target("ADMIN", true)),
    ).toBe(true);
    expect(
      can(member, "projectShare.grantFinance", target("ADMIN", false)),
    ).toBe(false);
    expect(can(member, "projectShare.grantFinance", target("EDIT", true))).toBe(
      false,
    );
    expect(
      can(member, "projectShare.grantFinance", target("ADMIN", true, true)),
    ).toBe(false);
  });

  it("authorize lança FORBIDDEN quando o nível não basta", () => {
    expect(() =>
      authorize(actor("MEMBER"), "project.update", {
        permission: { level: "VIEW", finance: false },
        archived: false,
      }),
    ).toThrow(FORBIDDEN_MESSAGE);
    expect(() =>
      authorize(actor("MEMBER"), "project.update", {
        permission: { level: "EDIT", finance: false },
        archived: false,
      }),
    ).not.toThrow();
  });
});

describe("can — ações da organização", () => {
  it.each([
    ["MASTER", true],
    ["ADMIN", true],
    ["MEMBER", false],
    ["GUEST", false],
  ] as const)("%s gerencia equipes e espaços: %s", (role, expected) => {
    expect(can(actor(role), "team.manage")).toBe(expected);
    expect(can(actor(role), "space.manage")).toBe(expected);
  });

  it.each([
    ["MASTER", true],
    ["ADMIN", true],
    ["MEMBER", true],
    ["GUEST", false],
  ] as const)("%s cria projeto em espaço ativo: %s", (role, expected) => {
    expect(can(actor(role), "project.create", { spaceArchived: false })).toBe(
      expected,
    );
    expect(can(actor(role), "project.create", { spaceArchived: true })).toBe(
      false,
    );
  });

  it.each([
    ["MASTER", true],
    ["ADMIN", true],
    ["MEMBER", true],
    ["GUEST", false],
  ] as const)(
    "%s consulta o diretório de equipes e espaços ativos: %s",
    (role, expected) => {
      expect(can(actor(role), "org.directory")).toBe(expected);
      expect(can(actor(role, "DISABLED"), "org.directory")).toBe(false);
      expect(can(actor(role, "PENDING"), "org.directory")).toBe(false);
    },
  );

  it("ator inativo não gerencia nem cria", () => {
    expect(can(actor("MASTER", "DISABLED"), "team.manage")).toBe(false);
    expect(can(actor("ADMIN", "PENDING"), "space.manage")).toBe(false);
    expect(
      can(actor("MEMBER", "DISABLED"), "project.create", {
        spaceArchived: false,
      }),
    ).toBe(false);
  });

  it("authorize lança FORBIDDEN para integrante em equipes", () => {
    expect(() => authorize(actor("MEMBER"), "team.manage")).toThrow(
      FORBIDDEN_MESSAGE,
    );
  });
});
