import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-container";
import { NoPermission } from "@/components/feedback/no-permission";
import { CreateUserDialog } from "@/components/users/user-form-dialog";
import { UsersFilters } from "@/components/users/users-filters";
import { UsersTable } from "@/components/users/users-table";
import { ASSIGNABLE_ROLES, type AssignableRole } from "@/lib/roles";
import { parseUserListFilters } from "@/lib/validation/user-list-filters";
import { can, canManageRole } from "@/server/authz/policy";
import { requireUser } from "@/server/auth/session";
import { listUsers, USER_LIST_LIMIT } from "@/server/users/queries";

export const metadata: Metadata = { title: "Usuários" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function UsersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const actor = await requireUser();
  if (!can(actor, "user.list")) return <NoPermission />;
  const filters = parseUserListFilters(await searchParams);
  const { rows, truncated } = await listUsers(actor, filters);
  const assignableRoles: AssignableRole[] = ASSIGNABLE_ROLES.filter((role) =>
    canManageRole(actor.role, role),
  );
  const timeZone = actor.organization.timezone;
  const filtered = Boolean(filters.q || filters.role || filters.status);

  return (
    <PageContainer variant="leitura" className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="font-display text-3xl font-semibold">Usuários</h1>
          <p className="text-muted-foreground">
            Cadastre pessoas, gere links de acesso e controle quem pode entrar.
          </p>
        </div>
        <CreateUserDialog
          assignableRoles={assignableRoles}
          timeZone={timeZone}
        />
      </header>
      <UsersFilters q={filters.q} role={filters.role} status={filters.status} />
      {truncated ? (
        <p className="text-muted-foreground text-sm" role="note">
          Mostrando os {USER_LIST_LIMIT} primeiros resultados. Refine a busca
          para ver os demais.
        </p>
      ) : null}
      <UsersTable
        rows={rows}
        assignableRoles={assignableRoles}
        timeZone={timeZone}
        filtered={filtered}
      />
    </PageContainer>
  );
}
