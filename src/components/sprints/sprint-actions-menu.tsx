"use client";

import { MoreHorizontal, Pencil, Play, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useRef, useState } from "react";
import { toast } from "sonner";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { EditSprintDialog } from "@/components/sprints/edit-sprint-dialog";
import { StartSprintDialog } from "@/components/sprints/start-sprint-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isSprintEditable } from "@/lib/sprints";
import { startSprintAction } from "@/server/sprints/actions";
import type { SprintDetails } from "@/server/sprints/queries";

const START_FAILED = "Não foi possível iniciar a sprint. Tente de novo.";

/**
 * Ações da sprint no cabeçalho, só para quem pode gerir (`sprint.manage`) e enquanto ela está aberta: Iniciar
 * (Planejada) ou Encerrar (Em andamento) à vista; Editar e Cancelar no menu. Encerrar e Cancelar levam à tela
 * de encerramento, que decide o destino de cada pendência. Iniciar com tarefas vencendo depois do fim da sprint
 * pede confirmação: o servidor recusa com o campo `confirmLate` e o reenvio leva `confirmLate=true`.
 */
export function SprintActionsMenu({
  projectId,
  sprint,
  members,
  canManage,
}: {
  projectId: string;
  sprint: SprintDetails;
  members: Array<{ id: string; name: string }>;
  canManage: boolean;
}) {
  const router = useRouter();
  const moreRef = useRef<HTMLButtonElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [state, formAction, pending] = useSafeAction(async (previous, data) => {
    let result;
    try {
      result = await startSprintAction(previous, data);
    } catch (error) {
      toast.error(START_FAILED);
      throw error;
    }
    if (result.status === "success") toast.success(result.message);
    // O aviso de vencimento é decidido no diálogo, não vira aviso de erro.
    else if (result.status === "error" && !result.fieldErrors?.confirmLate) {
      toast.error(result.message);
      if (result.conflict) router.refresh();
    }
    return result;
  });
  if (!canManage || !isSprintEditable(sprint.status)) return null;

  const lateMessage =
    state.status === "error" ? state.fieldErrors?.confirmLate?.[0] : undefined;
  function start(confirmLate: boolean) {
    const data = new FormData();
    data.set("sprintId", sprint.id);
    data.set("version", String(sprint.version));
    data.set("confirmLate", String(confirmLate));
    setDismissed(false);
    startTransition(() => formAction(data));
  }
  const closeHref = `/projetos/${projectId}/sprints/${sprint.id}/encerrar`;
  return (
    <div className="flex items-center gap-2">
      {sprint.status === "PLANNED" ? (
        <Button
          ref={startRef}
          type="button"
          disabled={pending}
          onClick={() => start(false)}
        >
          <Play className="size-4" aria-hidden />
          Iniciar sprint
        </Button>
      ) : (
        <Button asChild>
          <Link href={closeHref}>Encerrar sprint</Link>
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={moreRef}
            type="button"
            variant="outline"
            size="icon"
            aria-label="Mais ações"
          >
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil aria-hidden />
            Editar sprint
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`${closeHref}?acao=cancelar`}>
              <XCircle aria-hidden />
              Cancelar sprint
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <EditSprintDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        sprint={sprint}
        members={members}
        onClosed={() => moreRef.current?.focus()}
      />
      <StartSprintDialog
        message={dismissed ? null : (lateMessage ?? null)}
        pending={pending}
        onCancel={() => setDismissed(true)}
        onConfirm={() => start(true)}
        onClosed={() => startRef.current?.focus()}
      />
    </div>
  );
}
