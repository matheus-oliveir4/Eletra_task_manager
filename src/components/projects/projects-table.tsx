import { Archive, FolderKanban, SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateOnly } from "@/lib/dates";
import type { ProjectRow } from "@/server/projects/queries";
import { ProjectPriorityBadge, ProjectStatusBadge } from "./project-badges";

type Props = {
  rows: ProjectRow[];
  filtered: boolean;
  archived: boolean;
  canCreate: boolean;
};

function Empty({ filtered, archived, canCreate }: Omit<Props, "rows">) {
  if (filtered)
    return (
      <EmptyState
        icon={SearchX}
        title="Nenhum projeto encontrado"
        description="Tente outro termo ou limpe os filtros."
      />
    );
  if (archived)
    return (
      <EmptyState
        icon={Archive}
        title="Nenhum projeto arquivado"
        description="Projetos arquivados aparecem aqui e podem ser restaurados por quem os administra."
      />
    );
  return (
    <EmptyState
      icon={FolderKanban}
      title="Nenhum projeto ainda"
      description={
        canCreate
          ? "Crie o primeiro com o botão Novo projeto."
          : "Quando alguém compartilhar um projeto com você, ele aparece aqui."
      }
    />
  );
}

const location = (row: ProjectRow) =>
  row.folder ? `${row.space.name} / ${row.folder.name}` : row.space.name;

const linkClass =
  "hover:text-primary underline-offset-4 hover:underline focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-3";

export function ProjectsTable({ rows, ...empty }: Props) {
  if (rows.length === 0) return <Empty {...empty} />;
  return (
    <>
      <div className="hidden rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Projeto</TableHead>
              <TableHead>Espaço</TableHead>
              <TableHead>Gestor</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead>Prioridade</TableHead>
              <TableHead>Término previsto</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="max-w-72 font-medium whitespace-normal">
                  <Link href={`/projetos/${row.id}`} className={linkClass}>
                    {row.name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {location(row)}
                </TableCell>
                <TableCell>{row.manager.name}</TableCell>
                <TableCell>
                  <ProjectStatusBadge status={row.status} />
                </TableCell>
                <TableCell>
                  <ProjectPriorityBadge priority={row.priority} />
                </TableCell>
                <TableCell className="tabular-nums">
                  {row.plannedEnd ? (
                    formatDateOnly(row.plannedEnd)
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="grid gap-3 md:hidden" aria-label="Projetos">
        {rows.map((row) => (
          <li key={row.id} className="bg-card grid gap-2 rounded-lg border p-4">
            <Link
              href={`/projetos/${row.id}`}
              className={`font-medium break-words ${linkClass}`}
            >
              {row.name}
            </Link>
            <p className="text-muted-foreground text-sm">
              {location(row)} · {row.manager.name}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <ProjectStatusBadge status={row.status} />
              <ProjectPriorityBadge priority={row.priority} />
            </div>
            {row.plannedEnd ? (
              <p className="text-muted-foreground text-sm">
                Término previsto:{" "}
                <span className="text-foreground tabular-nums">
                  {formatDateOnly(row.plannedEnd)}
                </span>
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}
