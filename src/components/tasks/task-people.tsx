"use client";

import { UserMinus, UserPlus } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { ConflictAlert } from "@/components/forms/conflict-alert";
import { FormMessage } from "@/components/forms/form-message";
import { PersonField } from "@/components/forms/person-field";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { Badge } from "@/components/ui/badge";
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

/** Formulário de uma ação só (status, responsável, colaborador), com aviso de conflito e toast. */
function ActionForm({
  action,
  label,
  timeZone,
  className,
  children,
}: {
  action: Action;
  label: string;
  timeZone: string;
  className?: string;
  children: (
    failure: Extract<FormState, { status: "error" }> | null,
  ) => ReactNode;
}) {
  const [state, formAction] = useSafeAction(action);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);
  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      aria-label={label}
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
      {children(failure)}
    </form>
  );
}

/** Seletor de status (task.progress): quem edita ou quem está envolvido (decisão 1). */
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
  return (
    <ActionForm
      action={changeTaskStatusAction}
      label="Mudar status"
      timeZone={timeZone}
    >
      {(failure) => (
        <>
          <input type="hidden" name="taskId" value={taskId} />
          <input type="hidden" name="version" value={version} />
          <div className="flex flex-wrap items-end gap-2">
            <SelectField
              key={`${version}:${statusId}`}
              id="tarefa-status"
              label="Status"
              name="statusId"
              defaultValue={failure?.values?.statusId ?? statusId}
              options={statuses.map((status) => ({
                value: status.id,
                label: status.name,
              }))}
              errors={failure?.fieldErrors?.statusId}
            />
            <SubmitButton variant="secondary" pendingLabel="Mudando…">
              Mudar status
            </SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}

function PersonName({ person }: { person: TaskPerson }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="font-medium">{person.name}</span>
      {person.hasAccess ? null : (
        <Badge variant="outline" className="text-muted-foreground">
          Sem acesso ao projeto
        </Badge>
      )}
    </span>
  );
}

/** Responsável (D4): mostra quem é; quem edita troca ou remove. */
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
  return (
    <div className="grid gap-2">
      <h3 className="text-muted-foreground text-sm font-medium">Responsável</h3>
      <p>
        {assignee ? (
          <PersonName person={assignee} />
        ) : (
          <span className="text-muted-foreground">Sem responsável</span>
        )}
      </p>
      {canEdit ? (
        <ActionForm
          action={assignTaskAction}
          label="Trocar responsável"
          timeZone={timeZone}
        >
          {(failure) => (
            <>
              <input type="hidden" name="taskId" value={taskId} />
              <input type="hidden" name="version" value={version} />
              <div className="flex flex-wrap items-end gap-2">
                <PersonField
                  searchPlaceholder="Buscar por nome"
                  key={`${version}:${assignee?.id ?? ""}`}
                  id="tarefa-responsavel"
                  label="Novo responsável"
                  name="assigneeId"
                  defaultValue={
                    failure?.values?.assigneeId ?? assignee?.id ?? ""
                  }
                  options={[
                    { value: "", label: "Sem responsável" },
                    ...members.map((member) => ({
                      value: member.id,
                      label: member.name,
                    })),
                  ]}
                  errors={failure?.fieldErrors?.assigneeId}
                />
                <SubmitButton variant="secondary" pendingLabel="Salvando…">
                  Atribuir
                </SubmitButton>
              </div>
            </>
          )}
        </ActionForm>
      ) : null}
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
