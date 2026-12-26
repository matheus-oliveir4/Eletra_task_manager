import { Zap } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { EmptyState } from "@/components/feedback/empty-state";
import {
  SprintEstimate,
  SprintProgress,
} from "@/components/sprints/sprint-progress";
import { SprintStatusBadge } from "@/components/sprints/sprint-status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatSprintPeriod } from "@/lib/sprints";
import type { SprintRow } from "@/server/sprints/queries";

function SprintLink({
  projectId,
  sprint,
  truncate = false,
}: {
  projectId: string;
  sprint: SprintRow;
  truncate?: boolean;
}) {
  return (
    <Link
      href={`/projetos/${projectId}/sprints/${sprint.id}`}
      title={sprint.name}
      className={cn(
        "focus-visible:ring-ring/50 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3",
        truncate && "block truncate",
      )}
    >
      {sprint.name}
    </Link>
  );
}

/** Sprints do projeto (mais recentes primeiro): tabela no desktop e cartões no celular (L4, L9). */
export function SprintList({
  projectId,
  sprints,
  canCreate,
  now = new Date(),
}: {
  projectId: string;
  sprints: SprintRow[];
  canCreate: boolean;
  /** Referência para decidir se o ano aparece no período. */
  now?: Date;
}) {
  if (sprints.length === 0)
    return (
      <EmptyState
        icon={Zap}
        title="Nenhuma sprint ainda"
        description={
          canCreate
            ? "Uma sprint reúne as tarefas de um ciclo de trabalho, com início e fim. Crie a primeira em Nova sprint."
            : "Uma sprint reúne as tarefas de um ciclo de trabalho, com início e fim. Quando alguém criar sprints neste projeto, elas aparecem aqui."
        }
      />
    );
  const period = (sprint: SprintRow) =>
    formatSprintPeriod(sprint.startsAt, sprint.endsAt, sprint.timeZone, now);
  return (
    <>
      <div className="bg-card hidden min-w-0 rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Sprint</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Período</TableHead>
              <TableHead>Responsável</TableHead>
              <TableHead>Progresso</TableHead>
              <TableHead className="text-right">Estimativa</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sprints.map((sprint) => (
              <TableRow key={sprint.id} className="h-10">
                <TableCell className="max-w-xs py-0 font-medium">
                  <SprintLink projectId={projectId} sprint={sprint} truncate />
                </TableCell>
                <TableCell className="py-0">
                  <SprintStatusBadge
                    status={sprint.status}
                    overdue={sprint.overdue}
                  />
                </TableCell>
                <TableCell className="py-0 tabular-nums">
                  {period(sprint)}
                </TableCell>
                <TableCell className="py-0">{sprint.owner.name}</TableCell>
                <TableCell className="py-1.5">
                  <SprintProgress
                    done={sprint.counts.done}
                    total={sprint.counts.total}
                  />
                </TableCell>
                <TableCell className="py-0 text-right">
                  <SprintEstimate minutes={sprint.estimateMinutes} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="grid gap-3 md:hidden" aria-label="Sprints">
        {sprints.map((sprint) => (
          <li
            key={sprint.id}
            className="bg-card grid gap-2 rounded-lg border p-4"
          >
            <p className="font-medium break-words">
              <SprintLink projectId={projectId} sprint={sprint} />
            </p>
            <SprintStatusBadge
              status={sprint.status}
              overdue={sprint.overdue}
            />
            <p className="text-muted-foreground text-sm tabular-nums">
              {period(sprint)}
            </p>
            <p className="text-muted-foreground text-sm">{sprint.owner.name}</p>
            <SprintProgress
              done={sprint.counts.done}
              total={sprint.counts.total}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
