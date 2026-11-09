"use client";

import { useActionState, useRef } from "react";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { IDLE_STATE } from "@/lib/form-state";
import { updateProfileAction } from "@/server/auth/actions";

export function ProfileForm({
  name,
  version,
}: {
  name: string;
  version: number;
}) {
  const [state, formAction] = useActionState(updateProfileAction, IDLE_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  const errors = failure?.fieldErrors;
  const typedName = failure?.values?.name;
  return (
    <form
      ref={formRef}
      action={formAction}
      className="grid max-w-md gap-4"
      noValidate
    >
      <FormMessage state={state} />
      <input type="hidden" name="version" value={version} />
      {/* O React 19 limpa campos não controlados após cada action. O valor digitado volta
          por defaultValue; a key é uma garantia extra: remonta o campo quando o valor
          devolvido pelo servidor (ou o nome salvo) muda, evitando valor desatualizado. */}
      <Field
        key={typedName ?? `salvo:${name}:${version}`}
        label="Nome"
        name="name"
        autoComplete="name"
        defaultValue={typedName ?? name}
        required
        errors={errors?.name}
      />
      <SubmitButton className="justify-self-start">Salvar perfil</SubmitButton>
    </form>
  );
}
