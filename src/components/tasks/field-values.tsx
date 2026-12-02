"use client";

import { Pencil } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConflictAlert } from "@/components/forms/conflict-alert";
import { Field } from "@/components/forms/field";
import { FieldsetError } from "@/components/forms/fieldset-error";
import { FormMessage } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextareaField } from "@/components/forms/textarea-field";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { FIELD_TYPE_ICONS } from "@/components/tasks/field-type-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  MAX_FIELD_TEXT,
  fieldNumberInput,
  formatFieldNumber,
} from "@/lib/custom-fields";
import { formatDateOnly } from "@/lib/dates";
import { setTaskFieldValueAction } from "@/server/tasks/actions";
import type { TaskFieldEntry } from "@/server/tasks/queries";

const missing = <span className="text-muted-foreground">—</span>;

/** O valor gravado como o formulário envia (D27): é o que o campo de edição começa mostrando. */
function rawValue(field: TaskFieldEntry): string {
  const value = field.value;
  if (!value) return field.type === "CHECKBOX" ? "false" : "";
  if ("textValue" in value) return value.textValue;
  if ("numberValue" in value) return fieldNumberInput(value.numberValue);
  if ("dateValue" in value) return value.dateValue;
  if ("booleanValue" in value) return "true";
  return value.optionIds.join(",");
}

const optionLabel = (option: { label: string; archived: boolean }) =>
  option.archived ? `${option.label} (arquivada)` : option.label;

function ValueView({ field }: { field: TaskFieldEntry }) {
  const value = field.value;
  if (field.type === "CHECKBOX") return <>{value ? "Sim" : "Não"}</>;
  if (!value) return missing;
  if ("textValue" in value)
    return (
      <span className="break-words whitespace-pre-line">{value.textValue}</span>
    );
  if ("numberValue" in value)
    return (
      <span className="tabular-nums">
        {formatFieldNumber(value.numberValue)}
      </span>
    );
  if ("dateValue" in value)
    return (
      <span className="tabular-nums">{formatDateOnly(value.dateValue)}</span>
    );
  if ("optionIds" in value) {
    const chosen = value.optionIds
      .map((id) => field.options.find((option) => option.id === id))
      .filter((option) => option !== undefined);
    if (chosen.length === 0) return missing;
    if (field.type === "SINGLE_SELECT") {
      const [option] = chosen;
      return (
        <span>
          {option.label}
          {option.archived ? (
            <span className="text-muted-foreground font-normal">
              {" "}
              (arquivada)
            </span>
          ) : null}
        </span>
      );
    }
    return (
      <span className="flex flex-wrap gap-1.5">
        {chosen.map((option) => (
          <Badge
            key={option.id}
            variant="outline"
            className={option.archived ? "border-dashed" : undefined}
          >
            {optionLabel(option)}
          </Badge>
        ))}
      </span>
    );
  }
  return missing;
}

/** Controle por tipo (D27); o servidor valida de novo com `parseFieldValue`. */
function ValueControl({
  field,
  initial,
  errors,
}: {
  field: TaskFieldEntry;
  initial: string;
  errors?: string[];
}) {
  const id = `campo-valor-${field.id}`;
  const [checked, setChecked] = useState(initial === "true");
  const [picked, setPicked] = useState(() =>
    initial ? initial.split(",") : [],
  );
  switch (field.type) {
    case "TEXT":
      return (
        <TextareaField
          id={id}
          label={field.name}
          name="value"
          rows={3}
          maxLength={MAX_FIELD_TEXT}
          defaultValue={initial}
          errors={errors}
        />
      );
    case "NUMBER":
      return (
        <Field
          id={id}
          label={field.name}
          name="value"
          inputMode="decimal"
          autoComplete="off"
          hint="Use vírgula para os decimais, como 1250,75."
          defaultValue={initial}
          errors={errors}
        />
      );
    case "DATE":
      return (
        <Field
          id={id}
          label={field.name}
          name="value"
          type="date"
          defaultValue={initial}
          errors={errors}
        />
      );
    case "SINGLE_SELECT":
      return (
        <SelectField
          id={id}
          label={field.name}
          name="value"
          defaultValue={initial}
          options={[
            { value: "", label: "Sem valor" },
            ...field.options.map((option) => ({
              value: option.id,
              label: optionLabel(option),
            })),
          ]}
          errors={errors}
        />
      );
    case "MULTI_SELECT": {
      const chosen = field.options
        .filter((option) => picked.includes(option.id))
        .map((option) => option.id);
      return (
        <fieldset
          className="grid gap-1"
          aria-describedby={errors?.length ? `${id}-erro` : undefined}
        >
          <legend className="mb-1 text-sm font-medium">{field.name}</legend>
          <input type="hidden" name="value" value={chosen.join(",")} />
          <ul className="grid max-h-56 gap-0.5 overflow-y-auto">
            {field.options.map((option) => {
              const optionId = `${id}-${option.id}`;
              return (
                <li key={option.id}>
                  <label
                    htmlFor={optionId}
                    className="hover:bg-muted/70 flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm"
                  >
                    <Checkbox
                      id={optionId}
                      checked={picked.includes(option.id)}
                      onCheckedChange={(next) =>
                        setPicked((current) =>
                          next === true
                            ? [...current, option.id]
                            : current.filter((item) => item !== option.id),
                        )
                      }
                    />
                    {optionLabel(option)}
                  </label>
                </li>
              );
            })}
          </ul>
          {errors?.length ? (
            <FieldsetError id={`${id}-erro`} message={errors[0]} />
          ) : null}
        </fieldset>
      );
    }
    case "CHECKBOX":
      return (
        <div className="grid gap-1">
          <input type="hidden" name="value" value={String(checked)} />
          <label
            htmlFor={id}
            className="flex min-h-9 items-center gap-2.5 text-sm font-medium"
          >
            <Checkbox
              id={id}
              checked={checked}
              onCheckedChange={(next) => setChecked(next === true)}
              aria-invalid={errors?.length ? true : undefined}
              aria-describedby={errors?.length ? `${id}-erro` : undefined}
            />
            {field.name}
          </label>
          {errors?.length ? (
            <p id={`${id}-erro`} className="text-destructive text-sm">
              {errors[0]}
            </p>
          ) : null}
        </div>
      );
  }
}

function FieldEditor({
  taskId,
  version,
  field,
  timeZone,
  onDone,
}: {
  taskId: string;
  version: number;
  field: TaskFieldEntry;
  timeZone: string;
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(setTaskFieldValueAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  // O botão Editar sai do DOM ao abrir: o foco vai para o controle do campo.
  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>(
        'textarea, input:not([type="hidden"]), [role="combobox"], [role="checkbox"]',
      )
      ?.focus();
  }, []);
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const initial = failure?.values?.value ?? rawValue(field);
  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-3">
      {failure?.conflict ? (
        <ConflictAlert
          conflict={failure.conflict}
          subject="Esta tarefa foi alterada"
          timeZone={timeZone}
        />
      ) : failure && !failure.fieldErrors ? (
        <FormMessage state={failure} />
      ) : null}
      <input type="hidden" name="taskId" value={taskId} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="fieldId" value={field.id} />
      <ValueControl
        key={initial}
        field={field}
        initial={initial}
        errors={failure?.fieldErrors?.value}
      />
      <span className="flex flex-wrap gap-2">
        <SubmitButton size="sm" aria-label={`Salvar ${field.name}`}>
          Salvar
        </SubmitButton>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
      </span>
    </form>
  );
}

function FieldItem({
  taskId,
  version,
  field,
  canEdit,
  timeZone,
}: {
  taskId: string;
  version: number;
  field: TaskFieldEntry;
  canEdit: boolean;
  timeZone: string;
}) {
  const [editing, setEditing] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const stop = useCallback(() => {
    returnFocus.current = true;
    setEditing(false);
  }, []);
  // Ao sair da edição, o foco volta ao botão Editar (o formulário some do DOM).
  useEffect(() => {
    if (editing || !returnFocus.current) return;
    returnFocus.current = false;
    editRef.current?.focus();
  }, [editing]);
  const Icon = FIELD_TYPE_ICONS[field.type];
  const editable = canEdit && field.active;
  return (
    // No celular: nome e Editar na primeira linha, valor (ou edição) embaixo; no desktop, uma linha só.
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(8rem,14rem)_minmax(0,1fr)_auto] sm:items-start">
      <span className="text-muted-foreground col-start-1 row-start-1 flex min-w-0 items-center gap-1.5 text-sm sm:pt-0.5">
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span className="break-words">{field.name}</span>
      </span>
      {editing ? (
        <div className="col-span-2 col-start-1 row-start-2 pt-1 sm:col-start-2 sm:row-start-1 sm:pt-0">
          <FieldEditor
            taskId={taskId}
            version={version}
            field={field}
            timeZone={timeZone}
            onDone={stop}
          />
        </div>
      ) : (
        <>
          <span className="col-start-1 row-start-2 min-w-0 font-medium sm:col-start-2 sm:row-start-1">
            <ValueView field={field} />
            {field.active ? null : (
              <Badge variant="outline" className="ms-2 align-middle">
                Campo inativo
              </Badge>
            )}
          </span>
          {editable ? (
            <Button
              ref={editRef}
              variant="ghost"
              size="icon"
              className="col-start-2 row-start-1 -my-1 justify-self-end sm:col-start-3"
              aria-label={`Editar ${field.name}`}
              onClick={() => setEditing(true)}
            >
              <Pencil className="size-4" aria-hidden />
            </Button>
          ) : null}
        </>
      )}
    </li>
  );
}

/**
 * Campos personalizados da tarefa (D27, D28): ativos sempre, inativos com valor só para leitura. Quem
 * grava valores (`task.fields`) edita um campo por vez, cada um com o seu envio.
 */
export function FieldValues({
  taskId,
  version,
  fields,
  canEdit,
  timeZone,
}: {
  taskId: string;
  version: number;
  fields: TaskFieldEntry[];
  canEdit: boolean;
  timeZone: string;
}) {
  return (
    <ul className="bg-card divide-y rounded-lg border" aria-label="Campos">
      {fields.map((field) => (
        <FieldItem
          key={field.id}
          taskId={taskId}
          version={version}
          field={field}
          canEdit={canEdit}
          timeZone={timeZone}
        />
      ))}
    </ul>
  );
}
