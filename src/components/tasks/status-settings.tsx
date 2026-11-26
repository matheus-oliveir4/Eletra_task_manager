"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConflictAlert } from "@/components/forms/conflict-alert";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { ReorderButtons } from "@/components/tasks/reorder-buttons";
import { StatusBadge } from "@/components/tasks/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  STATUS_CATEGORIES,
  STATUS_CATEGORY_LABELS,
  STATUS_COLORS,
  STATUS_COLOR_LABELS,
} from "@/lib/tasks";
import {
  createStatusAction,
  removeStatusAction,
  reorderStatusesAction,
  updateStatusAction,
} from "@/server/tasks/workflow-actions";
import type { WorkflowStatus } from "@/server/tasks/workflow";

const COLOR_OPTIONS = STATUS_COLORS.map((value) => ({
  value,
  label: STATUS_COLOR_LABELS[value],
}));
const CATEGORY_OPTIONS = STATUS_CATEGORIES.map((value) => ({
  value,
  label: STATUS_CATEGORY_LABELS[value],
}));

const taskCountLabel = (count: number) =>
  count === 1 ? "1 tarefa" : `${count} tarefas`;

/** Campos comuns de criar e editar; os ids levam prefixo para não colidir entre formulários. */
function StatusFields({
  prefix,
  nameLabel,
  values,
  errors,
}: {
  prefix: string;
  nameLabel: string;
  values: { name: string; color: string; category: string };
  errors?: Record<string, string[] | undefined>;
}) {
  return (
    <>
      <Field
        key={`name:${values.name}`}
        id={`${prefix}-nome`}
        label={nameLabel}
        name="name"
        autoComplete="off"
        required
        maxLength={40}
        defaultValue={values.name}
        errors={errors?.name}
      />
      <SelectField
        key={`color:${values.color}`}
        id={`${prefix}-cor`}
        label="Cor"
        name="color"
        options={COLOR_OPTIONS}
        defaultValue={values.color}
        errors={errors?.color}
      />
      <SelectField
        key={`category:${values.category}`}
        id={`${prefix}-categoria`}
        label="Categoria"
        name="category"
        hint="A categoria decide atraso e contagens: concluídas e canceladas não ficam atrasadas."
        options={CATEGORY_OPTIONS}
        defaultValue={values.category}
        errors={errors?.category}
      />
    </>
  );
}

function CreateStatusForm({ projectId }: { projectId: string }) {
  const [state, formAction] = useSafeAction(createStatusAction);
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
      className="bg-muted/40 grid gap-3 rounded-lg border p-4 sm:grid-cols-3 sm:items-start"
    >
      {failure && !failure.fieldErrors ? (
        <div className="sm:col-span-3">
          <FormMessage state={failure} />
        </div>
      ) : null}
      <input type="hidden" name="projectId" value={projectId} />
      <StatusFields
        prefix="status-novo"
        nameLabel="Novo status"
        values={{
          name: failure?.values?.name ?? "",
          color: failure?.values?.color ?? "NEUTRAL",
          category: failure?.values?.category ?? "IN_PROGRESS",
        }}
        errors={failure?.fieldErrors}
      />
      <SubmitButton
        className="justify-self-start sm:col-span-3"
        pendingLabel="Criando…"
      >
        <Plus className="size-4" aria-hidden />
        Criar status
      </SubmitButton>
    </form>
  );
}

function EditStatusForm({
  projectId,
  status,
  timeZone,
  onDone,
}: {
  projectId: string;
  status: WorkflowStatus;
  timeZone: string;
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(updateStatusAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failure?.conflict ? (
        <ConflictAlert
          conflict={failure.conflict}
          subject="Este status foi alterado"
          timeZone={timeZone}
        />
      ) : failure && !failure.fieldErrors ? (
        <FormMessage state={failure} />
      ) : null}
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="statusId" value={status.id} />
      <input type="hidden" name="version" value={status.version} />
      <StatusFields
        prefix="status-editar"
        nameLabel="Nome"
        values={{
          name: failure?.values?.name ?? status.name,
          color: failure?.values?.color ?? status.color,
          category: failure?.values?.category ?? status.category,
        }}
        errors={failure?.fieldErrors}
      />
      <SubmitButton className="justify-self-start">Salvar</SubmitButton>
    </form>
  );
}

function RemoveStatusForm({
  projectId,
  status,
  others,
  onDone,
}: {
  projectId: string;
  status: WorkflowStatus;
  others: WorkflowStatus[];
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(removeStatusAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const suggested =
    others.find((other) => other.category === status.category) ?? others[0];
  const target = failure?.values?.targetStatusId ?? suggested?.id ?? "";
  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failure && !failure.fieldErrors ? <FormMessage state={failure} /> : null}
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="statusId" value={status.id} />
      <p className="text-sm">
        {status.taskCount === 0
          ? "Nenhuma tarefa usa este status."
          : `${taskCountLabel(status.taskCount)} (inclusive subtarefas e arquivadas) ${
              status.taskCount === 1 ? "passa" : "passam"
            } para o status escolhido. A mudança fica no histórico de cada tarefa.`}
      </p>
      <SelectField
        key={`target:${target}`}
        id="status-remover-destino"
        label="Mover as tarefas para"
        name="targetStatusId"
        options={others.map((other) => ({
          value: other.id,
          label: `${other.name} (${STATUS_CATEGORY_LABELS[other.category]})`,
        }))}
        defaultValue={target}
        errors={failure?.fieldErrors?.targetStatusId}
      />
      <SubmitButton
        variant="destructive"
        className="justify-self-start"
        pendingLabel="Removendo…"
      >
        Remover status
      </SubmitButton>
    </form>
  );
}

/** Guarda só o id: o status é lido das props a cada render, para a versão recarregada chegar ao diálogo. */
type Dialogs = { kind: "edit" | "remove"; statusId: string };

/** Seção Status das configurações (D6 a D8, D10). Sem `readOnly`, exige Administrar. */
export function StatusSettings({
  projectId,
  statuses,
  timeZone,
  readOnly = false,
}: {
  projectId: string;
  statuses: WorkflowStatus[];
  timeZone: string;
  readOnly?: boolean;
}) {
  const [dialogState, setDialog] = useState<Dialogs | null>(null);
  const dialogStatus = dialogState
    ? statuses.find((status) => status.id === dialogState.statusId)
    : undefined;
  const dialog =
    dialogState && dialogStatus
      ? { kind: dialogState.kind, status: dialogStatus }
      : null;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const close = useCallback(() => setDialog(null), []);
  const ids = statuses.map((status) => status.id);
  const notStarted = statuses.filter(
    (status) => status.category === "NOT_STARTED",
  );
  const open = (next: Dialogs, trigger: HTMLButtonElement) => {
    triggerRef.current = trigger;
    setDialog(next);
  };

  return (
    <div className="grid gap-4">
      {readOnly ? null : <CreateStatusForm projectId={projectId} />}
      <ul className="divide-y rounded-lg border" aria-label="Status">
        {statuses.map((status, index) => {
          // D6: o último status não iniciado não sai (é onde nascem as tarefas novas).
          const removable =
            statuses.length > 1 &&
            !(status.category === "NOT_STARTED" && notStarted.length === 1);
          return (
            <li
              key={status.id}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5"
            >
              <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                <StatusBadge name={status.name} color={status.color} />
                <span className="text-muted-foreground text-sm">
                  {STATUS_CATEGORY_LABELS[status.category]} ·{" "}
                  {taskCountLabel(status.taskCount)}
                </span>
              </span>
              {readOnly ? null : (
                <span className="flex items-center gap-1">
                  <ReorderButtons
                    action={reorderStatusesAction}
                    scope={{ name: "projectId", id: projectId }}
                    ids={ids}
                    index={index}
                    name={status.name}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar ${status.name}`}
                    onClick={(event) =>
                      open(
                        { kind: "edit", statusId: status.id },
                        event.currentTarget,
                      )
                    }
                  >
                    <Pencil className="size-4" aria-hidden />
                  </Button>
                  {removable ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remover ${status.name}`}
                      onClick={(event) =>
                        open(
                          { kind: "remove", statusId: status.id },
                          event.currentTarget,
                        )
                      }
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  ) : null}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {readOnly ? null : (
        <p className="text-muted-foreground text-sm">
          Tarefas novas começam no primeiro status não iniciado. O projeto
          precisa de pelo menos um status nessa categoria.
        </p>
      )}

      <Dialog
        open={dialog !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) close();
        }}
      >
        {dialog ? (
          <DialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              triggerRef.current?.focus();
            }}
          >
            <DialogHeader>
              <DialogTitle>
                {dialog.kind === "edit" ? "Editar" : "Remover"}{" "}
                {dialog.status.name}
              </DialogTitle>
              <DialogDescription>
                {dialog.kind === "edit"
                  ? "O nome novo aparece em todas as tarefas deste status."
                  : "As tarefas não são apagadas: elas mudam de status."}
              </DialogDescription>
            </DialogHeader>
            {dialog.kind === "edit" ? (
              <EditStatusForm
                key={`${dialog.status.id}:${dialog.status.version}`}
                projectId={projectId}
                status={dialog.status}
                timeZone={timeZone}
                onDone={close}
              />
            ) : (
              <RemoveStatusForm
                key={dialog.status.id}
                projectId={projectId}
                status={dialog.status}
                others={statuses.filter(
                  (other) => other.id !== dialog.status.id,
                )}
                onDone={close}
              />
            )}
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
