"use client";

import {
  Archive,
  ArchiveRestore,
  Copy,
  Pencil,
  Plus,
  Power,
  PowerOff,
  SlidersHorizontal,
} from "lucide-react";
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
import { IconActionForm } from "@/components/tasks/icon-action-form";
import { ReorderButtons } from "@/components/tasks/reorder-buttons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CUSTOM_FIELD_TYPES,
  CUSTOM_FIELD_TYPE_LABELS,
  type CustomFieldType,
  isSelectType,
} from "@/lib/custom-fields";
import {
  addOptionAction,
  archiveOptionAction,
  copyFieldsAction,
  createFieldAction,
  reorderFieldsAction,
  reorderOptionsAction,
  restoreOptionAction,
  setFieldActiveAction,
  updateFieldAction,
  updateOptionAction,
} from "@/server/tasks/workflow-actions";
import type {
  CopyableProject,
  FieldOption,
  ProjectField,
} from "@/server/tasks/fields";

const TYPE_OPTIONS = CUSTOM_FIELD_TYPES.map((value) => ({
  value,
  label: CUSTOM_FIELD_TYPE_LABELS[value],
}));

const optionCountLabel = (count: number) =>
  count === 1 ? "1 opção" : `${count} opções`;
const valueCountLabel = (count: number) =>
  count === 1 ? "1 tarefa com valor" : `${count} tarefas com valor`;

function FieldType({ type }: { type: CustomFieldType }) {
  const Icon = FIELD_TYPE_ICONS[type];
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1.5 text-sm">
      <Icon className="size-3.5" aria-hidden />
      {CUSTOM_FIELD_TYPE_LABELS[type]}
    </span>
  );
}

function CreateFieldForm({ projectId }: { projectId: string }) {
  const [state, formAction] = useSafeAction(createFieldAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  // O tipo decide se o campo de opções aparece; a cada resposta, volta ao que o servidor devolveu
  // (erro) ou ao padrão (sucesso, quando o formulário é limpo).
  const [type, setType] = useState<string>("TEXT");
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    setType(failure?.values?.type ?? "TEXT");
  }
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);
  const withOptions = isSelectType(type as CustomFieldType);
  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="bg-muted/40 grid gap-3 rounded-lg border p-4 sm:grid-cols-2 sm:items-start"
    >
      {failure && !failure.fieldErrors ? (
        <div className="sm:col-span-2">
          <FormMessage state={failure} />
        </div>
      ) : null}
      <input type="hidden" name="projectId" value={projectId} />
      <Field
        key={`name:${failure?.values?.name ?? ""}`}
        id="campo-novo-nome"
        label="Novo campo"
        name="name"
        autoComplete="off"
        required
        maxLength={60}
        defaultValue={failure?.values?.name ?? ""}
        errors={failure?.fieldErrors?.name}
      />
      <SelectField
        id="campo-novo-tipo"
        label="Tipo"
        name="type"
        hint="O tipo não muda depois de criado."
        options={TYPE_OPTIONS}
        value={type}
        onChange={(event) => setType(event.target.value)}
        errors={failure?.fieldErrors?.type}
      />
      {withOptions ? (
        <div className="sm:col-span-2">
          <TextareaField
            key={`options:${failure?.values?.options ?? ""}`}
            id="campo-novo-opcoes"
            label="Opções"
            name="options"
            rows={4}
            hint="Uma por linha. Dá para incluir, renomear e arquivar depois."
            defaultValue={failure?.values?.options ?? ""}
            errors={failure?.fieldErrors?.options}
          />
        </div>
      ) : null}
      <SubmitButton
        className="justify-self-start sm:col-span-2"
        pendingLabel="Criando…"
      >
        <Plus className="size-4" aria-hidden />
        Criar campo
      </SubmitButton>
    </form>
  );
}

function RenameFieldForm({
  projectId,
  field,
  timeZone,
  onDone,
}: {
  projectId: string;
  field: ProjectField;
  timeZone: string;
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(updateFieldAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const name = failure?.values?.name ?? field.name;
  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failure?.conflict ? (
        <ConflictAlert
          conflict={failure.conflict}
          subject="Este campo foi alterado"
          timeZone={timeZone}
        />
      ) : failure && !failure.fieldErrors ? (
        <FormMessage state={failure} />
      ) : null}
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="fieldId" value={field.id} />
      <input type="hidden" name="version" value={field.version} />
      <Field
        key={`name:${name}`}
        id="campo-nome"
        label="Nome"
        name="name"
        autoComplete="off"
        required
        maxLength={60}
        defaultValue={name}
        errors={failure?.fieldErrors?.name}
      />
      <SubmitButton className="justify-self-start">Salvar</SubmitButton>
    </form>
  );
}

function AddOptionForm({
  projectId,
  fieldId,
}: {
  projectId: string;
  fieldId: string;
}) {
  const [state, formAction] = useSafeAction(addOptionAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
  }, [state]);
  const label = failure?.values?.label ?? "";
  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-3">
      {failure && !failure.fieldErrors ? <FormMessage state={failure} /> : null}
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="fieldId" value={fieldId} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <Field
            key={`label:${label}`}
            id="opcao-nova"
            label="Nova opção"
            name="label"
            autoComplete="off"
            required
            maxLength={60}
            defaultValue={label}
            errors={failure?.fieldErrors?.label}
          />
        </div>
        <SubmitButton variant="secondary" pendingLabel="Adicionando…">
          <Plus className="size-4" aria-hidden />
          Adicionar opção
        </SubmitButton>
      </div>
    </form>
  );
}

function RenameOptionForm({
  projectId,
  fieldId,
  option,
  timeZone,
  onDone,
}: {
  projectId: string;
  fieldId: string;
  option: FieldOption;
  timeZone: string;
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(updateOptionAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  // O botão Renomear sai do DOM ao abrir: o foco vai para o rótulo.
  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLInputElement>('input[name="label"]')
      ?.focus();
  }, []);
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const label = failure?.values?.label ?? option.label;
  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="grid w-full gap-3"
    >
      {failure?.conflict ? (
        <ConflictAlert
          conflict={failure.conflict}
          subject="Esta opção foi alterada"
          timeZone={timeZone}
        />
      ) : failure && !failure.fieldErrors ? (
        <FormMessage state={failure} />
      ) : null}
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="fieldId" value={fieldId} />
      <input type="hidden" name="optionId" value={option.id} />
      <input type="hidden" name="version" value={option.version} />
      <Field
        key={`label:${label}`}
        id={`opcao-${option.id}-rotulo`}
        label={`Rótulo de ${option.label}`}
        name="label"
        autoComplete="off"
        required
        maxLength={60}
        defaultValue={label}
        errors={failure?.fieldErrors?.label}
      />
      <span className="flex gap-2">
        <SubmitButton aria-label={`Salvar ${option.label}`}>
          Salvar
        </SubmitButton>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
      </span>
    </form>
  );
}

/** Opções de um campo de seleção (D26): arquivar tira da escolha nova, sem mudar valores gravados. */
function OptionManager({
  projectId,
  field,
  timeZone,
}: {
  projectId: string;
  field: ProjectField;
  timeZone: string;
}) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const renaming = useRef<string | null>(null);
  const renameTriggers = useRef(new Map<string, HTMLButtonElement>());
  const startRenaming = (id: string) => {
    renaming.current = id;
    setRenamingId(id);
  };
  // Ao sair, o foco volta ao Renomear da opção (o mesmo padrão da checklist).
  const stopRenaming = useCallback(() => {
    const id = renaming.current;
    renaming.current = null;
    setRenamingId(null);
    if (id)
      requestAnimationFrame(() => renameTriggers.current.get(id)?.focus());
  }, []);
  const ids = field.options.map((option) => option.id);
  return (
    <div className="grid gap-4">
      <AddOptionForm projectId={projectId} fieldId={field.id} />
      {field.options.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nenhuma opção ainda.</p>
      ) : (
        <ul
          className="max-h-80 divide-y overflow-y-auto rounded-lg border"
          aria-label={`Opções de ${field.name}`}
        >
          {field.options.map((option, index) => (
            <li
              key={option.id}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2"
            >
              {renamingId === option.id ? (
                <RenameOptionForm
                  key={`${option.id}:${option.version}`}
                  projectId={projectId}
                  fieldId={field.id}
                  option={option}
                  timeZone={timeZone}
                  onDone={stopRenaming}
                />
              ) : (
                <>
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate">{option.label}</span>
                    {option.archived ? (
                      <Badge variant="outline">Arquivada</Badge>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-1">
                    <ReorderButtons
                      action={reorderOptionsAction}
                      scope={{ name: "projectId", id: projectId }}
                      extra={{ fieldId: field.id }}
                      ids={ids}
                      index={index}
                      name={option.label}
                    />
                    <Button
                      ref={(element) => {
                        if (element)
                          renameTriggers.current.set(option.id, element);
                        else renameTriggers.current.delete(option.id);
                      }}
                      variant="ghost"
                      size="icon"
                      aria-label={`Renomear ${option.label}`}
                      onClick={() => startRenaming(option.id)}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                    <IconActionForm
                      action={
                        option.archived
                          ? restoreOptionAction
                          : archiveOptionAction
                      }
                      fields={{
                        projectId,
                        fieldId: field.id,
                        optionId: option.id,
                        version: option.version,
                      }}
                      label={`${option.archived ? "Restaurar" : "Arquivar"} ${option.label}`}
                      icon={
                        option.archived ? (
                          <ArchiveRestore className="size-4" aria-hidden />
                        ) : (
                          <Archive className="size-4" aria-hidden />
                        )
                      }
                    />
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** D29: escolhe o projeto de origem e os campos; copia a definição, sem valores nem histórico. */
function CopyFieldsForm({
  projectId,
  copyable,
  onDone,
}: {
  projectId: string;
  copyable: CopyableProject[];
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(copyFieldsAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  const [sourceId, setSourceId] = useState(copyable[0]?.id ?? "");
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const source = copyable.find((project) => project.id === sourceId);
  const fields = source?.fields ?? [];
  const chosen = fields
    .filter((field) => selected.includes(field.id))
    .map((field) => field.id);
  const errors = failure?.fieldErrors;
  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failure && !errors ? <FormMessage state={failure} /> : null}
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="fieldIds" value={chosen.join(",")} />
      <SelectField
        id="copiar-campos-origem"
        label="Projeto de origem"
        name="sourceProjectId"
        options={copyable.map((project) => ({
          value: project.id,
          label: project.name,
        }))}
        value={sourceId}
        onChange={(event) => {
          setSourceId(event.target.value);
          setSelected([]);
        }}
        errors={errors?.sourceProjectId}
      />
      <fieldset
        className="grid gap-2"
        aria-describedby={errors?.fieldIds ? "copiar-campos-erro" : undefined}
      >
        <legend className="mb-2 text-sm font-medium">Campos</legend>
        <ul className="grid max-h-72 gap-1 overflow-y-auto">
          {fields.map((field) => {
            const id = `copiar-campo-${field.id}`;
            const checked = selected.includes(field.id);
            return (
              <li key={field.id}>
                <label
                  htmlFor={id}
                  className="hover:bg-muted/60 has-data-checked:bg-accent/60 flex cursor-pointer items-start gap-3 rounded-md px-2 py-2"
                >
                  <Checkbox
                    id={id}
                    className="mt-0.5"
                    checked={checked}
                    onCheckedChange={(next) =>
                      setSelected((current) =>
                        next === true
                          ? [...current, field.id]
                          : current.filter((item) => item !== field.id),
                      )
                    }
                  />
                  <span className="grid gap-0.5">
                    <span className="font-medium">{field.name}</span>
                    <span className="text-muted-foreground text-sm">
                      {CUSTOM_FIELD_TYPE_LABELS[field.type]}
                      {isSelectType(field.type)
                        ? ` · ${optionCountLabel(field.options.length)}`
                        : ""}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {errors?.fieldIds ? (
          <FieldsetError id="copiar-campos-erro" message={errors.fieldIds[0]} />
        ) : null}
      </fieldset>
      <SubmitButton className="justify-self-start" pendingLabel="Copiando…">
        <Copy className="size-4" aria-hidden />
        Copiar campos
      </SubmitButton>
    </form>
  );
}

/** Guarda só o id: o campo é lido das props a cada render, para a versão recarregada chegar ao diálogo. */
type DialogState =
  { kind: "rename" | "options"; fieldId: string } | { kind: "copy" };

/** Seção Campos personalizados das configurações (D26 a D29). Sem `readOnly`, exige Administrar. */
export function FieldSettings({
  projectId,
  fields,
  copyable,
  timeZone,
  readOnly = false,
}: {
  projectId: string;
  fields: ProjectField[];
  /** Projetos de origem para copiar (D29); vazio esconde o botão. */
  copyable: CopyableProject[];
  timeZone: string;
  readOnly?: boolean;
}) {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const dialogField =
    dialog && dialog.kind !== "copy"
      ? fields.find((field) => field.id === dialog.fieldId)
      : undefined;
  const isOpen = dialog?.kind === "copy" || Boolean(dialogField);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const close = useCallback(() => setDialog(null), []);
  const ids = fields.map((field) => field.id);
  const open = (next: DialogState, trigger: HTMLButtonElement) => {
    triggerRef.current = trigger;
    setDialog(next);
  };

  return (
    <div className="grid gap-4">
      {readOnly ? null : <CreateFieldForm projectId={projectId} />}
      {!readOnly && copyable.length > 0 ? (
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={(event) => open({ kind: "copy" }, event.currentTarget)}
        >
          <Copy className="size-4" aria-hidden />
          Copiar de outro projeto
        </Button>
      ) : null}
      {fields.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed px-4 py-6 text-center text-sm">
          Nenhum campo ainda.
        </p>
      ) : (
        <ul
          className="divide-y rounded-lg border"
          aria-label="Campos personalizados"
        >
          {fields.map((field, index) => {
            const activeOptions = field.options.filter(
              (option) => !option.archived,
            ).length;
            return (
              <li
                key={field.id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5"
              >
                <span className="grid min-w-0 gap-0.5">
                  <span className="flex min-w-0 flex-wrap items-center gap-2">
                    <span
                      className={
                        field.active
                          ? "truncate font-medium"
                          : "text-muted-foreground truncate font-medium"
                      }
                    >
                      {field.name}
                    </span>
                    {field.active ? null : (
                      <Badge variant="outline">Inativo</Badge>
                    )}
                  </span>
                  <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-sm">
                    <FieldType type={field.type} />
                    {isSelectType(field.type) ? (
                      <span>· {optionCountLabel(activeOptions)}</span>
                    ) : null}
                    <span className="tabular-nums">
                      · {valueCountLabel(field.valueCount)}
                    </span>
                  </span>
                </span>
                {readOnly ? null : (
                  <span className="flex items-center gap-1">
                    <ReorderButtons
                      action={reorderFieldsAction}
                      scope={{ name: "projectId", id: projectId }}
                      ids={ids}
                      index={index}
                      name={field.name}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Renomear ${field.name}`}
                      onClick={(event) =>
                        open(
                          { kind: "rename", fieldId: field.id },
                          event.currentTarget,
                        )
                      }
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                    {isSelectType(field.type) ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Opções de ${field.name}`}
                        onClick={(event) =>
                          open(
                            { kind: "options", fieldId: field.id },
                            event.currentTarget,
                          )
                        }
                      >
                        <SlidersHorizontal className="size-4" aria-hidden />
                      </Button>
                    ) : null}
                    <IconActionForm
                      action={setFieldActiveAction}
                      fields={{
                        projectId,
                        fieldId: field.id,
                        version: field.version,
                        active: String(!field.active),
                      }}
                      label={`${field.active ? "Desativar" : "Reativar"} ${field.name}`}
                      icon={
                        field.active ? (
                          <PowerOff className="size-4" aria-hidden />
                        ) : (
                          <Power className="size-4" aria-hidden />
                        )
                      }
                    />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {readOnly ? null : (
        <p className="text-muted-foreground text-sm">
          Desativar tira o campo dos formulários e filtros; os valores ficam
          guardados e voltam ao reativar.
        </p>
      )}

      <Dialog
        open={isOpen}
        onOpenChange={(next) => {
          if (!next) close();
        }}
      >
        {isOpen ? (
          <DialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              triggerRef.current?.focus();
            }}
          >
            {dialog?.kind === "copy" ? (
              <>
                <DialogHeader>
                  <DialogTitle>Copiar campos de outro projeto</DialogTitle>
                  <DialogDescription>
                    Copia nome, tipo e opções ativas. Valores e histórico ficam
                    no projeto de origem.
                  </DialogDescription>
                </DialogHeader>
                <CopyFieldsForm
                  projectId={projectId}
                  copyable={copyable}
                  onDone={close}
                />
              </>
            ) : dialogField && dialog?.kind === "rename" ? (
              <>
                <DialogHeader>
                  <DialogTitle>Renomear {dialogField.name}</DialogTitle>
                  <DialogDescription>
                    Os valores já gravados continuam no campo.
                  </DialogDescription>
                </DialogHeader>
                <RenameFieldForm
                  key={`${dialogField.id}:${dialogField.version}`}
                  projectId={projectId}
                  field={dialogField}
                  timeZone={timeZone}
                  onDone={close}
                />
              </>
            ) : dialogField ? (
              <>
                <DialogHeader>
                  <DialogTitle>Opções de {dialogField.name}</DialogTitle>
                  <DialogDescription>
                    Arquivar tira a opção da escolha; as tarefas que já a usam
                    continuam com ela.
                  </DialogDescription>
                </DialogHeader>
                <OptionManager
                  projectId={projectId}
                  field={dialogField}
                  timeZone={timeZone}
                />
              </>
            ) : null}
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
