"use client";

import { Copy } from "lucide-react";
import { useRef, useState } from "react";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatTaskNumber } from "@/lib/tasks";
import { duplicateTaskAction } from "@/server/tasks/actions";

const COPIED = [
  "Título, com “(cópia)” no fim",
  "Descrição, tipo e critérios de aceite",
  "Prioridade, lista e responsável (se ainda tiver acesso ao projeto)",
  "Datas e estimativa",
  "Etiquetas e campos ativos",
  "Checklist, com os itens desmarcados",
];

const NOT_COPIED = [
  "Linha do tempo",
  "Dependências",
  "Colaboradores",
  "Bloqueio",
  "Horas registradas",
];

function ItemList({
  id,
  title,
  items,
}: {
  id: string;
  title: string;
  items: string[];
}) {
  return (
    <div className="grid content-start gap-1.5">
      <h3 id={id} className="text-sm font-semibold">
        {title}
      </h3>
      <ul
        aria-labelledby={id}
        className="text-muted-foreground grid list-disc gap-1 pl-5 text-sm"
      >
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function DuplicateForm({
  taskId,
  subtasks,
}: {
  taskId: string;
  subtasks: number;
}) {
  const [state, formAction] = useSafeAction(duplicateTaskAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failure ? <FormMessage state={failure} /> : null}
      <input type="hidden" name="taskId" value={taskId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <ItemList id="duplicar-copiado" title="Copiado" items={COPIED} />
        <ItemList
          id="duplicar-nao-copiado"
          title="Não copiado"
          items={NOT_COPIED}
        />
      </div>
      {subtasks > 0 ? (
        <div className="grid gap-1">
          <label className="flex w-fit items-center gap-2 text-sm font-medium">
            <Checkbox
              name="includeSubtasks"
              defaultChecked={failure?.values?.includeSubtasks === "on"}
              aria-describedby="duplicar-subtarefas-dica"
            />
            Incluir subtarefas ({subtasks})
          </label>
          <p
            id="duplicar-subtarefas-dica"
            className="text-muted-foreground text-sm"
          >
            As subtarefas ativas são copiadas com as mesmas regras, sob a cópia.
          </p>
        </div>
      ) : null}
      <SubmitButton pendingLabel="Duplicando…" className="justify-self-start">
        Duplicar
      </SubmitButton>
    </form>
  );
}

/** D30: o diálogo deixa explícito o que vai para a cópia; o sucesso abre a cópia (redirect no servidor). */
export function DuplicateTaskButton({
  taskId,
  number,
  subtasks,
}: {
  taskId: string;
  number: number;
  subtasks: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {/* Trigger: ao fechar, o Radix devolve o foco a este botão. */}
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="justify-self-start">
          <Copy className="size-4" aria-hidden />
          Duplicar
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Duplicar {formatTaskNumber(number)}</DialogTitle>
          <DialogDescription>
            A cópia ganha um número novo e começa no primeiro status não
            iniciado.
          </DialogDescription>
        </DialogHeader>
        {open ? <DuplicateForm taskId={taskId} subtasks={subtasks} /> : null}
      </DialogContent>
    </Dialog>
  );
}
