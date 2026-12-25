import { Zap } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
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
import { minutesToHours } from "@/lib/tasks";
import type { SprintRow } from "@/server/sprints/queries";

function Progress({ sprint }: { sprint: SprintRow }) {
  const { done, total } = sprint.counts;
  return (
    <div className="grid min-w-32 gap-1">
      <span className="text-sm tabular-nums">
        {done} de {total} concluídas
      </span>
      <span
        aria-hidden
        className="bg-muted block h-1.5 overflow-hidden rounded-full"
      >
        <span
          className="bg-primary block h-full"
          style={{ width: total ? `${Math.round((done / total) * 100)}%` : 0 }}
        />
      </span>
    </div>
  );
}

const Estimate = ({ minutes }: { minutes: number | null }) =>
  minutes === null ? (
    <span className="text-muted-foreground">—</span>
  ) : (
    <span className="tabular-nums">{minutesToHours(minutes)} h</span>
  );

/** Sprints do projeto (mais recentes primeiro): tabela no desktop e cartões no celular (L4, L9). */
export function SprintList({
  sprints,
  canCreate,
  now = new Date(),
}: {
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
                  <span className="block truncate" title={sprint.name}>
                    {sprint.name}
                  </span>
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
                  <Progress sprint={sprint} />
                </TableCell>
                <TableCell className="py-0 text-right">
                  <Estimate minutes={sprint.estimateMinutes} />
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
            <p className="font-medium break-words">{sprint.name}</p>
            <SprintStatusBadge
              status={sprint.status}
              overdue={sprint.overdue}
            />
            <p className="text-muted-foreground text-sm tabular-nums">
              {period(sprint)}
            </p>
            <p className="text-muted-foreground text-sm">{sprint.owner.name}</p>
            <Progress sprint={sprint} />
          </li>
        ))}
      </ul>
    </>
  );
}
