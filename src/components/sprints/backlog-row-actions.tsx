"use client";

import {
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  MoreHorizontal,
} from "lucide-react";
import { startTransition } from "react";
import { useToastAction } from "@/components/forms/use-toast-action";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { BacklogMove } from "@/lib/sprints";
import { formatTaskNumber } from "@/lib/tasks";
import { reorderBacklogAction } from "@/server/sprints/actions";

/**
 * Menu "Reordenar" de uma tarefa do backlog: Subir, Descer e Mover para o topo, sem arrastar (WCAG 2.5.7).
 * Não há atualização otimista: a ordem só muda quando o servidor aceita; recusa vira aviso e a linha fica onde estava.
 * Com filtro ativo a posição visível não é a do backlog inteiro, então o menu só explica.
 */
export function BacklogRowActions({
  projectId,
  taskId,
  number,
  first,
  last,
  filtered,
}: {
  projectId: string;
  taskId: string;
  number: number;
  first: boolean;
  last: boolean;
  filtered: boolean;
}) {
  const [formAction, pending] = useToastAction(
    reorderBacklogAction,
    "Não foi possível reordenar. Tente de novo.",
  );
  function move(direction: BacklogMove) {
    if (pending) return;
    const data = new FormData();
    data.set("projectId", projectId);
    data.set("taskId", taskId);
    data.set("move", direction);
    startTransition(() => formAction(data));
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Reordenar ${formatTaskNumber(number)}`}
        >
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {filtered ? (
          <DropdownMenuLabel className="text-muted-foreground font-normal">
            Limpe os filtros para reordenar.
          </DropdownMenuLabel>
        ) : (
          <>
            <DropdownMenuItem disabled={first} onSelect={() => move("up")}>
              <ArrowUp aria-hidden />
              Subir
            </DropdownMenuItem>
            <DropdownMenuItem disabled={last} onSelect={() => move("down")}>
              <ArrowDown aria-hidden />
              Descer
            </DropdownMenuItem>
            <DropdownMenuItem disabled={first} onSelect={() => move("top")}>
              <ArrowUpToLine aria-hidden />
              Mover para o topo
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
