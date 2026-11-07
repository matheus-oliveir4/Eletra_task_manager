import { describe, expect, it } from "vitest";
import { authorize, can, type Actor, type UserAdminAction } from "@/server/authz/policy";
import type { Role } from "@/lib/roles";

const ORG = "org-1";
const actor = (role: Role, overrides: Partial<Actor> = {}): Actor => ({
  id: `actor-${role}`,
  role,
  status: "ACTIVE",
  organizationId: ORG,
  ...overrides,
});
const target = (role: Role, overrides: Partial<{ id: string; organizationId: string }> = {}) => ({
  id: `target-${role}`,
  role,
  organizationId: ORG,
  ...overrides,
});

const TARGET_ACTIONS: UserAdminAction[] = [
  "user.create",
  "user.update",
  "user.issueLink",
  "user.revokeLink",
  "user.disable",
  "user.enable",
];

// [ator, alvo, permitido]
const MATRIX: [Role, Role, boolean][] = [
  ["MASTER", "MASTER", false],
  ["MASTER", "ADMIN", true],
  ["MASTER", "MEMBER", true],
  ["MASTER", "GUEST", true],
  ["ADMIN", "MASTER", false],
  ["ADMIN", "ADMIN", false],
  ["ADMIN", "MEMBER", true],
  ["ADMIN", "GUEST", true],
  ["MEMBER", "MEMBER", false],
  ["MEMBER", "GUEST", false],
  ["GUEST", "GUEST", false],
  ["GUEST", "MEMBER", false],
];

describe("política de usuários", () => {
  describe.each(TARGET_ACTIONS)("%s", (action) => {
    it.each(MATRIX)("%s sobre %s → %s", (actorRole, targetRole, allowed) => {
      expect(can(actor(actorRole), action, target(targetRole))).toBe(allowed);
    });
  });

  it("só master e adm listam usuários", () => {
    expect(can(actor("MASTER"), "user.list")).toBe(true);
    expect(can(actor("ADMIN"), "user.list")).toBe(true);
    expect(can(actor("MEMBER"), "user.list")).toBe(false);
    expect(can(actor("GUEST"), "user.list")).toBe(false);
  });

  it("ator inativo não pode nada", () => {
    expect(can(actor("MASTER", { status: "DISABLED" }), "user.list")).toBe(false);
    expect(can(actor("ADMIN", { status: "PENDING" }), "user.create", { role: "MEMBER" })).toBe(false);
  });

  it("não age sobre outra organização", () => {
    expect(can(actor("MASTER"), "user.update", target("MEMBER", { organizationId: "org-2" }))).toBe(false);
  });

  it("ninguém desativa a si mesmo", () => {
    const self = actor("ADMIN");
    expect(can(actor("MASTER"), "user.disable", { id: self.id, role: "ADMIN", organizationId: ORG })).toBe(true);
    expect(can(self, "user.disable", { id: self.id, role: "MEMBER", organizationId: ORG })).toBe(false);
  });

  it("ação com alvo exige alvo", () => {
    expect(can(actor("MASTER"), "user.create")).toBe(false);
  });

  it("authorize lança FORBIDDEN", () => {
    expect(() => authorize(actor("MEMBER"), "user.list")).toThrow(
      expect.objectContaining({ code: "FORBIDDEN" }),
    );
  });
});
