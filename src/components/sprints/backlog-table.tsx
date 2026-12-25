"use client";

import { Inbox, SearchX, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { cn } from "cn";
import { EmptyState } from "@/components/feedback/empty-state";
import { ProjectPriorityBadge } from "@/components/projects/project-badges";
import {
  AddToSprintMenu,
  type SprintOption,
} from "@/components/sprints/add-to-sprint-menu";
import { BacklogRowActions } from "@/components/sprints/backlog-row-actions";
import { DensityScope } from "@/components/tasks/density-scope";
import { TaskNumber } from "@/components/tasks/task-badges";
import { ROW_HEIGHT, STICKY_CELL } from "@/components/tasks/task-row";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BACKLOG_FLAG_LABELS } from "@/lib/backlog-filter-chips";
import { formatTaskNumber, minutesToHours } from "@/lib/tasks";
import type { BacklogRow } from "@/server/sprints/queries";

const linkClass =
  "hover:text-primary underline-offset-4 hover:underline focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-3";

const countText = (count: number) =>
  count === 1 ? "1 tarefa selecionada" : `${count} tarefas selecionadas`;

/** Marcas "Sem …" com texto e ícone: a cor só reforça (WCAG 1.4.1). */
function Flags({ flags }: { flags: BacklogRow["flags"] }) {
  const active = (Object.keys(flags) as Array<keyof typeof flags>).filter(
    (key) => flags[key],
  );
  if (active.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {active.map((key) => (
        <Badge
          key={key}
          variant="outline"
          className="bg-warning/20 text-foreground border-warning/50"
        >
          <TriangleAlert className="size-3.5" aria-hidden />
          {BACKLOG_FLAG_LABELS[key]}
        </Badge>
      ))}
    </span>
  );
}

const Estimate = ({ minutes }: { minutes: number | null }) =>
  minutes === null ? (
    <span className="text-muted-foreground">—</span>
  ) : (
    <span className="tabular-nums">{minutesToHours(minutes)} h</span>
  );

/**
 * Backlog (R2): tarefas fora de sprint, na ordem do planejamento. Tabela de uma linha por tarefa no desktop (L4) e
 * cartões no celular (L9). Quem pode planejar seleciona linhas para incluí-las numa sprint e reordena pelo menu.
 */
export function BacklogTable({
  projectId,
  rows,
  sprints,
  canPlan,
  filtered,
}: {
  projectId: string;
  rows: BacklogRow[];
  sprints: SprintOption[];
  canPlan: boolean;
  /** Há filtro ativo: a posição na tela não é a do backlog inteiro, então não se reordena. */
  filtered: boolean;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  // Linhas que saíram do backlog (incluídas em sprint, por exemplo) deixam a seleção.
  const selected = picked.filter((id) => rows.some((row) => row.id === id));
  const clear = useCallback(() => setPicked([]), []);
  const toggle = (id: string, checked: boolean) =>
    setPicked((current) =>
      checked
        ? [...new Set([...current, id])]
        : current.filter((other) => other !== id),
    );
  const allSelected = rows.length > 0 && selected.length === rows.length;

  if (rows.length === 0)
    return filtered ? (
      <EmptyState
        icon={SearchX}
        title="Nenhuma tarefa encontrada"
        description="Nenhuma demanda do backlog atende aos filtros. Limpe os filtros para ver todas."
      />
    ) : (
      <div className="grid justify-items-center gap-4">
        <EmptyState
          icon={Inbox}
          title="Nenhuma demanda fora de sprint"
          description="Tarefas abertas que não estão em nenhuma sprint aparecem aqui, na ordem em que serão planejadas."
        />
        {canPlan ? (
          <Button asChild>
            <Link href={`/projetos/${projectId}/tarefas/nova`}>
              Nova tarefa
            </Link>
          </Button>
        ) : null}
      </div>
    );

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      {canPlan && selected.length > 0 ? (
        <div
          role="status"
          className="bg-muted/60 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2"
        >
          <span className="text-sm font-medium">
            {countText(selected.length)}
          </span>
          <AddToSprintMenu
            sprints={sprints}
            taskIds={selected}
            onDone={clear}
          />
          <Button type="button" variant="ghost" onClick={clear}>
            Limpar seleção
          </Button>
        </div>
      ) : null}
      <DensityScope>
        <div className="bg-card hidden min-w-0 rounded-lg border md:block">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {canPlan ? (
                  <TableHead
                    className={cn(STICKY_CELL, "left-0 w-10 min-w-10")}
                  >
                    <Checkbox
                      aria-label="Selecionar todas as tarefas"
                      checked={
                        allSelected
                          ? true
                          : selected.length > 0
                            ? "indeterminate"
                            : false
                      }
                      onCheckedChange={(checked) =>
                        setPicked(checked === true ? rows.map((r) => r.id) : [])
                      }
                    />
                  </TableHead>
                ) : null}
                <TableHead
                  className={cn(STICKY_CELL, canPlan ? "left-10" : "left-0")}
                >
                  Tarefa
                </TableHead>
                <TableHead>Prioridade</TableHead>
                <TableHead>Responsável</TableHead>
                <TableHead className="text-right">Estimativa</TableHead>
                <TableHead>Marcadores</TableHead>
                {canPlan ? (
                  <TableHead className="w-10">
                    <span className="sr-only">Ações</span>
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => (
                <TableRow key={row.id} className={ROW_HEIGHT}>
                  {canPlan ? (
                    <TableCell
                      className={cn(STICKY_CELL, "left-0 w-10 min-w-10 py-0")}
                    >
                      <Checkbox
                        aria-label={`Selecionar ${formatTaskNumber(row.number)}`}
                        checked={selected.includes(row.id)}
                        onCheckedChange={(checked) =>
                          toggle(row.id, checked === true)
                        }
                      />
                    </TableCell>
                  ) : null}
                  <TableCell
                    className={cn(
                      STICKY_CELL,
                      canPlan ? "left-10" : "left-0",
                      "max-w-md py-0",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2 overflow-hidden">
                      <TaskNumber number={row.number} className="shrink-0" />
                      <Link
                        href={`/projetos/${projectId}/tarefas/${row.number}`}
                        data-tarefa={row.number}
                        title={row.title}
                        className={cn(
                          "min-w-32 truncate font-medium focus-visible:ring-inset",
                          linkClass,
                        )}
                      >
                        {row.title}
                      </Link>
                    </div>
                  </TableCell>
                  <TableCell className="py-0">
                    <ProjectPriorityBadge priority={row.priority} />
                  </TableCell>
                  <TableCell className="py-0">
                    {row.assignee ? (
                      row.assignee.name
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="py-0 text-right">
                    <Estimate minutes={row.estimateMinutes} />
                  </TableCell>
                  <TableCell className="py-0">
                    <Flags flags={row.flags} />
                  </TableCell>
                  {canPlan ? (
                    <TableCell className="py-0">
                      <BacklogRowActions
                        projectId={projectId}
                        taskId={row.id}
                        number={row.number}
                        first={index === 0}
                        last={index === rows.length - 1}
                        filtered={filtered}
                      />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <ul className="grid gap-3 md:hidden" aria-label="Backlog">
          {rows.map((row, index) => (
            <li
              key={row.id}
              className="bg-card grid gap-2 rounded-lg border p-4"
            >
              <div className="flex items-start gap-2">
                {canPlan ? (
                  <div className="flex h-7 items-center">
                    <Checkbox
                      aria-label={`Selecionar ${formatTaskNumber(row.number)}`}
                      checked={selected.includes(row.id)}
                      onCheckedChange={(checked) =>
                        toggle(row.id, checked === true)
                      }
                    />
                  </div>
                ) : null}
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <TaskNumber number={row.number} />
                  <Link
                    href={`/projetos/${projectId}/tarefas/${row.number}`}
                    className={cn("font-medium break-words", linkClass)}
                  >
                    {row.title}
                  </Link>
                </div>
                {canPlan ? (
                  <BacklogRowActions
                    projectId={projectId}
                    taskId={row.id}
                    number={row.number}
                    first={index === 0}
                    last={index === rows.length - 1}
                    filtered={filtered}
                  />
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ProjectPriorityBadge priority={row.priority} />
                <Flags flags={row.flags} />
              </div>
              {row.assignee || row.estimateMinutes !== null ? (
                <p className="text-muted-foreground text-sm">
                  {[
                    row.assignee?.name,
                    row.estimateMinutes !== null
                      ? `${minutesToHours(row.estimateMinutes)} h`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </DensityScope>
    </div>
  );
}
