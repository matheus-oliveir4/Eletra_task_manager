import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EntityRowActions } from "./entity-row-actions";
import { EntityStateBadge } from "./entity-state-badge";
import { ORG_KINDS, type OrgEntity, type OrgKind } from "./org-kinds";

export type EntityRow = OrgEntity & { count: number };

type Props = {
  kind: OrgKind;
  rows: EntityRow[];
  timeZone: string;
  label: string;
  countHeader: string;
  empty: { icon: LucideIcon; title: string; description: string };
};

/** Lista de equipes ou espaços: tabela no desktop e cartões no celular. */
export function EntityTable({
  kind,
  rows,
  timeZone,
  label,
  countHeader,
  empty,
}: Props) {
  const config = ORG_KINDS[kind];
  if (rows.length === 0) return <EmptyState {...empty} />;
  const href = (row: EntityRow) => `${config.basePath}/${row.id}`;
  return (
    <>
      <div className="hidden rounded-lg border md:block">
        <Table aria-label={label}>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>{countHeader}</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead>
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="max-w-md">
                  <div className="grid gap-0.5">
                    <Link
                      href={href(row)}
                      className="font-medium underline-offset-4 hover:underline focus-visible:underline"
                    >
                      {row.name}
                    </Link>
                    {row.description ? (
                      <span className="text-muted-foreground truncate text-sm">
                        {row.description}
                      </span>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="tabular-nums">
                  {config.countLabel(row.count)}
                </TableCell>
                <TableCell>
                  <EntityStateBadge kind={kind} inactive={row.inactive} />
                </TableCell>
                <TableCell className="text-right">
                  <EntityRowActions
                    kind={kind}
                    entity={row}
                    timeZone={timeZone}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="grid gap-3 md:hidden" aria-label={label}>
        {rows.map((row) => (
          <li
            key={row.id}
            className="bg-card flex items-start justify-between gap-3 rounded-lg border p-4"
          >
            <div className="grid min-w-0 gap-1">
              <Link
                href={href(row)}
                className="truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
              >
                {row.name}
              </Link>
              {row.description ? (
                <p className="text-muted-foreground line-clamp-2 text-sm">
                  {row.description}
                </p>
              ) : null}
              <p className="text-muted-foreground text-sm tabular-nums">
                {config.countLabel(row.count)}
              </p>
              <EntityStateBadge kind={kind} inactive={row.inactive} />
            </div>
            <EntityRowActions kind={kind} entity={row} timeZone={timeZone} />
          </li>
        ))}
      </ul>
    </>
  );
}
