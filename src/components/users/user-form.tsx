"use client";

import { CircleAlert, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";
import { IDLE_STATE, type FormState } from "@/lib/form-state";
import { ROLE_LABELS, type AssignableRole } from "@/lib/roles";

export type UserFormInitial = {
  userId: string;
  version: number;
  name: string;
  role: AssignableRole;
  contactEmail: string;
  matricula: string;
};
type Props<T> = {
  mode: "create" | "edit";
  action: (state: FormState<T>, formData: FormData) => Promise<FormState<T>>;
  assignableRoles: AssignableRole[];
  timeZone: string;
  initial?: UserFormInitial;
  onSuccess?: (state: Extract<FormState<T>, { status: "success" }>) => void;
};

export function UserForm<T>({
  mode,
  action,
  assignableRoles,
  timeZone,
  initial,
  onSuccess,
}: Props<T>) {
  const router = useRouter();
  const [state, formAction] = useActionState(
    async (previous: FormState<T>, data: FormData): Promise<FormState<T>> => {
      try {
        return await action(previous, data);
      } catch {
        return {
          status: "error",
          message: "Não foi possível salvar. Tente novamente.",
          values: Object.fromEntries(
            [...data].filter(
              (entry): entry is [string, string] =>
                typeof entry[1] === "string",
            ),
          ),
        };
      }
    },
    IDLE_STATE as FormState<T>,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") onSuccess?.(state);
  }, [state, onSuccess]);

  const errors = failure?.fieldErrors;
  const values = failure?.values;
  const conflict = failure?.conflict;
  const roleOptions = assignableRoles.map((role) => ({
    value: role,
    label: ROLE_LABELS[role],
  }));

  return (
    <form ref={formRef} action={formAction} className="grid gap-4" noValidate>
      {conflict ? (
        <Alert
          variant="destructive"
          role="alert"
          tabIndex={-1}
          data-form-message
          className="focus-visible:ring-destructive/30 outline-none focus-visible:ring-3"
        >
          <CircleAlert aria-hidden />
          <AlertDescription className="grid gap-2">
            <span>
              Este usuário foi alterado por {conflict.by ?? "outra pessoa"}
              {conflict.at
                ? ` em ${formatDateTime(conflict.at, timeZone)}`
                : ""}
              . O que você digitou foi mantido.
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
              onClick={() => router.refresh()}
            >
              <RefreshCw className="size-4" aria-hidden />
              Carregar a versão atual
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <FormMessage state={state.status === "success" ? IDLE_STATE : state} />
      )}
      {mode === "edit" && initial ? (
        <>
          <input type="hidden" name="userId" value={initial.userId} />
          <input type="hidden" name="version" value={initial.version} />
          <p className="text-muted-foreground text-sm">
            Matrícula <span className="tabular-nums">{initial.matricula}</span>
          </p>
        </>
      ) : (
        <Field
          key={`matricula:${values?.matricula ?? ""}`}
          label="Matrícula"
          name="matricula"
          autoCapitalize="characters"
          required
          defaultValue={values?.matricula ?? ""}
          errors={errors?.matricula}
        />
      )}
      <Field
        key={`name:${values?.name ?? initial?.name ?? ""}`}
        label="Nome"
        name="name"
        autoComplete="off"
        required
        defaultValue={values?.name ?? initial?.name ?? ""}
        errors={errors?.name}
      />
      <SelectField
        key={`role:${values?.role ?? initial?.role ?? "MEMBER"}`}
        label="Papel"
        name="role"
        options={roleOptions}
        defaultValue={values?.role ?? initial?.role ?? "MEMBER"}
        errors={errors?.role}
      />
      <Field
        key={`contactEmail:${values?.contactEmail ?? initial?.contactEmail ?? ""}`}
        label="E-mail de contato (opcional)"
        name="contactEmail"
        type="email"
        autoComplete="off"
        defaultValue={values?.contactEmail ?? initial?.contactEmail ?? ""}
        errors={errors?.contactEmail}
      />
      <SubmitButton
        className="justify-self-start"
        pendingLabel={mode === "create" ? "Cadastrando…" : "Salvando…"}
      >
        {mode === "create" ? "Cadastrar e gerar convite" : "Salvar alterações"}
      </SubmitButton>
    </form>
  );
}
