"use client";

import { ListTree, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { ConflictAlert } from "@/components/forms/conflict-alert";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { ReorderButtons } from "@/components/tasks/reorder-buttons";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { FormState } from "@/lib/form-state";
import { cn } from "@/lib/utils";
import {
  addChecklistItemAction,
  convertChecklistItemAction,
  removeChecklistItemAction,
  reorderChecklistAction,
  toggleChecklistItemAction,
  updateChecklistItemAction,
} from "@/server/tasks/actions";
import type { ChecklistEntry } from "@/server/tasks/queries";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/**
 * Ação de um clique (marcar, remover, transformar): sucesso vira toast; erro vira toast e, no conflito,
 * a tela recarrega para mostrar a versão atual.
 */
function useQuickAction(action: Action, onSuccess?: () => void) {
  const router = useRouter();
  const [state, formAction, pending] = useSafeAction(action);
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  });
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onSuccessRef.current?.();
    } else if (state.status === "error") {
      toast.error(state.message);
      if (state.conflict) router.refresh();
    }
  }, [state, router]);
  return [formAction, pending] as const;
}

function ItemFields({ item }: { item: ChecklistEntry }) {
  return (
    <>
      <input type="hidden" name="itemId" value={item.id} />
      <input type="hidden" name="version" value={item.version} />
    </>
  );
}

/** Caixa de marcar: envia o estado novo assim que muda (task.progress). */
function ToggleItem({
  item,
  canToggle,
}: {
  item: ChecklistEntry;
  canToggle: boolean;
}) {
  const [formAction, pending] = useQuickAction(toggleChecklistItemAction);
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId();
  return (
    <form
      ref={formRef}
      action={formAction}
      className="flex min-w-0 flex-1 items-start gap-3"
    >
      <ItemFields item={item} />
      <input type="hidden" name="done" value={String(!item.done)} />
      <Checkbox
        id={id}
        className="mt-0.5 size-5 [&_svg]:size-4"
        checked={item.done}
        disabled={!canToggle || pending}
        onCheckedChange={() => formRef.current?.requestSubmit()}
      />
      <label
        htmlFor={id}
        className={cn(
          "min-w-0 break-words",
          item.done && "text-muted-foreground line-through",
          canToggle && "cursor-pointer",
        )}
      >
        {item.text}
      </label>
    </form>
  );
}

function EditItemForm({
  item,
  timeZone,
  onDone,
}: {
  item: ChecklistEntry;
  timeZone: string;
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(updateChecklistItemAction);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const text = failure?.values?.text ?? item.text;
  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="grid flex-1 gap-3"
    >
      {failure?.conflict ? (
        <ConflictAlert
          conflict={failure.conflict}
          subject="Esta tarefa foi alterada"
          timeZone={timeZone}
        />
      ) : failure && !failure.fieldErrors ? (
        <FormMessage state={failure} />
      ) : null}
      <ItemFields item={item} />
      <Field
        key={`text:${text}`}
        ref={inputRef}
        id={`checklist-editar-${item.id}`}
        label="Texto do item"
        name="text"
        autoComplete="off"
        required
        maxLength={500}
        defaultValue={text}
        errors={failure?.fieldErrors?.text}
      />
      <div className="flex flex-wrap gap-2">
        <SubmitButton size="sm">Salvar</SubmitButton>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function ConvertItem({ item }: { item: ChecklistEntry }) {
  const [formAction, pending] = useQuickAction(convertChecklistItemAction);
  return (
    <form action={formAction}>
      <ItemFields item={item} />
      <Button
        type="submit"
        variant="ghost"
        size="icon"
        disabled={pending}
        aria-label={`Transformar em subtarefa: ${item.text}`}
        title="Transformar em subtarefa"
      >
        <ListTree className="size-4" aria-hidden />
      </Button>
    </form>
  );
}

/** Remover é definitivo (a linha do tempo guarda o texto), por isso pede confirmação. */
function RemoveItem({ item }: { item: ChecklistEntry }) {
  const [open, setOpen] = useState(false);
  const [formAction, pending] = useQuickAction(removeChecklistItemAction, () =>
    setOpen(false),
  );
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      {/* Trigger: ao cancelar, o Radix devolve o foco a este botão. */}
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Remover ${item.text}`}
          title="Remover"
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remover o item da checklist?</AlertDialogTitle>
          <AlertDialogDescription className="break-words">
            “{item.text}” sai da checklist. A linha do tempo da tarefa continua
            registrando o item.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form action={formAction}>
          <ItemFields item={item} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Removendo…" : "Remover"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AddItemForm({ taskId }: { taskId: string }) {
  const [state, formAction] = useSafeAction(addChecklistItemAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);
  const text = failure?.values?.text ?? "";
  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      aria-label="Adicionar item à checklist"
      className="grid gap-3"
    >
      {failure && !failure.fieldErrors ? <FormMessage state={failure} /> : null}
      <input type="hidden" name="taskId" value={taskId} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <Field
            key={`text:${text}`}
            id="checklist-novo"
            label="Novo item"
            name="text"
            autoComplete="off"
            required
            maxLength={500}
            defaultValue={text}
            errors={failure?.fieldErrors?.text}
          />
        </div>
        <SubmitButton variant="secondary" pendingLabel="Adicionando…">
          <Plus className="size-4" aria-hidden />
          Adicionar
        </SubmitButton>
      </div>
    </form>
  );
}

/**
 * Checklist da tarefa (D14). Quem edita adiciona, edita, reordena, remove e transforma em subtarefa;
 * quem está envolvido só marca. As permissões vêm do servidor e cada action volta a conferir.
 */
export function Checklist({
  taskId,
  items,
  canEdit,
  canToggle,
  canConvert,
  timeZone,
}: {
  taskId: string;
  items: ChecklistEntry[];
  canEdit: boolean;
  canToggle: boolean;
  canConvert: boolean;
  timeZone: string;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const editTriggers = useRef(new Map<string, HTMLButtonElement>());
  const closeEdit = (id: string) => {
    setEditing(null);
    requestAnimationFrame(() => editTriggers.current.get(id)?.focus());
  };
  const ids = items.map((item) => item.id);
  const done = items.filter((item) => item.done).length;

  return (
    <section aria-labelledby="tarefa-checklist" className="grid gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2
          id="tarefa-checklist"
          className="font-display text-lg font-semibold"
        >
          Checklist
        </h2>
        {items.length > 0 ? (
          <p className="text-muted-foreground text-sm tabular-nums">
            {done} de {items.length} feitos
          </p>
        ) : null}
      </div>

      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Nenhum item.
          {canEdit
            ? " Liste os passos curtos da tarefa; um passo maior pode virar subtarefa."
            : ""}
        </p>
      ) : (
        <ul
          aria-label="Itens da checklist"
          className="bg-card divide-y rounded-lg border"
        >
          {items.map((item, index) => (
            <li
              key={item.id}
              className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3"
            >
              {editing === item.id ? (
                <EditItemForm
                  item={item}
                  timeZone={timeZone}
                  onDone={() => closeEdit(item.id)}
                />
              ) : (
                <>
                  <ToggleItem item={item} canToggle={canToggle} />
                  {canEdit ? (
                    <div className="ml-auto flex items-center gap-1">
                      <ReorderButtons
                        action={reorderChecklistAction}
                        scope={{ name: "taskId", id: taskId }}
                        ids={ids}
                        index={index}
                        name={item.text}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        ref={(node) => {
                          if (node) editTriggers.current.set(item.id, node);
                          else editTriggers.current.delete(item.id);
                        }}
                        aria-label={`Editar ${item.text}`}
                        title="Editar"
                        onClick={() => setEditing(item.id)}
                      >
                        <Pencil className="size-4" aria-hidden />
                      </Button>
                      {canConvert ? <ConvertItem item={item} /> : null}
                      <RemoveItem item={item} />
                    </div>
                  ) : null}
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit ? <AddItemForm taskId={taskId} /> : null}
    </section>
  );
}
