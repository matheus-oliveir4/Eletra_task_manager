import { z } from "zod";
import { ROLES, USER_STATUSES } from "@/lib/roles";

const searchParam = z.string().trim().max(120);
const roleParam = z.enum(ROLES);
const statusParam = z.enum(USER_STATUSES);

/** Search params podem conter arrays ou valores externos inválidos. Cada filtro falha isoladamente. */
export function parseUserListFilters(input: Record<string, unknown>) {
  const q = searchParam.safeParse(input.q);
  const role = roleParam.safeParse(input.role);
  const status = statusParam.safeParse(input.status);
  return {
    ...(q.success && q.data ? { q: q.data } : {}),
    ...(role.success ? { role: role.data } : {}),
    ...(status.success ? { status: status.data } : {}),
  };
}
