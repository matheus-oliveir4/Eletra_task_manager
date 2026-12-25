"use client";

import { CalendarPlus } from "lucide-react";
import { startTransition, useState } from "react";
import { useToastAction } from "@/components/forms/use-toast-action";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SPRINT_STATUS_LABELS, type SprintStatus } from "@/lib/sprints";
import { addTasksToSprintAction } from "@/server/sprints/actions";

export type SprintOption = { id: string; name: string; status: SprintStatus };

/**
 * "Adicionar à sprint…": popover com as sprints Planejadas e Em andamento (lista de botões, sem controle
 * nativo). Escolher uma envia as tarefas de uma vez; o aviso do servidor sai pelo `sonner`.
 */
export function AddToSprintMenu({
  sprints,
  taskIds,
  onDone,
}: {
  sprints: SprintOption[];
  taskIds: string[];
  /** Chamado depois de incluir com sucesso (a tabela limpa a seleção). */
  onDone?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [formAction, pending] = useToastAction(async (previous, data) => {
    const result = await addTasksToSprintAction(previous, data);
    if (result.status === "success") onDone?.();
    return result;
  }, "Não foi possível incluir na sprint. Tente de novo.");

  function add(sprintId: string) {
    if (pending) return;
    const data = new FormData();
    data.set("sprintId", sprintId);
    data.set("taskIds", taskIds.join(","));
    setOpen(false);
    startTransition(() => formAction(data));
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="secondary" disabled={pending}>
          <CalendarPlus aria-hidden />
          Adicionar à sprint…
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-1">
        {sprints.length === 0 ? (
          <p className="text-muted-foreground p-3 text-sm">
            Nenhuma sprint planejada ou em andamento.
          </p>
        ) : (
          <ul aria-label="Sprints disponíveis" className="grid">
            {sprints.map((sprint) => (
              <li key={sprint.id}>
                <button
                  type="button"
                  onClick={() => add(sprint.id)}
                  className="hover:bg-muted focus-visible:ring-ring/50 flex min-h-9 w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-sm outline-none focus-visible:ring-3"
                >
                  <span className="truncate font-medium">{sprint.name}</span>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {SPRINT_STATUS_LABELS[sprint.status]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
