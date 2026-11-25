"use client";

import { Archive, ArchiveRestore } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/form-state";
import {
  archiveProjectAction,
  restoreProjectAction,
} from "@/server/projects/actions";

type Props = { projectId: string; version: number };

/** Botão com confirmação que executa a action e avisa o resultado; conflito recarrega a tela. */
export function ConfirmAction({
  trigger,
  title,
  description,
  confirmLabel,
  run,
}: {
  trigger: ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  run: () => Promise<FormState>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      try {
        const result = await run();
        if (result.status === "success") {
          toast.success(result.message);
          setOpen(false);
        } else if (result.status === "error") {
          toast.error(result.message);
          setOpen(false);
          if (result.conflict) router.refresh();
        }
      } catch {
        toast.error("Não foi possível concluir a ação. Tente novamente.");
      }
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(event) => {
              event.preventDefault();
              confirm();
            }}
          >
            {pending ? "Aguarde…" : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Arquivar (R6): a confirmação explica o impacto e que a ação é reversível. */
export function ArchiveProjectButton({ projectId, version }: Props) {
  return (
    <ConfirmAction
      trigger={
        <Button variant="outline" className="justify-self-start">
          <Archive className="size-4" aria-hidden />
          Arquivar projeto
        </Button>
      }
      title="Arquivar projeto?"
      description="O projeto sai da lista padrão e fica somente leitura para todos. Compartilhamentos, gestor e histórico são mantidos. Você pode restaurá-lo depois em Projetos > Arquivados."
      confirmLabel="Arquivar"
      run={() => archiveProjectAction({ projectId, version })}
    />
  );
}

export function RestoreProjectButton({ projectId, version }: Props) {
  return (
    <ConfirmAction
      trigger={
        <Button variant="outline" className="justify-self-start">
          <ArchiveRestore className="size-4" aria-hidden />
          Restaurar projeto
        </Button>
      }
      title="Restaurar projeto?"
      description="O projeto volta à lista padrão e pode ser editado de novo por quem tem acesso."
      confirmLabel="Restaurar"
      run={() => restoreProjectAction({ projectId, version })}
    />
  );
}
