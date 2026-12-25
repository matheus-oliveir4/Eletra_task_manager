"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { PersonField } from "@/components/forms/person-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextareaField } from "@/components/forms/textarea-field";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { DateTimeField } from "@/components/sprints/date-time-field";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import type { FormState } from "@/lib/form-state";

export type SprintFormValues = {
  name?: string;
  goal?: string;
  ownerId?: string;
  startsAt?: string;
  endsAt?: string;
};

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/**
 * Formulário de sprint, compartilhado entre a criação (diálogo) e a edição. Os valores devolvidos pelo servidor
 * numa recusa têm prioridade sobre os iniciais: a pessoa não perde o que digitou. O erro de cada campo vem do
 * servidor (`name`, `endsAt`…), que é quem conhece as regras.
 */
export function SprintForm({
  action,
  hidden,
  members,
  timeZone,
  initial = {},
  submitLabel,
  pendingLabel,
  onDone,
}: {
  action: Action;
  /** Campos ocultos fixos: `projectId` na criação; `sprintId` e `version` na edição. */
  hidden: Record<string, string>;
  members: Array<{ id: string; name: string }>;
  timeZone: string;
  initial?: SprintFormValues;
  submitLabel: string;
  pendingLabel: string;
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(action);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status !== "success") return;
    toast.success(state.message);
    onDone();
  }, [state, onDone]);
  const value = (key: keyof SprintFormValues) =>
    failure?.values?.[key] ?? initial[key] ?? "";
  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failure && !failure.fieldErrors ? <FormMessage state={failure} /> : null}
      {Object.entries(hidden).map(([name, fixed]) => (
        <input key={name} type="hidden" name={name} value={fixed} />
      ))}
      <Field
        key={`name:${value("name")}`}
        id="sprint-nome"
        label="Nome"
        name="name"
        autoComplete="off"
        required
        maxLength={80}
        placeholder="Sprint 12"
        defaultValue={value("name")}
        errors={failure?.fieldErrors?.name}
      />
      <TextareaField
        key={`goal:${value("goal")}`}
        id="sprint-objetivo"
        label="Objetivo (opcional)"
        name="goal"
        rows={2}
        maxLength={500}
        placeholder="O que esta sprint precisa entregar"
        defaultValue={value("goal")}
        errors={failure?.fieldErrors?.goal}
      />
      <PersonField
        id="sprint-responsavel"
        label="Responsável"
        name="ownerId"
        required
        options={members.map((member) => ({
          value: member.id,
          label: member.name,
        }))}
        defaultValue={value("ownerId")}
        errors={failure?.fieldErrors?.ownerId}
        searchPlaceholder="Buscar pessoa"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <DateTimeField
          key={`startsAt:${value("startsAt")}`}
          label="Início"
          name="startsAt"
          defaultValue={value("startsAt")}
          errors={failure?.fieldErrors?.startsAt}
        />
        <DateTimeField
          key={`endsAt:${value("endsAt")}`}
          label="Término"
          name="endsAt"
          defaultValue={value("endsAt")}
          errors={failure?.fieldErrors?.endsAt}
        />
      </div>
      <p className="text-muted-foreground text-sm">
        Horários no fuso da organização ({timeZone}).
      </p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <SubmitButton pendingLabel={pendingLabel}>{submitLabel}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
