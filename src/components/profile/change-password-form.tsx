"use client";

import { useActionState, useRef } from "react";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { IDLE_STATE } from "@/lib/form-state";
import { PASSWORD_MIN } from "@/lib/validation/users";
import { changeOwnPasswordAction } from "@/server/auth/actions";

export function ChangePasswordForm() {
  const [state, formAction] = useActionState(
    changeOwnPasswordAction,
    IDLE_STATE,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  const errors = failure?.fieldErrors;
  return (
    <form
      ref={formRef}
      action={formAction}
      className="grid max-w-md gap-4"
      noValidate
    >
      <FormMessage state={state} />
      <Field
        label="Senha atual"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        required
        errors={errors?.currentPassword}
      />
      <Field
        label="Nova senha"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        hint={`Mínimo de ${PASSWORD_MIN} caracteres.`}
        errors={errors?.password}
      />
      <Field
        label="Confirme a nova senha"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
        errors={errors?.confirmPassword}
      />
      <SubmitButton className="justify-self-start">Alterar senha</SubmitButton>
    </form>
  );
}
