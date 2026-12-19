import { describe, expect, it } from "vitest";
import type { PermissionLevel } from "@/lib/permission-levels";
import { can, type Actor, type SprintTarget } from "@/server/authz/policy";

const member: Actor = {
  id: "a",
  role: "MEMBER",
  status: "ACTIVE",
  organizationId: "org",
};
const target = (
  level: PermissionLevel | null,
  extra: Partial<SprintTarget> = {},
): SprintTarget => ({
  permission: level ? { level, finance: false } : null,
  archived: false,
  isOwner: false,
  ...extra,
});

describe("política de sprint", () => {
  it("ver exige VIEW e vale em projeto arquivado", () => {
    expect(can(member, "sprint.view", target("VIEW"))).toBe(true);
    expect(can(member, "sprint.view", target("VIEW", { archived: true }))).toBe(
      true,
    );
    expect(can(member, "sprint.view", target(null))).toBe(false);
  });

  it("criar e planejar exigem EDIT e não valem em projeto arquivado", () => {
    for (const action of ["sprint.create", "sprint.plan"] as const) {
      expect(can(member, action, target("COMMENT"))).toBe(false);
      expect(can(member, action, target("EDIT"))).toBe(true);
      expect(can(member, action, target("ADMIN"))).toBe(true);
      expect(can(member, action, target("EDIT", { archived: true }))).toBe(
        false,
      );
    }
  });

  it("gerir: ADMIN, ou a pessoa responsável com EDIT; EDIT sozinho não", () => {
    expect(can(member, "sprint.manage", target("EDIT"))).toBe(false);
    expect(
      can(member, "sprint.manage", target("EDIT", { isOwner: true })),
    ).toBe(true);
    expect(
      can(member, "sprint.manage", target("VIEW", { isOwner: true })),
    ).toBe(false);
    expect(can(member, "sprint.manage", target("ADMIN"))).toBe(true);
    expect(
      can(member, "sprint.manage", target("ADMIN", { archived: true })),
    ).toBe(false);
    expect(
      can(
        member,
        "sprint.manage",
        target("EDIT", { isOwner: true, archived: true }),
      ),
    ).toBe(false);
  });

  it("sem permissão no projeto, nada vale", () => {
    for (const action of [
      "sprint.view",
      "sprint.create",
      "sprint.plan",
      "sprint.manage",
    ] as const)
      expect(can(member, action, target(null, { isOwner: true }))).toBe(false);
  });

  it("usuário inativo nunca pode", () => {
    const disabled: Actor = { ...member, status: "DISABLED" };
    expect(can(disabled, "sprint.view", target("ADMIN"))).toBe(false);
    expect(can(disabled, "sprint.manage", target("ADMIN"))).toBe(false);
  });
});
