"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { ProjectPriorityBadge } from "@/components/projects/project-badges";
import { SelectTaskCheckbox } from "@/components/tasks/batch-selection";
import {
  AssigneeCell,
  AssigneeValue,
  DueDateCell,
  LabelsCell,
  PriorityCell,
  StatusCell,
} from "@/components/tasks/cell-editors";
import { FieldCell } from "@/components/tasks/field-cells";
import { LabelChips } from "@/components/tasks/label-chip";
import { StatusBadge } from "@/components/tasks/status-badge";
import {
  SprintBadge,
  TaskFlags,
  TaskNumber,
} from "@/components/tasks/task-badges";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatDateOnly } from "@/lib/dates";
import { formatTaskNumber } from "@/lib/tasks";
import type { ListColumn } from "@/server/tasks/list-columns";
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
      className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 inline-flex size-7 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-3 focus-visible:ring-inset"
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

/** R7: dia em que foi concluída; só o sistema grava. */
function Completed({ row }: { row: TaskRow }) {
  return row.completedOn ? (
    <span className="tabular-nums">{formatDateOnly(row.completedOn)}</span>
  ) : (
    <span className="text-muted-foreground">—</span>
  );
}

/** Altura da linha pela densidade do contêiner (`data-densidade`, L4): 40 px ou 32 px. */
export const ROW_HEIGHT =
  "group/row hover:bg-row-highlight has-aria-expanded:bg-row-highlight h-10 group-data-[densidade=compacta]/densidade:h-8";

/** Colunas fixas na rolagem horizontal: seleção do lote (40 px) e, ao lado, a coluna Tarefa. */
export const STICKY_CELL =
  "bg-card transition-colors group-hover/row:bg-row-highlight group-has-aria-expanded/row:bg-row-highlight sticky z-10 after:bg-border after:pointer-events-none after:absolute after:inset-y-0 after:right-0 after:w-px";

/** Linha da tabela (desktop) com as subtarefas expansíveis, até dois níveis. Uma tarefa ocupa uma linha. */
export function TaskTableRows({
  row,
  projectId,
  selectable = false,
  columns = [],
}: {
  row: TaskRow;
  projectId: string;
  selectable?: boolean;
  /** Campos personalizados do projeto, uma coluna cada (R3). */
  columns?: ListColumn[];
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <TableRow data-depth={row.depth} className={ROW_HEIGHT}>
        {selectable ? (
          <TableCell className={cn(STICKY_CELL, "left-0 w-10 min-w-10 py-0")}>
            <SelectTaskCheckbox row={row} />
          </TableCell>
        ) : null}
        <TableCell
          className={cn(
            STICKY_CELL,
            selectable ? "left-10" : "left-0",
            "max-w-md py-0",
          )}
        >
          <div
            className={cn(
              "flex min-w-0 items-center gap-2 overflow-hidden",
              INDENT[row.depth],
            )}
          >
            <Toggle
              row={row}
              expanded={expanded}
              onToggle={() => setExpanded((value) => !value)}
            />
            <TaskNumber number={row.number} className="shrink-0" />
            <Link
              href={`/projetos/${projectId}/tarefas/${row.number}`}
              scroll={false}
              data-tarefa={row.number}
              title={row.title}
              className={cn(
                "min-w-32 truncate font-medium focus-visible:ring-inset",
                linkClass,
              )}
            >
              {row.title}
            </Link>
            <span className="flex shrink-0 items-center gap-2 empty:hidden">
              <TaskFlags
                overdue={row.overdue}
                completedLate={row.completedLate}
                blocked={row.blocked}
                waiting={row.waiting}
                dueAfterSprintEnd={row.dueAfterSprintEnd}
                addedAfterStart={row.addedAfterStart}
              />
              {row.depth === 0 && row.sprint ? (
                <SprintBadge name={row.sprint.name} />
              ) : null}
            </span>
            {row.can.labels ? (
              <LabelsCell row={row} />
            ) : (
              <LabelChips
                labels={row.labels}
                label={`Etiquetas de ${formatTaskNumber(row.number)}`}
                className="max-w-1/3 min-w-0 flex-nowrap overflow-hidden"
              />
            )}
          </div>
        </TableCell>
        <TableCell className="py-0">
          {row.can.progress ? (
            <StatusCell row={row} />
          ) : (
            <StatusBadge name={row.status.name} color={row.status.color} />
          )}
        </TableCell>
        <TableCell className="py-0">
          {row.can.update ? (
            <AssigneeCell row={row} />
          ) : (
            <AssigneeValue name={row.assignee?.name ?? null} />
          )}
        </TableCell>
        <TableCell className="py-0">
          {row.can.update ? (
            <PriorityCell row={row} />
          ) : (
            <ProjectPriorityBadge priority={row.priority} />
          )}
        </TableCell>
        <TableCell className="py-0">
          {row.can.update ? <DueDateCell row={row} /> : <Due row={row} />}
        </TableCell>
        <TableCell className="py-0">
          <Completed row={row} />
        </TableCell>
        {columns.map((column) => (
          <TableCell
            key={column.id}
            className={cn("py-0", column.type === "NUMBER" && "text-right")}
          >
            <FieldCell row={row} column={column} />
          </TableCell>
        ))}
      </TableRow>
      {expanded
        ? row.subtasks.map((subtask) => (
            <TaskTableRows
              key={subtask.id}
              row={subtask}
              projectId={projectId}
              selectable={selectable}
              columns={columns}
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
            scroll={false}
            data-tarefa={row.number}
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
          completedLate={row.completedLate}
          blocked={row.blocked}
          waiting={row.waiting}
          dueAfterSprintEnd={row.dueAfterSprintEnd}
          addedAfterStart={row.addedAfterStart}
        />
        {row.depth === 0 && row.sprint ? (
          <SprintBadge name={row.sprint.name} />
        ) : null}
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
