"use client";

import { Search, Tags } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ConflictAlert } from "@/components/forms/conflict-alert";
import { matchesSearch } from "@/components/forms/field-value";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { LabelChip } from "@/components/tasks/label-chip";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTaskSaving } from "@/components/tasks/task-saving";
import { setTaskLabelsAction } from "@/server/tasks/actions";
import type { TaskLabel } from "@/server/tasks/queries";

/**
 * Escolha das etiquetas (D25): busca e uma caixa de seleção por etiqueta, e "Aplicar" envia o conjunto
 * inteiro em `labelIds`. Caixas de seleção reais (não itens de lista com destaque) para o leitor de tela
 * anunciar marcada ou não em cada uma. Fica dentro do formulário de quem usa (detalhe e linha da lista).
 */
export function LabelChoices({
  taskId,
  labels,
  options,
  onCancel,
}: {
  taskId: string;
  labels: TaskLabel[];
  options: TaskLabel[];
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState(() =>
    labels.map((label) => label.id),
  );
  const [search, setSearch] = useState("");
  const visible = options.filter((option) =>
    matchesSearch(option.name, search),
  );
  // Na ordem do projeto, como a tarefa mostra.
  const chosen = options
    .filter((option) => selected.includes(option.id))
    .map((option) => option.id);
  return (
    <>
      <input type="hidden" name="labelIds" value={chosen.join(",")} />
      <div className="relative">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          type="search"
          aria-label="Buscar etiqueta"
          placeholder="Buscar etiqueta"
          autoComplete="off"
          className="pl-8"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            // Enter na busca não aplica a escolha sem querer.
            if (event.key === "Enter") event.preventDefault();
          }}
        />
      </div>
      <fieldset className="grid gap-1">
        <legend className="sr-only">Etiquetas do projeto</legend>
        {visible.length === 0 ? (
          <p className="text-muted-foreground px-2 py-3 text-sm">
            Nenhuma etiqueta encontrada.
          </p>
        ) : (
          <ul className="grid max-h-64 gap-0.5 overflow-y-auto">
            {visible.map((option) => {
              const id = `etiqueta-${taskId}-${option.id}`;
              return (
                <li key={option.id}>
                  <label
                    htmlFor={id}
                    className="hover:bg-muted/70 flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5"
                  >
                    <Checkbox
                      id={id}
                      checked={selected.includes(option.id)}
                      onCheckedChange={(next) =>
                        setSelected((current) =>
                          next === true
                            ? [...current, option.id]
                            : current.filter((item) => item !== option.id),
                        )
                      }
                    />
                    <LabelChip
                      name={option.name}
                      color={option.color}
                      archived={option.archived}
                    />
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>
      {options.some((option) => option.archived) ? (
        <p className="text-muted-foreground text-xs">
          Etiqueta arquivada pode ser tirada, mas não volta depois.
        </p>
      ) : null}
      <span className="flex flex-wrap gap-2">
        <SubmitButton size="sm" pendingLabel="Aplicando…">
          Aplicar etiquetas
        </SubmitButton>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </span>
    </>
  );
}

function LabelForm({
  taskId,
  version,
  labels,
  options,
  timeZone,
  onDone,
}: {
  taskId: string;
  version: number;
  labels: TaskLabel[];
  options: TaskLabel[];
  timeZone: string;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useSafeAction(setTaskLabelsAction);
  const waiting = useTaskSaving(taskId, pending);
  const failure = state.status === "error" ? state : null;
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  return (
    <form action={formAction} noValidate className="grid gap-3">
      {failure?.conflict ? (
        <ConflictAlert
          conflict={failure.conflict}
          subject="Esta tarefa foi alterada"
          timeZone={timeZone}
        />
      ) : failure ? (
        <FormMessage state={failure} />
      ) : null}
      <input type="hidden" name="taskId" value={taskId} />
      <input type="hidden" name="version" value={version} />
      <fieldset disabled={waiting} className="contents">
        <LabelChoices
          taskId={taskId}
          labels={labels}
          options={options}
          onCancel={onDone}
        />
      </fieldset>
    </form>
  );
}

/** Etiquetas da tarefa no painel lateral do detalhe; quem aplica (`task.labels`) abre a escolha. */
export function LabelPicker({
  taskId,
  version,
  labels,
  options,
  canEdit,
  timeZone,
}: {
  taskId: string;
  version: number;
  labels: TaskLabel[];
  /** Ativas do projeto e arquivadas já aplicadas; vazia para quem não aplica. */
  options: TaskLabel[];
  canEdit: boolean;
  timeZone: string;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const waiting = useTaskSaving(taskId, false);
  return (
    <div className="grid gap-2">
      <h3 className="text-muted-foreground text-sm font-medium">Etiquetas</h3>
      {labels.length === 0 ? (
        <p className="text-muted-foreground text-sm">Sem etiquetas.</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5" aria-label="Etiquetas da tarefa">
          {labels.map((label) => (
            <li key={label.id} className="max-w-full">
              <LabelChip
                name={label.name}
                color={label.color}
                archived={label.archived}
              />
            </li>
          ))}
        </ul>
      )}
      {canEdit && options.length > 0 ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="justify-self-start"
              // Aberto, o botão continua habilitado: é para ele que o foco volta.
              disabled={waiting && !open}
            >
              <Tags className="size-4" aria-hidden />
              Editar etiquetas
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 p-3">
            {/* Remonta a cada abertura: a escolha começa no que a tarefa tem. */}
            <LabelForm
              key={`${version}:${String(open)}`}
              taskId={taskId}
              version={version}
              labels={labels}
              options={options}
              timeZone={timeZone}
              onDone={close}
            />
          </PopoverContent>
        </Popover>
      ) : null}
      {canEdit && options.length === 0 ? (
        <p className="text-muted-foreground text-xs">
          Nenhuma etiqueta ativa no projeto. Quem administra cria ou restaura
          nas configurações.
        </p>
      ) : null}
    </div>
  );
}
