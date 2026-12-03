"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { ProjectPriorityBadge } from "@/components/projects/project-badges";
import { SelectTaskCheckbox } from "@/components/tasks/batch-selection";
import { LabelChips } from "@/components/tasks/label-chip";
import { StatusBadge } from "@/components/tasks/status-badge";
import { TaskFlags, TaskNumber } from "@/components/tasks/task-badges";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatDateOnly } from "@/lib/dates";
import { formatTaskNumber } from "@/lib/tasks";
import type { TaskRow } from "@/server/tasks/queries";

const linkClass =
  "hover:text-primary underline-offset-4 hover:underline focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-3";

/** Recuo das subtarefas na tabela, por profundidade (D1: 0 a 2). */
const INDENT = ["", "ps-6", "ps-12"];

const countLabel = (count: number) =>
  count === 1 ? "1 subtarefa" : `${count} subtarefas`;

function Toggle({
  row,
  expanded,
  onToggle,
}: {
  row: TaskRow;
  expanded: boolean;
  onToggle: () => void;
}) {
  if (row.subtasks.length === 0)
    return <span className="inline-block size-7 shrink-0" aria-hidden />;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-label={`${expanded ? "Ocultar" : "Mostrar"} ${countLabel(row.subtasks.length)} de ${formatTaskNumber(row.number)}`}
      className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 inline-flex size-7 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-3"
    >
      <ChevronRight
        className={cn(
          "size-4 motion-safe:transition-transform",
          expanded && "rotate-90",
        )}
        aria-hidden
      />
    </button>
  );
}

function Due({ row }: { row: TaskRow }) {
  return row.dueDate ? (
    <span className="tabular-nums">{formatDateOnly(row.dueDate)}</span>
  ) : (
    <span className="text-muted-foreground">—</span>
  );
}

/** Linha da tabela (desktop) com as subtarefas expansíveis, até dois níveis. */
export function TaskTableRows({
  row,
  projectId,
  selectable = false,
}: {
  row: TaskRow;
  projectId: string;
  selectable?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <TableRow data-depth={row.depth}>
        {selectable ? (
          <TableCell className="w-10 align-top">
            <div className="flex h-7 items-center">
              <SelectTaskCheckbox row={row} />
            </div>
          </TableCell>
        ) : null}
        <TableCell className="max-w-md whitespace-normal">
          <div className={cn("flex items-start gap-1", INDENT[row.depth])}>
            <Toggle
              row={row}
              expanded={expanded}
              onToggle={() => setExpanded((value) => !value)}
            />
            <div className="grid min-w-0 gap-0.5 pt-1">
              <TaskNumber number={row.number} />
              <Link
                href={`/projetos/${projectId}/tarefas/${row.number}`}
                className={cn("font-medium break-words", linkClass)}
              >
                {row.title}
              </Link>
              {row.labels.length > 0 ? (
                <div className="pt-1">
                  <LabelChips
                    labels={row.labels}
                    label={`Etiquetas de ${formatTaskNumber(row.number)}`}
                  />
                </div>
              ) : null}
            </div>
          </div>
        </TableCell>
        <TableCell>
          <StatusBadge name={row.status.name} color={row.status.color} />
        </TableCell>
        <TableCell>
          {row.assignee?.name ?? (
            <span className="text-muted-foreground">Sem responsável</span>
          )}
        </TableCell>
        <TableCell>
          <ProjectPriorityBadge priority={row.priority} />
        </TableCell>
        <TableCell>
          <div className="grid justify-items-start gap-1">
            <Due row={row} />
            <TaskFlags
              overdue={row.overdue}
              blocked={row.blocked}
              waiting={row.waiting}
            />
          </div>
        </TableCell>
      </TableRow>
      {expanded
        ? row.subtasks.map((subtask) => (
            <TaskTableRows
              key={subtask.id}
              row={subtask}
              projectId={projectId}
              selectable={selectable}
            />
          ))
        : null}
    </>
  );
}

/** Cartão (celular) com as subtarefas expansíveis. */
export function TaskCard({
  row,
  projectId,
  nested = false,
  selectable = false,
}: {
  row: TaskRow;
  projectId: string;
  /** Subtarefa aberta dentro de outro cartão: só um recuo com borda. */
  nested?: boolean;
  selectable?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <li
      className={cn(
        "grid gap-2",
        nested ? "border-l-2 pl-3" : "bg-card rounded-lg border p-4",
      )}
    >
      <div className="flex items-start gap-1">
        {selectable ? (
          <div className="flex h-7 items-center pe-2">
            <SelectTaskCheckbox row={row} />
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
        <Toggle
          row={row}
          expanded={expanded}
          onToggle={() => setExpanded((value) => !value)}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge name={row.status.name} color={row.status.color} />
        <ProjectPriorityBadge priority={row.priority} />
        <TaskFlags
          overdue={row.overdue}
          blocked={row.blocked}
          waiting={row.waiting}
        />
      </div>
      <LabelChips
        labels={row.labels}
        label={`Etiquetas de ${formatTaskNumber(row.number)}`}
      />
      <p className="text-muted-foreground text-sm">
        {row.assignee?.name ?? "Sem responsável"}
        {row.dueDate ? (
          <>
            {" · vence em "}
            <span className="text-foreground tabular-nums">
              {formatDateOnly(row.dueDate)}
            </span>
          </>
        ) : null}
      </p>
      {expanded ? (
        <ul
          className="grid gap-3 pt-1"
          aria-label={`Subtarefas de ${formatTaskNumber(row.number)}`}
        >
          {row.subtasks.map((subtask) => (
            <TaskCard
              key={subtask.id}
              row={subtask}
              projectId={projectId}
              nested
              selectable={selectable}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
