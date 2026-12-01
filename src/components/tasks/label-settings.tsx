"use client";

import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConflictAlert } from "@/components/forms/conflict-alert";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { IconActionForm } from "@/components/tasks/icon-action-form";
import { LabelChip } from "@/components/tasks/label-chip";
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
import { STATUS_COLORS, STATUS_COLOR_LABELS } from "@/lib/tasks";
import {
  archiveLabelAction,
  createLabelAction,
  reorderLabelsAction,
  restoreLabelAction,
  updateLabelAction,
} from "@/server/tasks/workflow-actions";
import type { ProjectLabel } from "@/server/tasks/labels";

const COLOR_OPTIONS = STATUS_COLORS.map((value) => ({
  value,
  label: STATUS_COLOR_LABELS[value],
}));

const taskCountLabel = (count: number) =>
  count === 1 ? "1 tarefa" : `${count} tarefas`;

function LabelFields({
  prefix,
  nameLabel,
  values,
  errors,
}: {
  prefix: string;
  nameLabel: string;
  values: { name: string; color: string };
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
    </>
  );
}

function CreateLabelForm({ projectId }: { projectId: string }) {
  const [state, formAction] = useSafeAction(createLabelAction);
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
      className="bg-muted/40 grid gap-3 rounded-lg border p-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end"
    >
      {failure && !failure.fieldErrors ? (
        <div className="sm:col-span-3">
          <FormMessage state={failure} />
        </div>
      ) : null}
      <input type="hidden" name="projectId" value={projectId} />
      <LabelFields
        prefix="etiqueta-nova"
        nameLabel="Nova etiqueta"
        values={{
          name: failure?.values?.name ?? "",
          color: failure?.values?.color ?? "NEUTRAL",
        }}
        errors={failure?.fieldErrors}
      />
      <SubmitButton className="justify-self-start" pendingLabel="Criando…">
        <Plus className="size-4" aria-hidden />
        Criar etiqueta
      </SubmitButton>
    </form>
  );
}

function EditLabelForm({
  projectId,
  label,
  timeZone,
  onDone,
}: {
  projectId: string;
  label: ProjectLabel;
  timeZone: string;
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(updateLabelAction);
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
          subject="Esta etiqueta foi alterada"
          timeZone={timeZone}
        />
      ) : failure && !failure.fieldErrors ? (
        <FormMessage state={failure} />
      ) : null}
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="labelId" value={label.id} />
      <input type="hidden" name="version" value={label.version} />
      <LabelFields
        prefix="etiqueta-editar"
        nameLabel="Nome"
        values={{
          name: failure?.values?.name ?? label.name,
          color: failure?.values?.color ?? label.color,
        }}
        errors={failure?.fieldErrors}
      />
      <SubmitButton className="justify-self-start">Salvar</SubmitButton>
    </form>
  );
}

/** Seção Etiquetas das configurações (D25). Sem `readOnly`, exige Administrar. */
export function LabelSettings({
  projectId,
  labels,
  timeZone,
  readOnly = false,
}: {
  projectId: string;
  labels: ProjectLabel[];
  timeZone: string;
  readOnly?: boolean;
}) {
  // Guarda só o id: a etiqueta é lida das props, para a versão recarregada chegar ao diálogo.
  const [editingId, setEditing] = useState<string | null>(null);
  const editing = labels.find((label) => label.id === editingId) ?? null;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const close = useCallback(() => setEditing(null), []);
  const ids = labels.map((label) => label.id);

  return (
    <div className="grid gap-4">
      {readOnly ? null : <CreateLabelForm projectId={projectId} />}
      {labels.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed px-4 py-6 text-center text-sm">
          Nenhuma etiqueta ainda.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border" aria-label="Etiquetas">
          {labels.map((label, index) => (
            <li
              key={label.id}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5"
            >
              <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                <LabelChip name={label.name} color={label.color} />
                {label.archived ? (
                  <Badge variant="outline">Arquivada</Badge>
                ) : null}
                <span className="text-muted-foreground text-sm tabular-nums">
                  {taskCountLabel(label.taskCount)}
                </span>
              </span>
              {readOnly ? null : (
                <span className="flex items-center gap-1">
                  <ReorderButtons
                    action={reorderLabelsAction}
                    scope={{ name: "projectId", id: projectId }}
                    ids={ids}
                    index={index}
                    name={label.name}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar ${label.name}`}
                    onClick={(event) => {
                      triggerRef.current = event.currentTarget;
                      setEditing(label.id);
                    }}
                  >
                    <Pencil className="size-4" aria-hidden />
                  </Button>
                  <IconActionForm
                    action={
                      label.archived ? restoreLabelAction : archiveLabelAction
                    }
                    fields={{
                      projectId,
                      labelId: label.id,
                      version: label.version,
                    }}
                    label={`${label.archived ? "Restaurar" : "Arquivar"} ${label.name}`}
                    icon={
                      label.archived ? (
                        <ArchiveRestore className="size-4" aria-hidden />
                      ) : (
                        <Archive className="size-4" aria-hidden />
                      )
                    }
                  />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {readOnly ? null : (
        <p className="text-muted-foreground text-sm">
          Arquivar tira a etiqueta da escolha e dos filtros, mas ela continua
          nas tarefas que já a têm.
        </p>
      )}

      <Dialog
        open={editing !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) close();
        }}
      >
        {editing ? (
          <DialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              triggerRef.current?.focus();
            }}
          >
            <DialogHeader>
              <DialogTitle>Editar {editing.name}</DialogTitle>
              <DialogDescription>
                A mudança aparece em todas as tarefas com esta etiqueta.
              </DialogDescription>
            </DialogHeader>
            <EditLabelForm
              key={`${editing.id}:${editing.version}`}
              projectId={projectId}
              label={editing}
              timeZone={timeZone}
              onDone={close}
            />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
