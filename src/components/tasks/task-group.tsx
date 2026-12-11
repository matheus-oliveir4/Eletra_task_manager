"use client";

import {
  Calendar,
  CalendarCheck,
  ChevronDown,
  CircleDashed,
  Flag,
  User,
} from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { SelectGroupCheckbox } from "@/components/tasks/batch-selection";
import { FIELD_TYPE_ICONS } from "@/components/tasks/field-type-icons";
import { NewColumnButton } from "@/components/tasks/new-column-dialog";
import { QuickCreate } from "@/components/tasks/quick-create";
import {
  STICKY_CELL,
  TaskCard,
  TaskTableRows,
} from "@/components/tasks/task-row";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatFieldNumber } from "@/lib/custom-fields";
import type { ListColumn } from "@/server/tasks/list-columns";
import type { TaskGroup } from "@/server/tasks/queries";

/** Colunas depois de Tarefa, com o ícone do protótipo. */
const COLUMNS = [
  { name: "Status", Icon: CircleDashed },
  { name: "Responsável", Icon: User },
  { name: "Prioridade", Icon: Flag },
  { name: "Vencimento", Icon: Calendar },
  { name: "Conclusão", Icon: CalendarCheck },
];

const countLabel = (count: number) =>
  count === 1 ? "1 tarefa" : `${count} tarefas`;

/**
 * Um grupo da lista (L3, L4): cabeçalho com recolher, quantidade e progresso; tabela no desktop e cartões no
 * celular; criação rápida no rodapé quando `footerCreate`. Recolher só esconde o conteúdo (atributo `hidden`):
 * as linhas continuam montadas e a seleção do lote não se perde.
 */
export function TaskGroupSection({
  projectId,
  group,
  selectable,
  footerCreate,
  columns = [],
  sums = {},
  canConfigureFields = false,
}: {
  projectId: string;
  group: TaskGroup;
  selectable: boolean;
  /** Mostra a criação rápida no rodapé, ligada à lista do grupo. */
  footerCreate: boolean;
  /** Campos personalizados (R3) e a soma de cada coluna de número neste grupo. */
  columns?: ListColumn[];
  sums?: Record<string, string>;
  /** R4: o "+" no fim do cabeçalho, para quem administra o projeto. */
  canConfigureFields?: boolean;
}) {
  const [open, setOpen] = useState(true);
  const headingId = `grupo-${group.key}`;
  const contentId = `conteudo-${group.key}`;
  const hasSums = columns.some((column) => column.type === "NUMBER");
  const done = group.rows.filter(
    (row) => row.status.category === "DONE",
  ).length;
  return (
    <section
      aria-labelledby={headingId}
      className="grid grid-cols-[minmax(0,1fr)] gap-2"
    >
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-expanded={open}
          aria-controls={contentId}
          aria-label={`Grupo ${group.label}`}
          onClick={() => setOpen((value) => !value)}
          className="aria-expanded:hover:bg-muted aria-expanded:bg-transparent"
        >
          <ChevronDown
            className={cn(
              "size-4 motion-safe:transition-transform",
              !open && "-rotate-90",
            )}
            aria-hidden
          />
        </Button>
        {selectable ? (
          <SelectGroupCheckbox rows={group.rows} label={group.label} />
        ) : null}
        <h2
          id={headingId}
          tabIndex={-1}
          className="font-display focus-visible:ring-ring/50 flex items-baseline gap-2 rounded-sm text-lg font-semibold outline-none focus-visible:ring-3"
        >
          {group.label}
          <span className="text-muted-foreground text-sm font-normal">
            {countLabel(group.rows.length)}
          </span>
        </h2>
        <span className="text-muted-foreground text-sm tabular-nums">
          {done} de {group.rows.length} concluídas
        </span>
      </div>
      <div
        id={contentId}
        hidden={!open}
        className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2"
      >
        <div className="bg-card hidden min-w-0 rounded-lg border md:block">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {selectable ? (
                  <TableHead
                    className={cn(STICKY_CELL, "left-0 w-10 min-w-10")}
                  >
                    <span className="sr-only">Seleção</span>
                  </TableHead>
                ) : null}
                <TableHead
                  className={cn(STICKY_CELL, selectable ? "left-10" : "left-0")}
                >
                  Tarefa
                </TableHead>
                {COLUMNS.map(({ name, Icon }) => (
                  <TableHead key={name}>
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className="size-3.5" aria-hidden />
                      {name}
                    </span>
                  </TableHead>
                ))}
                {columns.map((column) => {
                  const Icon = FIELD_TYPE_ICONS[column.type];
                  return (
                    <TableHead
                      key={column.id}
                      className={cn(column.type === "NUMBER" && "text-right")}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Icon className="size-3.5 shrink-0" aria-hidden />
                        {column.name}
                      </span>
                    </TableHead>
                  );
                })}
                {canConfigureFields ? (
                  <TableHead className="w-10">
                    <NewColumnButton projectId={projectId} />
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {group.rows.map((row) => (
                <TaskTableRows
                  key={row.id}
                  row={row}
                  projectId={projectId}
                  selectable={selectable}
                  columns={columns}
                />
              ))}
            </TableBody>
            {footerCreate || hasSums ? (
              // D3: "Nova tarefa" e as somas na mesma linha, no fim da tabela.
              <TableFooter className="bg-transparent">
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={selectable ? 2 : 1}
                    className={cn(STICKY_CELL, "left-0 py-1")}
                  >
                    {footerCreate ? (
                      <QuickCreate
                        projectId={projectId}
                        group={{ id: group.key, name: group.label }}
                        idSuffix="-tabela"
                      />
                    ) : null}
                  </TableCell>
                  <TableCell colSpan={COLUMNS.length} />
                  {columns.map((column) => (
                    <TableCell
                      key={column.id}
                      className="py-1 text-right tabular-nums"
                    >
                      {column.type === "NUMBER" ? (
                        <span>
                          <span className="sr-only">
                            Soma de {column.name}:{" "}
                          </span>
                          <span aria-hidden>Σ </span>
                          {formatFieldNumber(sums[column.id] ?? "0")}
                        </span>
                      ) : null}
                    </TableCell>
                  ))}
                </TableRow>
              </TableFooter>
            ) : null}
          </Table>
        </div>
        <ul className="grid gap-3 md:hidden" aria-label={group.label}>
          {group.rows.map((row) => (
            <TaskCard
              key={row.id}
              row={row}
              projectId={projectId}
              selectable={selectable}
            />
          ))}
        </ul>
        {footerCreate ? (
          // No celular não há tabela: a criação fica abaixo dos cartões.
          <div className="md:hidden">
            <QuickCreate
              projectId={projectId}
              group={{ id: group.key, name: group.label }}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
