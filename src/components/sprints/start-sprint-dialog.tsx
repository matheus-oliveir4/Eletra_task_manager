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

/**
 * Confirmação de "Iniciar sprint" quando há tarefas que vencem depois do fim da sprint. A mensagem é a do
 * servidor (que lista os números); nada é alterado nas tarefas, só se confirma iniciar assim mesmo.
 */
export function StartSprintDialog({
  message,
  pending,
  onCancel,
  onConfirm,
  onClosed,
}: {
  /** Aviso do servidor; `null` mantém o diálogo fechado. */
  message: string | null;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /** Devolve o foco ao botão que abriu o fluxo. */
  onClosed: () => void;
}) {
  return (
    <AlertDialog
      open={message !== null}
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
          <AlertDialogTitle>
            Iniciar com tarefas fora do prazo?
          </AlertDialogTitle>
          <AlertDialogDescription>{message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Voltar</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(event) => {
              // Mantém o diálogo aberto até o servidor responder; quem fecha é o resultado.
              event.preventDefault();
              onConfirm();
            }}
          >
            {pending ? "Iniciando…" : "Iniciar assim mesmo"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
