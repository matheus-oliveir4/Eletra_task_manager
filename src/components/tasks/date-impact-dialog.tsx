"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatDateOnly } from "@/lib/dates";
import type { AffectedTask } from "@/lib/form-state";
import { formatTaskNumber } from "@/lib/tasks";

type Props = {
  /** Resposta `needs_confirmation` do servidor; `null` fecha o diálogo. */
  impact: { message: string; affected: AffectedTask[] } | null;
  onCancel: () => void;
  onConfirm: () => void;
  /** Para onde o foco vai ao fechar (o diálogo abre sem gatilho, pela resposta do servidor). */
  onClosed: () => void;
};

/**
 * D24: o vencimento novo passa do início de tarefas que aguardam esta. Mostra quais e pede confirmação;
 * nada é reagendado.
 */
export function DateImpactDialog({
  impact,
  onCancel,
  onConfirm,
  onClosed,
}: Props) {
  return (
    <AlertDialog
      open={impact !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Confirmar o novo vencimento</AlertDialogTitle>
          <AlertDialogDescription>
            {impact?.message} Nenhuma tarefa será reagendada.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="grid gap-1 text-sm">
          {impact?.affected.map((task) => (
            <li key={task.number} className="break-words">
              <span className="font-medium">
                {formatTaskNumber(task.number)} · {task.title}
              </span>
              <span className="text-muted-foreground">
                {" "}
                — início em {formatDateOnly(task.startDate)}
              </span>
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel>Voltar e ajustar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            Salvar mesmo assim
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
