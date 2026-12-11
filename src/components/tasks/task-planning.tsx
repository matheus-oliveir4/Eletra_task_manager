"use client";

import { useOptimistic } from "react";
import { Field } from "@/components/forms/field";
import { SelectField } from "@/components/forms/select-field";
import { DateImpactDialog } from "@/components/tasks/date-impact-dialog";
import { useDateDraft, useDateImpact } from "@/components/tasks/date-draft";
import { ActionForm } from "@/components/tasks/task-people";
import { blockTypeahead } from "@/lib/block-typeahead";
import type { FormState } from "@/lib/form-state";
import {
  PROJECT_PRIORITIES,
  PROJECT_PRIORITY_LABELS,
  type ProjectPriority,
} from "@/lib/projects";
import {
  changeTaskDueDateAction,
  changeTaskPriorityAction,
} from "@/server/tasks/actions";

/** Prioridade em Detalhes (task.update): escolher já grava. */
export function TaskPrioritySelect({
  taskId,
  version,
  priority,
  timeZone,
}: {
  taskId: string;
  version: number;
  priority: ProjectPriority;
  timeZone: string;
}) {
  const [shown, setShown] = useOptimistic<string>(priority);
  return (
    <ActionForm
      taskId={taskId}
      action={changeTaskPriorityAction}
      label="Mudar prioridade"
      timeZone={timeZone}
    >
      {(failure, save) => (
        <SelectField
          id="tarefa-detalhe-prioridade"
          label="Prioridade"
          labelClassName="sr-only"
          value={shown}
          onTriggerKeyDown={blockTypeahead}
          onChange={(event) => {
            const next = event.target.value;
            if (next === shown) return;
            save({ taskId, version: String(version), priority: next }, () =>
              setShown(next),
            );
          }}
          options={PROJECT_PRIORITIES.map((value) => ({
            value,
            label: PROJECT_PRIORITY_LABELS[value],
          }))}
          errors={failure?.fieldErrors?.priority}
        />
      )}
    </ActionForm>
  );
}

function DueDateControl({
  value,
  errors,
  state,
  onSave,
}: {
  value: string;
  errors?: string[];
  state: FormState;
  onSave: (next: string, extra?: Record<string, string>) => void;
}) {
  const draft = useDateDraft(value, onSave);
  const { impact, pendingDate, close } = useDateImpact(state);
  return (
    <>
      <Field
        {...draft}
        id="tarefa-detalhe-vencimento"
        name="dueDate"
        type="date"
        label="Vencimento"
        labelClassName="sr-only"
        errors={errors}
      />
      <DateImpactDialog
        impact={impact}
        onCancel={close}
        onConfirm={() => {
          close();
          if (pendingDate !== undefined)
            onSave(pendingDate, { confirmImpact: "true" });
        }}
        onClosed={() => draft.ref.current?.focus()}
      />
    </>
  );
}

/** Vencimento em Detalhes (task.update): Enter ou sair do campo gravam; Esc cancela (R2). */
export function TaskDueDateField({
  taskId,
  version,
  dueDate,
  timeZone,
}: {
  taskId: string;
  version: number;
  dueDate: string | null;
  timeZone: string;
}) {
  const [shown, setShown] = useOptimistic(dueDate ?? "");
  return (
    <ActionForm
      taskId={taskId}
      action={changeTaskDueDateAction}
      label="Mudar vencimento"
      timeZone={timeZone}
    >
      {(failure, save, state) => (
        <DueDateControl
          value={shown}
          errors={failure?.fieldErrors?.dueDate}
          state={state}
          onSave={(next, extra) =>
            save(
              { taskId, version: String(version), dueDate: next, ...extra },
              () => setShown(next),
            )
          }
        />
      )}
    </ActionForm>
  );
}
