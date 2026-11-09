"use client";

import { useActionState, useRef } from "react";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { IDLE_STATE, type FormState } from "@/lib/form-state";
import { PASSWORD_MIN } from "@/lib/validation/users";

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
};

export function SetPasswordForm({ action, submitLabel }: Props) {
  const [state, formAction] = useActionState(action, IDLE_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, state.status === "error" ? state : null);
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  return (
    <form ref={formRef} action={formAction} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      <Field
        label="Nova senha"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        hint={`Mínimo de ${PASSWORD_MIN} caracteres. Frases longas são mais seguras.`}
        errors={errors?.password}
      />
      <Field
        label="Confirme a senha"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
        errors={errors?.confirmPassword}
      />
      <SubmitButton pendingLabel="Salvando…">{submitLabel}</SubmitButton>
    </form>
  );
}
