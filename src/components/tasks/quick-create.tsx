"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { quickCreateTaskAction } from "@/server/tasks/actions";

/**
 * Criação rápida (R8): só título e lista; o resto se completa no detalhe. Com `group`, é a variante de rodapé
 * do grupo (L3): sem seletor de lista, a tarefa vai para a lista do grupo.
 */
export function QuickCreate({
  projectId,
  lists = [],
  defaultListId,
  group,
  idSuffix = "",
}: {
  projectId: string;
  lists?: { id: string; name: string }[];
  /** Lista do filtro atual, se houver. */
  defaultListId?: string;
  /** Lista do grupo onde o rodapé aparece. */
  group?: { id: string; name: string };
  /** Para a mesma criação aparecer em dois lugares da página (tabela e cartões) sem repetir `id`. */
  idSuffix?: string;
}) {
  // O aviso sai aqui, quando o resultado é conhecido: o formulário pode desmontar na mesma hora (a primeira
  // tarefa troca o estado vazio pelos grupos) e um efeito não rodaria.
  const [state, formAction] = useSafeAction(async (previous, data) => {
    const result = await quickCreateTaskAction(previous, data);
    if (result.status === "success") toast.success(result.message);
    return result;
  });
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  const grouped = Boolean(group);
  useEffect(() => {
    if (state.status !== "success" || !grouped) return;
    // O formulário limpa sozinho ao terminar a ação; o foco fica para a próxima tarefa do mesmo grupo, mas só se
    // ninguém o levou para outro lugar (digitando em outro grupo, por exemplo).
    const form = formRef.current;
    const active = document.activeElement;
    if (!form || (active !== document.body && !form.contains(active))) return;
    form.querySelector<HTMLInputElement>('input[name="title"]')?.focus();
  }, [state, grouped]);
  const title = failure?.values?.title ?? "";
  const listId =
    group?.id ??
    failure?.values?.listId ??
    (lists.some((list) => list.id === defaultListId)
      ? defaultListId
      : lists[0]?.id) ??
    "";

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      aria-label={
        group ? `Nova tarefa em ${group.name}` : "Criação rápida de tarefa"
      }
      className="grid gap-3"
    >
      {failure && !failure.fieldErrors ? <FormMessage state={failure} /> : null}
      <input type="hidden" name="projectId" value={projectId} />
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
        <Field
          key={`title:${title}`}
          id={
            group
              ? `tarefa-rapida-${group.id}-titulo${idSuffix}`
              : "tarefa-rapida-titulo"
          }
          label={group ? `Nova tarefa em ${group.name}` : "Nova tarefa"}
          labelClassName={group ? "sr-only" : undefined}
          name="title"
          autoComplete="off"
          required
          maxLength={200}
          placeholder={
            group ? `Nova tarefa em ${group.name}` : "O que precisa ser feito?"
          }
          defaultValue={title}
          errors={failure?.fieldErrors?.title}
        />
        {!group && lists.length > 1 ? (
          <SelectField
            key={`list:${listId}`}
            id="tarefa-rapida-lista"
            label="Lista"
            name="listId"
            defaultValue={listId}
            options={lists.map((list) => ({
              value: list.id,
              label: list.name,
            }))}
            errors={failure?.fieldErrors?.listId}
          />
        ) : (
          <input type="hidden" name="listId" value={listId} />
        )}
        <SubmitButton pendingLabel="Criando…">
          <Plus className="size-4" aria-hidden />
          Criar
        </SubmitButton>
      </div>
      {(group || lists.length <= 1) && failure?.fieldErrors?.listId ? (
        <FormMessage
          state={{
            status: "error",
            message: failure.fieldErrors.listId.join(" "),
          }}
        />
      ) : null}
    </form>
  );
}
