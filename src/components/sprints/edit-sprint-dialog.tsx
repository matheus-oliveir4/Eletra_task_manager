"use client";

import { SprintForm } from "@/components/sprints/sprint-form";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { utcToLocalDateTime } from "@/lib/dates";
import type { SprintDetails } from "@/server/sprints/queries";
import { updateSprintAction } from "@/server/sprints/actions";

/**
 * Edição da sprint (nome, objetivo, responsável e período). O formulário só existe com o diálogo aberto, então
 * reabrir o devolve com os valores atuais. A descrição segue como oculta: o servidor a regrava a cada edição.
 */
export function EditSprintDialog({
  open,
  onOpenChange,
  sprint,
  members,
  onClosed,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sprint: SprintDetails;
  members: Array<{ id: string; name: string }>;
  /** Devolve o foco ao botão do menu que abriu o diálogo. */
  onClosed: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <DialogContent
          className="sm:max-w-lg"
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onClosed();
          }}
        >
          <DialogHeader>
            <DialogTitle>Editar sprint</DialogTitle>
          </DialogHeader>
          <SprintForm
            action={updateSprintAction}
            hidden={{
              sprintId: sprint.id,
              version: String(sprint.version),
              description: sprint.description ?? "",
            }}
            members={members}
            timeZone={sprint.timeZone}
            initial={{
              name: sprint.name,
              goal: sprint.goal ?? "",
              ownerId: sprint.owner.id,
              startsAt: utcToLocalDateTime(sprint.startsAt, sprint.timeZone),
              endsAt: utcToLocalDateTime(sprint.endsAt, sprint.timeZone),
            }}
            submitLabel="Salvar"
            pendingLabel="Salvando…"
            onDone={() => onOpenChange(false)}
          />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
