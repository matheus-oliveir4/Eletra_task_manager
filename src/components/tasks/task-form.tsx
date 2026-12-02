"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConflictAlert } from "@/components/forms/conflict-alert";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { PersonField } from "@/components/forms/person-field";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextareaField } from "@/components/forms/textarea-field";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { DateImpactDialog } from "@/components/tasks/date-impact-dialog";
import { IDLE_STATE, type FormState } from "@/lib/form-state";
import {
  PROJECT_PRIORITIES,
  PROJECT_PRIORITY_LABELS,
  type ProjectPriority,
} from "@/lib/projects";
import {
  TASK_TYPES,
  TASK_TYPE_LABELS,
  minutesToHours,
  type TaskType,
} from "@/lib/tasks";

type Option = { id: string; name: string };

export type TaskFormInitial = {
  id: string;
  version: number;
  title: string;
  description: string | null;
  type: TaskType;
  acceptanceCriteria: string | null;
  priority: ProjectPriority;
  listId: string | null;
  startDate: string | null;
  dueDate: string | null;
  estimateMinutes: number | null;
};

type Values = Record<
  | "title"
  | "description"
  | "type"
  | "acceptanceCriteria"
  | "priority"
  | "listId"
  | "startDate"
  | "dueDate"
  | "estimate"
  | "assigneeId",
  string
>;

type Props = {
  mode: "create" | "edit";
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  projectId: string;
  timeZone: string;
  /** Listas ativas; vazio quando é subtarefa (D5), e o campo não aparece. */
  lists: Option[];
  /** Pessoas com acesso ao projeto (D4), só na criação; atribuir depois é no detalhe. */
  members?: Option[];
  /** Número da principal, quando cria subtarefa. */
  parentNumber?: number;
  initial?: TaskFormInitial;
};

function startingValues(lists: Option[], initial?: TaskFormInitial): Values {
  return {
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    type: initial?.type ?? "ACTIVITY",
    acceptanceCriteria: initial?.acceptanceCriteria ?? "",
    priority: initial?.priority ?? "MEDIUM",
    listId: initial?.listId ?? lists[0]?.id ?? "",
    startDate: initial?.startDate ?? "",
    dueDate: initial?.dueDate ?? "",
    // Mostra o valor gravado (arredondado ao minuto), não o digitado.
    estimate:
      initial?.estimateMinutes != null
        ? minutesToHours(initial.estimateMinutes)
        : "",
    assigneeId: "",
  };
}

/** Formulário de dados da tarefa: criação (página Nova tarefa) e edição (detalhe). */
export function TaskForm({
  mode,
  action,
  projectId,
  timeZone,
  lists,
  members = [],
  parentNumber,
  initial,
}: Props) {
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
  const confirmRef = useRef<HTMLInputElement>(null);
  const failure = state.status === "error" ? state : null;
  const impact = state.status === "needs_confirmation" ? state : null;
  // A resposta cujo diálogo a pessoa já fechou; outra resposta abre de novo.
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);

  const defaults: Values = {
    ...startingValues(lists, initial),
    ...(failure ?? impact)?.values,
  };
  // Remonta os campos quando os valores de partida mudam (erro devolvido ou versão nova após salvar).
  const fieldsKey = JSON.stringify([initial?.version, defaults]);
  const prefix = mode === "create" ? "tarefa-nova" : "tarefa";

  /** Reenvia o formulário com a confirmação (D24); o FormData é montado na hora do envio. */
  function confirmImpact() {
    setDismissed(impact);
    if (!confirmRef.current) return;
    confirmRef.current.value = "true";
    formRef.current?.requestSubmit();
    confirmRef.current.value = "";
  }

  return (
    <form ref={formRef} action={formAction} className="grid gap-6" noValidate>
      {failure?.conflict ? (
        <ConflictAlert
          conflict={failure.conflict}
          subject="Esta tarefa foi alterada"
          timeZone={timeZone}
        />
      ) : failure ? (
        <FormMessage state={failure} />
      ) : null}
      {mode === "edit" && initial ? (
        <>
          <input type="hidden" name="taskId" value={initial.id} />
          <input type="hidden" name="version" value={initial.version} />
          <input
            ref={confirmRef}
            type="hidden"
            name="confirmImpact"
            defaultValue=""
          />
        </>
      ) : (
        <>
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="parentNumber" value={parentNumber ?? ""} />
        </>
      )}
      <TaskFields
        key={fieldsKey}
        defaults={defaults}
        lists={lists}
        members={mode === "create" ? members : null}
        errors={failure?.fieldErrors}
        prefix={prefix}
      />
      <SubmitButton
        className="justify-self-start"
        pendingLabel={mode === "create" ? "Criando…" : "Salvando…"}
      >
        {mode === "create"
          ? parentNumber
            ? "Criar subtarefa"
            : "Criar tarefa"
          : "Salvar alterações"}
      </SubmitButton>
      {mode === "edit" ? (
        <DateImpactDialog
          impact={impact && dismissed !== impact ? impact : null}
          onCancel={() => setDismissed(impact)}
          onConfirm={confirmImpact}
          onClosed={() =>
            document.getElementById(`${prefix}-vencimento`)?.focus()
          }
        />
      ) : null}
    </form>
  );
}

function TaskFields({
  defaults,
  lists,
  members,
  errors,
  prefix,
}: {
  defaults: Values;
  lists: Option[];
  members: Option[] | null;
  errors?: Record<string, string[] | undefined>;
  prefix: string;
}) {
  const id = (suffix: string) => `${prefix}-${suffix}`;
  return (
    <div className="grid gap-6">
      <fieldset className="grid gap-4">
        <legend className="font-display mb-2 text-lg font-semibold">
          Identificação
        </legend>
        <Field
          id={id("titulo")}
          label="Título"
          name="title"
          autoComplete="off"
          required
          maxLength={200}
          defaultValue={defaults.title}
          errors={errors?.title}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id={id("tipo")}
            label="Tipo"
            name="type"
            defaultValue={defaults.type}
            options={TASK_TYPES.map((value) => ({
              value,
              label: TASK_TYPE_LABELS[value],
            }))}
            errors={errors?.type}
          />
          {lists.length > 0 ? (
            <SelectField
              id={id("lista")}
              label="Lista"
              name="listId"
              required
              defaultValue={defaults.listId}
              options={lists.map((list) => ({
                value: list.id,
                label: list.name,
              }))}
              errors={errors?.listId}
            />
          ) : null}
        </div>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="font-display mb-2 text-lg font-semibold">
          Planejamento
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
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
          {members ? (
            <PersonField
              searchPlaceholder="Buscar por nome"
              id={id("responsavel")}
              label="Responsável (opcional)"
              name="assigneeId"
              defaultValue={defaults.assigneeId}
              options={[
                { value: "", label: "Sem responsável" },
                ...members.map((member) => ({
                  value: member.id,
                  label: member.name,
                })),
              ]}
              errors={errors?.assigneeId}
            />
          ) : null}
          <Field
            id={id("inicio")}
            label="Início (opcional)"
            name="startDate"
            type="date"
            defaultValue={defaults.startDate}
            errors={errors?.startDate}
          />
          <Field
            id={id("vencimento")}
            label="Vencimento (opcional)"
            name="dueDate"
            type="date"
            defaultValue={defaults.dueDate}
            errors={errors?.dueDate}
          />
          <Field
            id={id("estimativa")}
            label="Estimativa em horas (opcional)"
            name="estimate"
            inputMode="decimal"
            autoComplete="off"
            maxLength={8}
            hint="Até duas casas, como 1,5. Guardada ao minuto."
            defaultValue={defaults.estimate}
            errors={errors?.estimate}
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
          maxLength={10_000}
          rows={4}
          defaultValue={defaults.description}
          errors={errors?.description}
        />
        <TextareaField
          id={id("criterios")}
          label="Critérios de aceite (opcional)"
          name="acceptanceCriteria"
          maxLength={5_000}
          rows={3}
          defaultValue={defaults.acceptanceCriteria}
          errors={errors?.acceptanceCriteria}
        />
      </fieldset>
    </div>
  );
}
