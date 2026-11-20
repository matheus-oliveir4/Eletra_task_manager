"use client";

import { CircleAlert, RefreshCw } from "lucide-react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { useActionState, useRef, useState } from "react";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextareaField } from "@/components/forms/textarea-field";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";
import { IDLE_STATE, type FormState } from "@/lib/form-state";
import {
  PROJECT_PRIORITIES,
  PROJECT_PRIORITY_LABELS,
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  type ProjectPriority,
  type ProjectStatus,
} from "@/lib/projects";

export type ProjectSpaceOption = {
  id: string;
  name: string;
  folders: { id: string; name: string }[];
};

export type ProjectFormInitial = {
  id: string;
  version: number;
  name: string;
  description: string | null;
  objective: string | null;
  scope: string | null;
  spaceId: string;
  folderId: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  priority: ProjectPriority;
  status: ProjectStatus;
};

type Values = Record<
  | "name"
  | "description"
  | "objective"
  | "scope"
  | "spaceId"
  | "folderId"
  | "plannedStart"
  | "plannedEnd"
  | "priority"
  | "status",
  string
>;

type Props = {
  mode: "create" | "edit";
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  timeZone: string;
  /** Espaços que podem receber o projeto, com as pastas de cada um. */
  spaces: ProjectSpaceOption[];
  initial?: ProjectFormInitial;
  /** Prefixo dos ids dos campos, para não colidir com outro formulário na mesma tela. */
  idPrefix?: string;
};

function startingValues(
  spaces: ProjectSpaceOption[],
  initial?: ProjectFormInitial,
): Values {
  return {
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    objective: initial?.objective ?? "",
    scope: initial?.scope ?? "",
    spaceId: initial?.spaceId ?? (spaces.length === 1 ? spaces[0].id : ""),
    folderId: initial?.folderId ?? "",
    plannedStart: initial?.plannedStart ?? "",
    plannedEnd: initial?.plannedEnd ?? "",
    priority: initial?.priority ?? "MEDIUM",
    status: initial?.status ?? "PLANNED",
  };
}

/** Formulário de dados do projeto: criação em /projetos/novo e edição nas configurações. */
export function ProjectForm({
  mode,
  action,
  timeZone,
  spaces,
  initial,
  idPrefix = "projeto",
}: Props) {
  const router = useRouter();
  const [state, formAction] = useActionState(
    async (previous: FormState, data: FormData): Promise<FormState> => {
      try {
        return await action(previous, data);
      } catch (error) {
        // O redirect da criação chega aqui como exceção do Next; ele precisa seguir adiante.
        unstable_rethrow(error);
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

  const defaults: Values = {
    ...startingValues(spaces, initial),
    ...failure?.values,
  };
  // Remonta os campos quando os valores de partida mudam (erro devolvido ou versão nova após salvar).
  const fieldsKey = JSON.stringify([initial?.version, defaults]);

  return (
    <form ref={formRef} action={formAction} className="grid gap-6" noValidate>
      {failure?.conflict ? (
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
              Este projeto foi alterado por{" "}
              {failure.conflict.by ?? "outra pessoa"}
              {failure.conflict.at
                ? ` em ${formatDateTime(failure.conflict.at, timeZone)}`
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
        <FormMessage state={state} />
      )}
      {mode === "edit" && initial ? (
        <>
          <input type="hidden" name="projectId" value={initial.id} />
          <input type="hidden" name="version" value={initial.version} />
        </>
      ) : null}
      <ProjectFields
        key={fieldsKey}
        defaults={defaults}
        spaces={spaces}
        errors={failure?.fieldErrors}
        idPrefix={idPrefix}
      />
      <SubmitButton
        className="justify-self-start"
        pendingLabel={mode === "create" ? "Criando…" : "Salvando…"}
      >
        {mode === "create" ? "Criar projeto" : "Salvar alterações"}
      </SubmitButton>
    </form>
  );
}

function ProjectFields({
  defaults,
  spaces,
  errors,
  idPrefix,
}: {
  defaults: Values;
  spaces: ProjectSpaceOption[];
  errors?: Record<string, string[] | undefined>;
  idPrefix: string;
}) {
  // Selects não controlados: o React 19 chama form.reset() depois da action, e só defaultValue
  // sobrevive a isso. O estado guarda o espaço escolhido apenas para filtrar as pastas; ao trocar de
  // espaço, a pasta escolhida sai da lista e o navegador volta para "Sem pasta".
  const [spaceId, setSpaceId] = useState(defaults.spaceId);
  const folders = spaces.find((space) => space.id === spaceId)?.folders ?? [];
  const id = (suffix: string) => `${idPrefix}-${suffix}`;

  return (
    <div className="grid gap-6">
      <fieldset className="grid gap-4">
        <legend className="font-display mb-2 text-lg font-semibold">
          Identificação
        </legend>
        <Field
          id={id("nome")}
          label="Nome"
          name="name"
          autoComplete="off"
          required
          maxLength={120}
          defaultValue={defaults.name}
          errors={errors?.name}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id={id("espaco")}
            label="Espaço"
            name="spaceId"
            required
            defaultValue={defaults.spaceId}
            onChange={(event) => setSpaceId(event.target.value)}
            options={[
              ...(defaults.spaceId
                ? []
                : [{ value: "", label: "Escolha um espaço" }]),
              ...spaces.map((space) => ({
                value: space.id,
                label: space.name,
              })),
            ]}
            errors={errors?.spaceId}
          />
          <SelectField
            id={id("pasta")}
            label="Pasta (opcional)"
            name="folderId"
            defaultValue={defaults.folderId}
            options={[
              { value: "", label: "Sem pasta" },
              ...folders.map((folder) => ({
                value: folder.id,
                label: folder.name,
              })),
            ]}
            hint={
              spaceId && folders.length === 0
                ? "Este espaço não tem pastas."
                : undefined
            }
            errors={errors?.folderId}
          />
        </div>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="font-display mb-2 text-lg font-semibold">
          Andamento
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id={id("situacao")}
            label="Situação"
            name="status"
            defaultValue={defaults.status}
            options={PROJECT_STATUSES.map((value) => ({
              value,
              label: PROJECT_STATUS_LABELS[value],
            }))}
            errors={errors?.status}
          />
          <SelectField
            id={id("prioridade")}
            label="Prioridade"
            name="priority"
            defaultValue={defaults.priority}
            options={PROJECT_PRIORITIES.map((value) => ({
              value,
              label: PROJECT_PRIORITY_LABELS[value],
            }))}
            errors={errors?.priority}
          />
          <Field
            id={id("inicio")}
            label="Início previsto (opcional)"
            name="plannedStart"
            type="date"
            defaultValue={defaults.plannedStart}
            errors={errors?.plannedStart}
          />
          <Field
            id={id("termino")}
            label="Término previsto (opcional)"
            name="plannedEnd"
            type="date"
            defaultValue={defaults.plannedEnd}
            errors={errors?.plannedEnd}
          />
        </div>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="font-display mb-2 text-lg font-semibold">
          Detalhes
        </legend>
        <TextareaField
          id={id("descricao")}
          label="Descrição (opcional)"
          name="description"
          maxLength={4000}
          rows={3}
          defaultValue={defaults.description}
          errors={errors?.description}
        />
        <TextareaField
          id={id("objetivo")}
          label="Objetivo (opcional)"
          name="objective"
          maxLength={4000}
          rows={3}
          defaultValue={defaults.objective}
          errors={errors?.objective}
        />
        <TextareaField
          id={id("escopo")}
          label="Escopo (opcional)"
          name="scope"
          maxLength={4000}
          rows={3}
          defaultValue={defaults.scope}
          errors={errors?.scope}
        />
      </fieldset>
    </div>
  );
}
