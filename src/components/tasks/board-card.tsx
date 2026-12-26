"use client";

import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import type { DragEvent } from "react";
import { cn } from "cn";
import { ProjectPriorityBadge } from "@/components/projects/project-badges";
import { LabelChips } from "@/components/tasks/label-chip";
import {
  SprintBadge,
  TaskFlags,
  TaskNumber,
} from "@/components/tasks/task-badges";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDateOnly } from "@/lib/dates";
import { formatTaskNumber } from "@/lib/tasks";
import type { TaskRow, TaskStatusRef } from "@/server/tasks/queries";

const countLabel = (count: number) =>
  count === 1 ? "1 subtarefa" : `${count} subtarefas`;

/**
 * Cartão do quadro (L7): número, título (abre o painel), prioridade, responsável, vencimento e contadores.
 * Com `movable`, arrasta por eventos nativos e tem o menu "Mover para…", a alternativa sem arrastar (WCAG 2.5.7).
 */
export function BoardCard({
  row,
  projectId,
  movable,
  statuses,
  onMove,
  onDragStart,
  onDragEnd,
}: {
  row: TaskRow;
  projectId: string;
  /** Quem pode mudar o andamento, com o quadro agrupado por status. */
  movable: boolean;
  /** Os outros status do fluxo, destinos do menu. */
  statuses: TaskStatusRef[];
  onMove: (row: TaskRow, statusId: string) => void;
  onDragStart: (event: DragEvent<HTMLLIElement>, row: TaskRow) => void;
  onDragEnd: () => void;
}) {
  const number = formatTaskNumber(row.number);
  return (
    <li
      draggable={movable}
      onDragStart={movable ? (event) => onDragStart(event, row) : undefined}
      onDragEnd={movable ? onDragEnd : undefined}
      className={cn(
        "bg-card grid gap-2 rounded-lg border p-3",
        movable && "cursor-grab active:cursor-grabbing",
      )}
    >
      <div className="flex items-start gap-1">
        <div className="grid min-w-0 flex-1 gap-0.5">
          <TaskNumber number={row.number} />
          <Link
            href={`/projetos/${projectId}/tarefas/${row.number}`}
            scroll={false}
            draggable={false}
            data-tarefa={row.number}
            className="hover:text-primary focus-visible:ring-ring/50 rounded-sm font-medium break-words underline-offset-4 outline-none hover:underline focus-visible:ring-3"
          >
            {row.title}
          </Link>
        </div>
        {movable ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Mover ${number} para…`}
              >
                <MoreHorizontal aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel>Mover para…</DropdownMenuLabel>
              {statuses
                .filter((status) => status.id !== row.status.id)
                .map((status) => (
                  <DropdownMenuItem
                    key={status.id}
                    onSelect={() => onMove(row, status.id)}
                  >
                    {status.name}
                  </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ProjectPriorityBadge priority={row.priority} />
        <TaskFlags
          overdue={row.overdue}
          completedLate={row.completedLate}
          blocked={row.blocked}
          waiting={row.waiting}
          dueAfterSprintEnd={row.dueAfterSprintEnd}
          addedAfterStart={row.addedAfterStart}
        />
        {row.sprint ? <SprintBadge name={row.sprint.name} /> : null}
      </div>
      <LabelChips labels={row.labels} label={`Etiquetas de ${number}`} />
      <p className="text-muted-foreground flex flex-wrap gap-x-2 text-sm">
        <span>{row.assignee?.name ?? "Sem responsável"}</span>
        {row.dueDate ? (
          <span>
            vence em{" "}
            <span className="text-foreground tabular-nums">
              {formatDateOnly(row.dueDate)}
            </span>
          </span>
        ) : null}
        {row.subtasks.length > 0 ? (
          <span>{countLabel(row.subtasks.length)}</span>
        ) : null}
      </p>
    </li>
  );
}
