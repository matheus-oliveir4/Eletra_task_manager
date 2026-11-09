import { Users } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/dates";
import { ROLE_LABELS, type AssignableRole } from "@/lib/roles";
import type { UserRow } from "@/server/users/queries";
import { LinkStatusBadge, UserStatusBadge } from "./status-badges";
import { UserRowActions } from "./user-row-actions";

type Props = {
  rows: UserRow[];
  assignableRoles: AssignableRole[];
  timeZone: string;
  filtered: boolean;
};

export function UsersTable({
  rows,
  assignableRoles,
  timeZone,
  filtered,
}: Props) {
  if (rows.length === 0)
    return (
      <EmptyState
        icon={Users}
        title={
          filtered ? "Nenhum usuário encontrado" : "Nenhum usuário cadastrado"
        }
        description={
          filtered
            ? "Tente outro termo ou limpe os filtros."
            : "Cadastre a primeira pessoa com o botão Novo usuário."
        }
      />
    );
  return (
    <>
      <div className="hidden rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Matrícula</TableHead>
              <TableHead>Papel</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead>Cadastro</TableHead>
              <TableHead>
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((user) => (
              <TableRow key={user.id}>
                <TableCell className="font-medium">
                  <div className="grid gap-0.5">
                    {user.name}
                    {user.latestLink ? (
                      <LinkStatusBadge
                        purpose={user.latestLink.purpose}
                        status={user.latestLink.status}
                      />
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="tabular-nums">{user.matricula}</TableCell>
                <TableCell>{ROLE_LABELS[user.role]}</TableCell>
                <TableCell>
                  <UserStatusBadge status={user.status} />
                </TableCell>
                <TableCell className="tabular-nums">
                  {formatDate(user.createdAt, timeZone)}
                </TableCell>
                <TableCell className="text-right">
                  {user.canManage ? (
                    <UserRowActions
                      user={user}
                      assignableRoles={assignableRoles}
                      timeZone={timeZone}
                    />
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="grid gap-3 md:hidden" aria-label="Usuários">
        {rows.map((user) => (
          <li
            key={user.id}
            className="bg-card flex items-start justify-between gap-3 rounded-lg border p-4"
          >
            <div className="grid min-w-0 gap-1">
              <p className="truncate font-medium">{user.name}</p>
              <p className="text-muted-foreground text-sm">
                <span className="tabular-nums">{user.matricula}</span> ·{" "}
                {ROLE_LABELS[user.role]}
              </p>
              <UserStatusBadge status={user.status} />
              {user.latestLink ? (
                <LinkStatusBadge
                  purpose={user.latestLink.purpose}
                  status={user.latestLink.status}
                />
              ) : null}
            </div>
            {user.canManage ? (
              <UserRowActions
                user={user}
                assignableRoles={assignableRoles}
                timeZone={timeZone}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}
