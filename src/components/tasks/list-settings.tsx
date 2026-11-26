"use client";

import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConflictAlert } from "@/components/forms/conflict-alert";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { ReorderButtons } from "@/components/tasks/reorder-buttons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  archiveListAction,
  createListAction,
  reorderListsAction,
  restoreListAction,
  updateListAction,
} from "@/server/tasks/workflow-actions";
import type { WorkflowList } from "@/server/tasks/workflow";

const activeLabel = (count: number) =>
  count === 1 ? "1 tarefa ativa" : `${count} tarefas ativas`;

function CreateListForm({ projectId }: { projectId: string }) {
  const [state, formAction] = useSafeAction(createListAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);
  const name = failure?.values?.name ?? "";
  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="bg-muted/40 grid gap-3 rounded-lg border p-4"
    >
      {failure && !failure.fieldErrors ? <FormMessage state={failure} /> : null}
      <input type="hidden" name="projectId" value={projectId} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <Field
            key={`name:${name}`}
            id="lista-nova"
            label="Nova lista"
            name="name"
            autoComplete="off"
            required
            maxLength={60}
            defaultValue={name}
            errors={failure?.fieldErrors?.name}
          />
        </div>
        <SubmitButton pendingLabel="Criando…">
          <Plus className="size-4" aria-hidden />
          Criar lista
        </SubmitButton>
      </div>
    </form>
  );
}

function RenameListForm({
  projectId,
  list,
  timeZone,
  onDone,
}: {
  projectId: string;
  list: WorkflowList;
  timeZone: string;
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(updateListAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const name = failure?.values?.name ?? list.name;
  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failure?.conflict ? (
        <ConflictAlert
          conflict={failure.conflict}
          subject="Esta lista foi alterada"
          timeZone={timeZone}
        />
      ) : failure && !failure.fieldErrors ? (
        <FormMessage state={failure} />
      ) : null}
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="listId" value={list.id} />
      <input type="hidden" name="version" value={list.version} />
      <Field
        key={`name:${name}`}
        id="lista-nome"
        label="Nome"
        name="name"
        autoComplete="off"
        required
        maxLength={60}
        defaultValue={name}
        errors={failure?.fieldErrors?.name}
      />
      <SubmitButton className="justify-self-start">Salvar</SubmitButton>
    </form>
  );
}

/** Arquivar (D9) ou restaurar: reversível, sem diálogo; a recusa do servidor vira aviso. */
function ArchiveToggle({
  projectId,
  list,
}: {
  projectId: string;
  list: WorkflowList;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useSafeAction(
    list.archived ? restoreListAction : archiveListAction,
  );
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
    if (state.status === "error") {
      toast.error(state.message);
      if (state.conflict) router.refresh();
    }
  }, [state, router]);
  const label = `${list.archived ? "Restaurar" : "Arquivar"} ${list.name}`;
  return (
    <form action={formAction}>
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="listId" value={list.id} />
      <input type="hidden" name="version" value={list.version} />
      <Button
        type="submit"
        variant="ghost"
        size="icon"
        disabled={pending}
        aria-label={label}
        title={label}
      >
        {list.archived ? (
          <ArchiveRestore className="size-4" aria-hidden />
        ) : (
          <Archive className="size-4" aria-hidden />
        )}
      </Button>
    </form>
  );
}

/** Seção Listas das configurações (D9, D10). Sem `readOnly`, exige Administrar. */
export function ListSettings({
  projectId,
  lists,
  timeZone,
  readOnly = false,
}: {
  projectId: string;
  lists: WorkflowList[];
  timeZone: string;
  readOnly?: boolean;
}) {
  // Guarda só o id: a lista é lida das props, para a versão recarregada chegar ao diálogo.
  const [renamingId, setRenaming] = useState<string | null>(null);
  const renaming = lists.find((list) => list.id === renamingId) ?? null;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const close = useCallback(() => setRenaming(null), []);
  const ids = lists.map((list) => list.id);

  return (
    <div className="grid gap-4">
      {readOnly ? null : <CreateListForm projectId={projectId} />}
      <ul className="divide-y rounded-lg border" aria-label="Listas">
        {lists.map((list, index) => (
          <li
            key={list.id}
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5"
          >
            <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <span className="truncate font-medium">{list.name}</span>
              {list.archived ? (
                <Badge variant="outline">Arquivada</Badge>
              ) : null}
              <span className="text-muted-foreground text-sm">
                {activeLabel(list.activeTaskCount)}
              </span>
            </span>
            {readOnly ? null : (
              <span className="flex items-center gap-1">
                <ReorderButtons
                  action={reorderListsAction}
                  scope={{ name: "projectId", id: projectId }}
                  ids={ids}
                  index={index}
                  name={list.name}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Renomear ${list.name}`}
                  onClick={(event) => {
                    triggerRef.current = event.currentTarget;
                    setRenaming(list.id);
                  }}
                >
                  <Pencil className="size-4" aria-hidden />
                </Button>
                <ArchiveToggle projectId={projectId} list={list} />
              </span>
            )}
          </li>
        ))}
      </ul>
      {readOnly ? null : (
        <p className="text-muted-foreground text-sm">
          Para arquivar uma lista, mova ou arquive antes as tarefas dela. O
          projeto precisa de pelo menos uma lista ativa.
        </p>
      )}

      <Dialog
        open={renaming !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) close();
        }}
      >
        {renaming ? (
          <DialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              triggerRef.current?.focus();
            }}
          >
            <DialogHeader>
              <DialogTitle>Renomear {renaming.name}</DialogTitle>
              <DialogDescription>
                As tarefas da lista continuam nela.
              </DialogDescription>
            </DialogHeader>
            <RenameListForm
              key={`${renaming.id}:${renaming.version}`}
              projectId={projectId}
              list={renaming}
              timeZone={timeZone}
              onDone={close}
            />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
