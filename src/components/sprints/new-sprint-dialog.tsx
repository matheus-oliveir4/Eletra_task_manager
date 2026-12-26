"use client";

import { Plus } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { SprintForm } from "@/components/sprints/sprint-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { createSprintAction } from "@/server/sprints/actions";

/**
 * "Nova sprint": botão do cabeçalho e diálogo com o formulário. O formulário só existe com o diálogo aberto, então
 * reabrir o devolve limpo; ao fechar, o foco volta ao botão. Só é montado para quem pode criar (`sprint.create`);
 * a action recusa quem não pode.
 */
export function NewSprintDialog({
  projectId,
  members,
  defaultOwnerId,
  timeZone,
  variant = "default",
}: {
  projectId: string;
  members: Array<{ id: string; name: string }>;
  defaultOwnerId: string;
  timeZone: string;
  /** `outline` quando outra ação principal (Iniciar, Encerrar) divide o cabeçalho. */
  variant?: "default" | "outline";
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant={variant}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Plus className="size-4" aria-hidden />
        Nova sprint
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {open ? (
          <DialogContent
            className="sm:max-w-lg"
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              triggerRef.current?.focus();
            }}
          >
            <DialogHeader>
              <DialogTitle>Nova sprint</DialogTitle>
            </DialogHeader>
            <SprintForm
              action={createSprintAction}
              hidden={{ projectId }}
              members={members}
              timeZone={timeZone}
              initial={{ ownerId: defaultOwnerId }}
              submitLabel="Criar sprint"
              pendingLabel="Criando…"
              onDone={close}
            />
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
