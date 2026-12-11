"use client";

import { Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Field } from "@/components/forms/field";
import { FieldsetError } from "@/components/forms/fieldset-error";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextareaField } from "@/components/forms/textarea-field";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { FIELD_TYPE_ICONS } from "@/components/tasks/field-type-icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  CUSTOM_FIELD_TYPES,
  CUSTOM_FIELD_TYPE_LABELS,
  type CustomFieldType,
  isSelectType,
} from "@/lib/custom-fields";
import { createFieldAction } from "@/server/tasks/workflow-actions";

const TYPE_LABEL_ID = "coluna-nova-tipo-rotulo";
/** Id que nenhum formulário tem: o RadioGroup fica fora do `reset` do formulário. */
const NO_FORM = "coluna-nova-sem-formulario";

/** Os seis tipos como botões de escolha (captura 09), no `RadioGroup` do design system. */
function TypeChoice({
  value,
  onChange,
  errors,
}: {
  value: string;
  onChange: (type: string) => void;
  errors?: string[];
}) {
  return (
    <div className="grid gap-1.5">
      <span id={TYPE_LABEL_ID} className="text-sm leading-none font-medium">
        Tipo
      </span>
      <RadioGroup
        // Depois da action o React reinicia o formulário e o Radix devolve o grupo ao valor de quando montou
        // (o tipo voltaria a Texto num erro). Sem formulário associado, o grupo não ouve o reset; o tipo vai
        // no campo oculto `type` do formulário.
        form={NO_FORM}
        value={value}
        onValueChange={onChange}
        aria-labelledby={TYPE_LABEL_ID}
        aria-describedby={errors?.length ? "coluna-nova-tipo-erro" : undefined}
        className="grid-cols-2"
      >
        {CUSTOM_FIELD_TYPES.map((type) => {
          const Icon = FIELD_TYPE_ICONS[type];
          return (
            <label
              key={type}
              className="hover:bg-muted/60 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent has-focus-visible:ring-ring/50 flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-sm has-focus-visible:ring-3"
            >
              <RadioGroupItem value={type} />
              <Icon className="size-4 shrink-0" aria-hidden />
              {CUSTOM_FIELD_TYPE_LABELS[type]}
            </label>
          );
        })}
      </RadioGroup>
      {errors?.length ? (
        <FieldsetError id="coluna-nova-tipo-erro" message={errors[0]} />
      ) : null}
    </div>
  );
}

function NewColumnForm({
  projectId,
  onDone,
}: {
  projectId: string;
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(createFieldAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  // O tipo decide se as opções aparecem; a cada resposta com erro, volta ao que o servidor devolveu.
  const [type, setType] = useState<string>("TEXT");
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    if (failure) setType(failure.values?.type ?? "TEXT");
  }
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const withOptions = isSelectType(type as CustomFieldType);
  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failure && !failure.fieldErrors ? <FormMessage state={failure} /> : null}
      <input type="hidden" name="projectId" value={projectId} />
      <Field
        key={`name:${failure?.values?.name ?? ""}`}
        id="coluna-nova-nome"
        label="Nome do campo"
        name="name"
        autoComplete="off"
        required
        maxLength={60}
        placeholder="Pontos da história"
        defaultValue={failure?.values?.name ?? ""}
        errors={failure?.fieldErrors?.name}
      />
      <input type="hidden" name="type" value={type} />
      <TypeChoice
        value={type}
        onChange={setType}
        errors={failure?.fieldErrors?.type}
      />
      {withOptions ? (
        <TextareaField
          key={`options:${failure?.values?.options ?? ""}`}
          id="coluna-nova-opcoes"
          label="Opções (uma por linha)"
          name="options"
          rows={3}
          placeholder={"Web\nMobile\nAPI"}
          defaultValue={failure?.values?.options ?? ""}
          errors={failure?.fieldErrors?.options}
        />
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <SubmitButton pendingLabel="Criando…">Criar coluna</SubmitButton>
      </DialogFooter>
    </form>
  );
}

/**
 * R4: o "+" no fim do cabeçalho da tabela. Abre o diálogo "Nova coluna", que cria o campo pela action das
 * Configurações (mesmos limites e erros). Só é montado para quem administra o projeto (`canConfigureFields`);
 * a action recusa quem não pode. O formulário só existe com o diálogo aberto, então reabrir o devolve limpo.
 */
export function NewColumnButton({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Plus aria-hidden />
        <span className="sr-only">Nova coluna</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {open ? (
          <DialogContent
            className="sm:max-w-md"
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              triggerRef.current?.focus();
            }}
          >
            <DialogHeader>
              <DialogTitle>Nova coluna</DialogTitle>
            </DialogHeader>
            <NewColumnForm projectId={projectId} onDone={close} />
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
