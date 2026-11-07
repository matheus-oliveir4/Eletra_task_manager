import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { conflictError, lastChange, recordAudit } from "@/server/audit/audit";
import { createOrganization, createUser } from "./helpers/fixtures";

describe("auditoria", () => {
  it("registra e encontra a última alteração com o nome do autor", async () => {
    const org = await createOrganization();
    const actor = await createUser({ organizationId: org.id, role: "ADMIN", name: "Carla Admin" });
    await recordAudit(db, {
      organizationId: org.id,
      actorId: actor.id,
      action: "user.update",
      entityType: "user",
      entityId: "u1",
      before: { name: "A" },
      after: { name: "B" },
    });
    const change = await lastChange(db, "user", "u1");
    expect(change?.actorName).toBe("Carla Admin");
    const error = await conflictError(db, "user", "u1");
    expect(error.code).toBe("CONFLICT");
    expect(error.details.conflict?.by).toBe("Carla Admin");
  });
});
