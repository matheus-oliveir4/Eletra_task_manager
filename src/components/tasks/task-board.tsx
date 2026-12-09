"use client";

import { useRouter } from "next/navigation";
import {
  startTransition,
  useMemo,
  useOptimistic,
  useState,
  type DragEvent,
} from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { BoardCard } from "@/components/tasks/board-card";
import { QuickCreate } from "@/components/tasks/quick-create";
import { StatusBadge } from "@/components/tasks/status-badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { BoardColumn } from "@/lib/task-board";
import { changeTaskStatusAction } from "@/server/tasks/actions";
import type { TaskRow, TaskStatusRef } from "@/server/tasks/queries";

const countLabel = (count: number) =>
  count === 1 ? "1 tarefa" : `${count} tarefas`;

type Move = { taskId: string; statusId: string };

/**
 * Quadro (L7): colunas pelo agrupamento, com rolagem horizontal só dentro do contêiner (uma coluna por tela no
 * celular, L9). Por status, arrastar e "Mover para…" chamam `changeTaskStatusAction` com a `version` do cartão; o
 * cartão muda de coluna na hora (otimista) e volta se o servidor recusar, com o aviso do `sonner`. Por lista não
 * há mover (D-L3), só a criação rápida no rodapé.
 */
export function TaskBoard({
  projectId,
  columns,
  statuses,
  movable,
  footerCreate,
}: {
  projectId: string;
  columns: BoardColumn<TaskRow, TaskStatusRef>[];
  statuses: TaskStatusRef[];
  /** Pode mudar o andamento (Editar) e o quadro está agrupado por status. */
  movable: boolean;
  /** Rodapé de criação em cada coluna (só por lista: a action não recebe status). */
  footerCreate: boolean;
}) {
  const router = useRouter();
  // O aviso sai aqui, quando o resultado é conhecido: sucesso e recusa viram toast; conflito recarrega a versão atual.
  const [, formAction, pending] = useSafeAction(async (previous, data) => {
    let result;
    try {
      result = await changeTaskStatusAction(previous, data);
    } catch (error) {
      toast.error("Não foi possível mudar o status. Tente de novo.");
      throw error;
    }
    if (result.status === "success") toast.success(result.message);
    else if (result.status === "error") {
      toast.error(result.message);
      if (result.conflict) router.refresh();
    }
    return result;
  });
  const [moves, addMove] = useOptimistic<Record<string, string>, Move>(
    {},
    (current, move) => ({ ...current, [move.taskId]: move.statusId }),
  );
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const rows = useMemo(
    () => new Map(columns.flatMap((c) => c.rows).map((row) => [row.id, row])),
    [columns],
  );
  const placed = columns.map((column) => ({
    ...column,
    rows: columns
      .flatMap((origin) => origin.rows.map((row) => ({ row, origin })))
      .filter(({ row, origin }) => (moves[row.id] ?? origin.key) === column.key)
      .map(({ row }) => row),
  }));

  function move(row: TaskRow, statusId: string) {
    if (!movable || pending || statusId === (moves[row.id] ?? row.status.id))
      return;
    const data = new FormData();
    data.set("taskId", row.id);
    data.set("version", String(row.version));
    data.set("statusId", statusId);
    startTransition(() => {
      addMove({ taskId: row.id, statusId });
      formAction(data);
    });
  }

  function onDragStart(event: DragEvent<HTMLLIElement>, row: TaskRow) {
    event.dataTransfer.setData("text/plain", row.id);
    event.dataTransfer.effectAllowed = "move";
    setDragging(row.id);
  }

  function onDrop(
    event: DragEvent<HTMLElement>,
    column: BoardColumn<TaskRow, TaskStatusRef>,
  ) {
    event.preventDefault();
    setOver(null);
    setDragging(null);
    const row = rows.get(event.dataTransfer.getData("text/plain"));
    if (row && column.status) move(row, column.status.id);
  }

  return (
    <ScrollArea
      className="min-w-0"
      viewportClassName="snap-x snap-mandatory md:snap-none"
      viewportProps={{ role: "region", "aria-label": "Quadro de tarefas" }}
    >
      {/* O respiro de baixo fica fora do alcance da barra, que se sobrepõe ao fim do conteúdo. */}
      <div className="flex items-start gap-3 pb-5">
        {placed.map((column) => (
          <section
            key={column.key}
            aria-labelledby={`coluna-${column.key}`}
            onDragOver={
              movable && column.status
                ? (event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setOver(column.key);
                  }
                : undefined
            }
            onDragLeave={
              movable
                ? () => setOver((key) => (key === column.key ? null : key))
                : undefined
            }
            onDrop={movable ? (event) => onDrop(event, column) : undefined}
            className={cn(
              "bg-muted/40 grid w-[85vw] max-w-80 shrink-0 snap-start gap-2 rounded-lg border p-2 md:w-72",
              over === column.key && dragging && "border-primary bg-primary/5",
            )}
          >
            <h2
              id={`coluna-${column.key}`}
              className="flex min-w-0 items-center gap-2 px-1"
            >
              {column.status ? (
                <StatusBadge name={column.label} color={column.status.color} />
              ) : (
                <span className="font-display truncate font-semibold">
                  {column.label}
                </span>
              )}
              <span className="text-muted-foreground text-sm font-normal">
                {countLabel(column.rows.length)}
              </span>
            </h2>
            <ul className="grid min-h-12 gap-2" aria-label={column.label}>
              {column.rows.map((row) => (
                <BoardCard
                  key={row.id}
                  row={{
                    ...row,
                    status: column.status ?? row.status,
                  }}
                  projectId={projectId}
                  movable={movable && !pending}
                  statuses={statuses}
                  onMove={move}
                  onDragStart={onDragStart}
                  onDragEnd={() => {
                    setDragging(null);
                    setOver(null);
                  }}
                />
              ))}
            </ul>
            {footerCreate ? (
              <QuickCreate
                projectId={projectId}
                group={{ id: column.key, name: column.label }}
              />
            ) : null}
          </section>
        ))}
      </div>
    </ScrollArea>
  );
}
