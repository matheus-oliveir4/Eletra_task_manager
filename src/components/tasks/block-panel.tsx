"use client";

import { OctagonAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConflictAlert } from "@/components/forms/conflict-alert";
import { FormMessage } from "@/components/forms/form-message";
import { PersonField } from "@/components/forms/person-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextareaField } from "@/components/forms/textarea-field";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatDateTime } from "@/lib/dates";
import type { FormState } from "@/lib/form-state";
import { blockTaskAction, unblockTaskAction } from "@/server/tasks/actions";
import type { TaskDetail } from "@/server/tasks/queries";

type Failure = Extract<FormState, { status: "error" }> | null;

/** Conflito com quem alterou; outros erros sem campo, como mensagem do formulário. */
function FormFailure({
  failure,
  timeZone,
}: {
  failure: Failure;
  timeZone: string;
}) {
  if (failure?.conflict)
    return (
      <ConflictAlert
        conflict={failure.conflict}
        subject="Esta tarefa foi alterada"
        timeZone={timeZone}
      />
    );
  return failure && !failure.fieldErrors ? (
    <FormMessage state={failure} />
  ) : null;
}

/**
 * D11: faixa de destaque da tarefa bloqueada (texto e ícone, a cor só reforça), com o desbloqueio para
 * quem pode mexer no andamento.
 */
export function BlockNotice({
  taskId,
  version,
  block,
  canUnblock,
  timeZone,
}: {
  taskId: string;
  version: number;
  block: NonNullable<TaskDetail["block"]>;
  canUnblock: boolean;
  timeZone: string;
}) {
  const [state, formAction] = useSafeAction(unblockTaskAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);
  const note = failure?.values?.note ?? "";

  return (
    <section
      aria-labelledby="tarefa-bloqueio"
      className="border-warning/60 bg-warning/10 grid gap-4 rounded-lg border border-l-4 p-4"
    >
      {/* Só o aviso fica na região viva; o formulário de desbloquear tem a própria mensagem. */}
      <div role="status" className="grid gap-1.5">
        <h2
          id="tarefa-bloqueio"
          className="font-display flex items-center gap-2 text-lg font-semibold"
        >
          <OctagonAlert className="size-5 shrink-0" aria-hidden />
          Bloqueada
        </h2>
        <p className="max-w-prose break-words whitespace-pre-line">
          {block.reason}
        </p>
        <p className="text-muted-foreground text-sm">
          Quem resolve: {block.owner?.name ?? "ninguém indicado"}
          <span aria-hidden> · </span>
          <span className="sr-only">. </span>
          Aberto por {block.by ?? "pessoa removida"} em{" "}
          <span className="tabular-nums">
            {formatDateTime(block.at, timeZone)}
          </span>
        </p>
      </div>
      {canUnblock ? (
        <form
          ref={formRef}
          action={formAction}
          noValidate
          aria-label="Desbloquear tarefa"
          className="grid gap-3"
        >
          <FormFailure failure={failure} timeZone={timeZone} />
          <input type="hidden" name="taskId" value={taskId} />
          <input type="hidden" name="version" value={version} />
          <TextareaField
            key={`note:${version}:${note}`}
            id="tarefa-desbloqueio-nota"
            label="Observação (opcional)"
            name="note"
            rows={2}
            maxLength={500}
            defaultValue={note}
            hint="Como o bloqueio foi resolvido; fica na linha do tempo."
            errors={failure?.fieldErrors?.note}
          />
          <SubmitButton
            variant="secondary"
            pendingLabel="Desbloqueando…"
            className="justify-self-start"
          >
            Desbloquear
          </SubmitButton>
        </form>
      ) : null}
    </section>
  );
}

function BlockForm({
  taskId,
  version,
  members,
  timeZone,
  onDone,
}: {
  taskId: string;
  version: number;
  members: TaskDetail["members"];
  timeZone: string;
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(blockTaskAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const values = failure?.values;
  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      <FormFailure failure={failure} timeZone={timeZone} />
      <input type="hidden" name="taskId" value={taskId} />
      <input type="hidden" name="version" value={version} />
      <TextareaField
        key={`reason:${values?.reason ?? ""}`}
        id="tarefa-bloqueio-motivo"
        label="Motivo"
        name="reason"
        rows={3}
        required
        maxLength={500}
        defaultValue={values?.reason ?? ""}
        errors={failure?.fieldErrors?.reason}
      />
      <PersonField
        searchPlaceholder="Buscar por nome"
        key={`owner:${values?.ownerId ?? ""}`}
        id="tarefa-bloqueio-dono"
        label="Quem resolve (opcional)"
        name="ownerId"
        defaultValue={values?.ownerId ?? ""}
        options={[
          { value: "", label: "Ninguém indicado" },
          ...members.map((member) => ({
            value: member.id,
            label: member.name,
          })),
        ]}
        errors={failure?.fieldErrors?.ownerId}
      />
      <SubmitButton pendingLabel="Bloqueando…" className="justify-self-start">
        Bloquear
      </SubmitButton>
    </form>
  );
}

/** Abre o diálogo de bloqueio (task.progress); o status não muda (D11). */
export function BlockButton({
  taskId,
  version,
  members,
  timeZone,
}: {
  taskId: string;
  version: number;
  members: TaskDetail["members"];
  timeZone: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {/* Trigger: ao fechar, o Radix devolve o foco a este botão. */}
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="justify-self-start">
          <OctagonAlert className="size-4" aria-hidden />
          Bloquear
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Bloquear tarefa</DialogTitle>
          <DialogDescription>
            O bloqueio fica em destaque na tarefa e na lista até ser resolvido.
            O status não muda.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <BlockForm
            taskId={taskId}
            version={version}
            members={members}
            timeZone={timeZone}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
