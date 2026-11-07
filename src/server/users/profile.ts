import "server-only";
import type { UpdateProfileInput } from "@/lib/validation/users";
import { conflictError, recordAudit } from "@/server/audit/audit";
import type { Actor } from "@/server/authz/policy";
import { db } from "@/server/db";
import { DomainError, FORBIDDEN_MESSAGE } from "@/server/errors";

export async function updateOwnProfile(
  actor: Actor,
  input: UpdateProfileInput,
): Promise<void> {
  await db.$transaction(async (tx) => {
    const before = await tx.user.findUniqueOrThrow({
      where: { id: actor.id },
      select: { name: true, status: true },
    });
    if (before.status !== "ACTIVE")
      throw new DomainError("FORBIDDEN", FORBIDDEN_MESSAGE);
    const result = await tx.user.updateMany({
      where: { id: actor.id, status: "ACTIVE", version: input.version },
      data: { name: input.name, version: { increment: 1 } },
    });
    if (result.count === 0) throw await conflictError(tx, "user", actor.id);
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "user.updateProfile",
      entityType: "user",
      entityId: actor.id,
      before: { name: before.name },
      after: { name: input.name },
    });
  });
}
