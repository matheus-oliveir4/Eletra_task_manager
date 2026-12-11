"use client";

import { UserMinus, UserPlus } from "lucide-react";
import {
  startTransition,
  useEffect,
  useOptimistic,
  useRef,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { ConflictAlert } from "@/components/forms/conflict-alert";
import { FormMessage } from "@/components/forms/form-message";
import { PersonField } from "@/components/forms/person-field";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { useTaskSaving } from "@/components/tasks/task-saving";
import { Badge } from "@/components/ui/badge";
import { blockTypeahead } from "@/lib/block-typeahead";
import type { FormState } from "@/lib/form-state";
import {
  addCollaboratorAction,
  assignTaskAction,
  changeTaskStatusAction,
  removeCollaboratorAction,
} from "@/server/tasks/actions";
import type { TaskPerson } from "@/server/tasks/queries";

type Option = { id: string; name: string };
type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** Grava sem envio de formulário: o valor escolhido já vai, com a mudança otimista na mesma transição. */
type Save = (values: Record<string, string>, optimistic: () => void) => void;

/** Formulário de uma ação só (status, responsável, planejamento), com aviso de conflito e toast. */
export function ActionForm({
  taskId,
  action,
  label,
  timeZone,
  className,
  children,
}: {
  /** Campos que gravam na tarefa com `version`: enquanto um grava, os outros esperam. */
  taskId?: string;
  action: Action;
  label: string;
  timeZone: string;
  className?: string;
  children: (
    failure: Extract<FormState, { status: "error" }> | null,
    save: Save,
    state: FormState,
  ) => ReactNode;
}) {
  const [state, formAction, pending] = useSafeAction(action);
  const waiting = useTaskSaving(taskId, pending);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);
  const save: Save = (values, optimistic) => {
    if (pending) return;
    // A lista já aberta quando a espera começou ainda deixa escolher: avisa, em vez de descartar calado.
    if (waiting) {
      toast.error("Aguarde a gravação anterior e escolha de novo.");
      return;
    }
    const data = new FormData();
    for (const [name, value] of Object.entries(values)) data.set(name, value);
    startTransition(() => {
      optimistic();
      formAction(data);
    });
  };
  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      aria-label={label}
      aria-busy={pending || undefined}
      className={className ?? "grid gap-3"}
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
      <fieldset disabled={waiting} className="contents">
        {children(failure, save, state)}
      </fieldset>
    </form>
  );
}

/** Seletor de status (task.progress): quem edita ou quem está envolvido (decisão 1). Escolher já grava. */
export function TaskStatusSelect({
  taskId,
  version,
  statusId,
  statuses,
  timeZone,
}: {
  taskId: string;
  version: number;
  statusId: string;
  statuses: Option[];
  timeZone: string;
}) {
  const [shown, setShown] = useOptimistic(statusId);
  return (
    <ActionForm
      taskId={taskId}
      action={changeTaskStatusAction}
      label="Mudar status"
      timeZone={timeZone}
    >
      {(failure, save) => (
        <SelectField
          id="tarefa-status"
          label="Status"
          labelClassName="sr-only"
          value={shown}
          onTriggerKeyDown={blockTypeahead}
          onChange={(event) => {
            const next = event.target.value;
            if (next === shown) return;
            save({ taskId, version: String(version), statusId: next }, () =>
              setShown(next),
            );
          }}
          options={statuses.map((status) => ({
            value: status.id,
            label: status.name,
          }))}
          errors={failure?.fieldErrors?.statusId}
        />
      )}
    </ActionForm>
  );
}

function NoAccess() {
  return (
    <Badge variant="outline" className="text-muted-foreground w-fit">
      Sem acesso ao projeto
    </Badge>
  );
}

function PersonName({ person }: { person: TaskPerson }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="font-medium">{person.name}</span>
      {person.hasAccess ? null : <NoAccess />}
    </span>
  );
}

/** Responsável (D4): quem edita troca ou remove pelo próprio campo, que grava ao escolher. */
export function AssigneePicker({
  taskId,
  version,
  assignee,
  members,
  canEdit,
  timeZone,
}: {
  taskId: string;
  version: number;
  assignee: TaskPerson | null;
  members: Option[];
  canEdit: boolean;
  timeZone: string;
}) {
  const [shown, setShown] = useOptimistic(assignee?.id ?? "");
  // Quem perdeu o acesso continua escolhido: fora da lista, o campo mostraria "Sem responsável".
  const options =
    assignee && !members.some((member) => member.id === assignee.id)
      ? [...members, assignee]
      : members;

  if (!canEdit)
    return (
      <div className="grid gap-2">
        <h3 className="text-muted-foreground text-sm font-medium">
          Responsável
        </h3>
        <p>
          {assignee ? (
            <PersonName person={assignee} />
          ) : (
            <span className="text-muted-foreground">Sem responsável</span>
          )}
        </p>
      </div>
    );

  return (
    <div className="grid gap-2">
      <ActionForm
        taskId={taskId}
        action={assignTaskAction}
        label="Trocar responsável"
        timeZone={timeZone}
      >
        {(failure, save) => (
          <PersonField
            searchPlaceholder="Buscar por nome"
            id="tarefa-responsavel"
            label="Responsável"
            labelClassName="sr-only"
            value={shown}
            onChange={(event) => {
              const next = event.target.value;
              if (next === shown) return;
              save({ taskId, version: String(version), assigneeId: next }, () =>
                setShown(next),
              );
            }}
            options={[
              { value: "", label: "Sem responsável" },
              ...options.map((member) => ({
                value: member.id,
                label: member.name,
              })),
            ]}
            errors={failure?.fieldErrors?.assigneeId}
          />
        )}
      </ActionForm>
      {assignee && !assignee.hasAccess ? <NoAccess /> : null}
    </div>
  );
}

/** Colaboradores (R4): sem repetição e sem o responsável; quem perdeu o acesso aparece marcado. */
export function Collaborators({
  taskId,
  collaborators,
  assigneeId,
  members,
  canEdit,
  timeZone,
}: {
  taskId: string;
  collaborators: TaskPerson[];
  assigneeId: string | null;
  members: Option[];
  canEdit: boolean;
  timeZone: string;
}) {
  const taken = new Set([
    ...collaborators.map((person) => person.id),
    ...(assigneeId ? [assigneeId] : []),
  ]);
  const candidates = members.filter((member) => !taken.has(member.id));
  return (
    <div className="grid gap-2">
      <h3 className="text-muted-foreground text-sm font-medium">
        Colaboradores
      </h3>
      {collaborators.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nenhum colaborador.</p>
      ) : (
        <ul className="grid gap-2">
          {collaborators.map((person) => (
            <li
              key={person.id}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <PersonName person={person} />
              {canEdit ? (
                <ActionForm
                  action={removeCollaboratorAction}
                  label={`Remover ${person.name}`}
                  timeZone={timeZone}
                  className="grid gap-2"
                >
                  {() => (
                    <>
                      <input type="hidden" name="taskId" value={taskId} />
                      <input type="hidden" name="userId" value={person.id} />
                      <SubmitButton
                        variant="ghost"
                        size="sm"
                        pendingLabel="Removendo…"
                        aria-label={`Remover ${person.name} dos colaboradores`}
                      >
                        <UserMinus className="size-4" aria-hidden />
                        Remover
                      </SubmitButton>
                    </>
                  )}
                </ActionForm>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canEdit && candidates.length > 0 ? (
        <ActionForm
          action={addCollaboratorAction}
          label="Adicionar colaborador à tarefa"
          timeZone={timeZone}
        >
          {(failure) => (
            <>
              <input type="hidden" name="taskId" value={taskId} />
              <div className="flex flex-wrap items-end gap-2">
                <PersonField
                  searchPlaceholder="Buscar por nome"
                  key={collaborators.length}
                  id="tarefa-colaborador"
                  label="Adicionar colaborador"
                  name="userId"
                  defaultValue={failure?.values?.userId ?? ""}
                  options={[
                    { value: "", label: "Escolha uma pessoa" },
                    ...candidates.map((member) => ({
                      value: member.id,
                      label: member.name,
                    })),
                  ]}
                  errors={failure?.fieldErrors?.userId}
                />
                <SubmitButton variant="secondary" pendingLabel="Adicionando…">
                  <UserPlus className="size-4" aria-hidden />
                  Adicionar
                </SubmitButton>
              </div>
            </>
          )}
        </ActionForm>
      ) : null}
    </div>
  );
}
