import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import {
  effectiveLinkStatus,
  type AccessLinkPurpose,
  type AccessLinkStatus,
} from "@/lib/access-links";
import { normalizeMatricula } from "@/lib/matricula";
import { ROLES, USER_STATUSES, type Role, type UserStatus } from "@/lib/roles";
import { authorize, can, type Actor } from "@/server/authz/policy";
import { db } from "@/server/db";

export const USER_LIST_LIMIT = 200;

export type UserListFilters = { q?: string; role?: string; status?: string };

export type UserRow = {
  id: string;
  name: string;
  matricula: string | null;
  contactEmail: string | null;
  role: Role;
  status: UserStatus;
  version: number;
  createdAt: Date;
  latestLink: {
    id: string;
    purpose: AccessLinkPurpose;
    status: AccessLinkStatus;
    expiresAt: Date;
  } | null;
  canManage: boolean;
};

export async function listUsers(
  actor: Actor,
  filters: UserListFilters,
): Promise<{ rows: UserRow[]; truncated: boolean }> {
  authorize(actor, "user.list");
  const where: Prisma.UserWhereInput = { organizationId: actor.organizationId };
  // Remove curingas do LIKE: a busca é por texto literal.
  const q = filters.q?.replace(/[%_\\]/g, "").trim();
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { username: { contains: normalizeMatricula(q), mode: "insensitive" } },
    ];
  }
  if (filters.role && (ROLES as readonly string[]).includes(filters.role))
    where.role = filters.role as Role;
  if (
    filters.status &&
    (USER_STATUSES as readonly string[]).includes(filters.status)
  ) {
    where.status = filters.status as UserStatus;
  }

  const users = await db.user.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: USER_LIST_LIMIT + 1,
    include: { accessLinks: { orderBy: { createdAt: "desc" }, take: 1 } },
  });

  const now = new Date();
  const rows = users.slice(0, USER_LIST_LIMIT).map((user): UserRow => {
    const link = user.accessLinks[0];
    return {
      id: user.id,
      name: user.name,
      matricula: user.displayUsername,
      contactEmail: user.contactEmail,
      role: user.role,
      status: user.status,
      version: user.version,
      createdAt: user.createdAt,
      latestLink: link
        ? {
            id: link.id,
            purpose: link.purpose,
            status: effectiveLinkStatus(link, now),
            expiresAt: link.expiresAt,
          }
        : null,
      canManage: can(actor, "user.update", user),
    };
  });
  return { rows, truncated: users.length > USER_LIST_LIMIT };
}
