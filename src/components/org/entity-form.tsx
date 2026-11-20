"use client";

import { CircleAlert, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextareaField } from "@/components/forms/textarea-field";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";
import { IDLE_STATE, type FormState } from "@/lib/form-state";
import { ORG_KINDS, type OrgKind } from "./org-kinds";

export type EntityFormInitial = {
  id: string;
  version: number;
  name: string;
  description: string | null;
};

type Props = {
  kind: OrgKind;
  mode: "create" | "edit";
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  timeZone: string;
  initial?: EntityFormInitial;
  onSuccess?: (state: Extract<FormState, { status: "success" }>) => void;
};

/** Formulário de nome e descrição, comum a equipes e espaços. */
export function EntityForm({
  kind,
  mode,
  action,
  timeZone,
  initial,
  onSuccess,
}: Props) {
  const router = useRouter();
  const config = ORG_KINDS[kind];
  const [state, formAction] = useActionState(
    async (previous: FormState, data: FormData): Promise<FormState> => {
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
    IDLE_STATE,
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
  const name = values?.name ?? initial?.name ?? "";
  const description = values?.description ?? initial?.description ?? "";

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
              {config.changedBy} por {conflict.by ?? "outra pessoa"}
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
          <input type="hidden" name={config.idField} value={initial.id} />
          <input type="hidden" name="version" value={initial.version} />
        </>
      ) : null}
      <Field
        key={`name:${name}`}
        id={`${kind}-nome`}
        label="Nome"
        name="name"
        autoComplete="off"
        required
        maxLength={80}
        defaultValue={name}
        errors={errors?.name}
      />
      <TextareaField
        key={`description:${description}`}
        id={`${kind}-descricao`}
        label="Descrição (opcional)"
        name="description"
        maxLength={500}
        rows={3}
        defaultValue={description}
        errors={errors?.description}
      />
      <SubmitButton
        className="justify-self-start"
        pendingLabel={mode === "create" ? "Criando…" : "Salvando…"}
      >
        {mode === "create"
          ? `Criar ${kind === "team" ? "equipe" : "espaço"}`
          : "Salvar alterações"}
      </SubmitButton>
    </form>
  );
}
